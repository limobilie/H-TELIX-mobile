import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";
import { api } from "@/lib/api";
import { ouvrirCompteMemorise, retirerCompte } from "@/lib/comptesMemorises";
import { activerPush, desactiverPush } from "@/lib/push";
import { supabase } from "@/lib/supabase";

type ConnexionReponse = { access_token: string; refresh_token: string; role: string };

type Inscription = {
  nom: string;
  prenom: string;
  email: string;
  motdepasse: string;
  telephone?: string;
  referralCode?: string;
  acceptedTerms: boolean;
};

type AuthContextValue = {
  session: Session | null;
  userId: string | null;
  /** Rôle renvoyé par /api/auth/connexion (client, hotel_admin…). */
  role: string | null;
  /** Vrai tant que la session enregistrée sur l'appareil n'a pas été relue. */
  initialising: boolean;
  /** Renvoie le rôle du compte (client, hotel_admin…). */
  signIn: (email: string, password: string) => Promise<string>;
  /** Commerciaux : téléphone (ou email, ou code commercial) + PIN à 4 chiffres, comme /commercial/connexion. */
  signInCommercial: (identifiant: string, pin: string) => Promise<void>;
  register: (input: Inscription) => Promise<void>;
  signOut: () => Promise<void>;
  /** « Changer de compte » : ouvre un compte mémorisé sur cet appareil. false si sa session a expiré. */
  changerDeCompte: (userId: string) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [initialising, setInitialising] = useState(true);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setInitialising(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setRole(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Rôle réel du compte (même source que le web : /api/auth/role).
  useEffect(() => {
    if (!session?.user?.id) return;
    let actif = true;
    api<{ role?: string }>("/api/auth/role")
      .then((r) => { if (actif && r?.role) setRole(r.role); })
      .catch(() => {});
    return () => { actif = false; };
  }, [session?.user?.id]);

  // Activité du compte (« Message de rappel » côté superadmin) : signalée au
  // lancement et à chaque retour au premier plan, au plus toutes les 10 min.
  // Une session reste ouverte des semaines : sans ça, un utilisateur quotidien
  // qui ne retape jamais son mot de passe paraîtrait inactif.
  const derniereActivite = useRef(0);
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;
    const signaler = () => {
      if (Date.now() - derniereActivite.current < 10 * 60_000) return;
      derniereActivite.current = Date.now();
      api("/api/activite", { method: "POST" }).catch(() => { derniereActivite.current = 0; });
    };
    derniereActivite.current = 0;
    signaler();
    const abonnement = AppState.addEventListener("change", (etat) => { if (etat === "active") signaler(); });
    return () => abonnement.remove();
  }, [session?.user?.id]);

  // Notifications push : appareil (ré)enregistré pour ce compte si
  // l'autorisation est déjà accordée — la demande se fait depuis le profil.
  useEffect(() => {
    if (!session?.user?.id) return;
    activerPush(false).catch(() => {});
  }, [session?.user?.id]);

  // Connexion par la même route que le web, qui limite les tentatives et
  // refuse les comptes hôtel bloqués, puis reprise des jetons dans Supabase.
  // Reprise des jetons reçus. Si un autre compte était ouvert (« Ajouter un
  // compte »), ses notifications sont coupées et ses données effacées du cache ;
  // il reste mémorisé dans « Changer de compte ».
  const reprendreSession = useCallback(async (access_token: string, refresh_token: string) => {
    const { data: avant } = await supabase.auth.getSession();
    const ancienId = avant.session?.user?.id ?? null;
    if (ancienId) await desactiverPush().catch(() => {});
    const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw new Error("Connexion impossible. Réessayez.");
    if (ancienId && ancienId !== data.session?.user?.id) {
      queryClient.clear();
    } else {
      // Même compte : l'effet « push » ne se relance pas, on réenregistre ici.
      if (ancienId) activerPush(false).catch(() => {});
      queryClient.invalidateQueries();
    }
  }, [queryClient]);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api<ConnexionReponse>("/api/auth/connexion", {
      method: "POST",
      body: { email: email.trim(), password },
    });
    await reprendreSession(r.access_token, r.refresh_token);
    setRole(r.role);
    return r.role;
  }, [reprendreSession]);

  const signInCommercial = useCallback(async (identifiant: string, pin: string) => {
    const r = await api<{ access_token: string; refresh_token: string }>("/api/commercial/connexion", {
      method: "POST",
      body: { telephone: identifiant.trim(), pin: pin.trim() },
    });
    await reprendreSession(r.access_token, r.refresh_token);
    setRole("commercial");
  }, [reprendreSession]);

  const register = useCallback(async (input: Inscription) => {
    const r = await api<{ success: boolean; error?: string }>("/api/auth/inscription-client", {
      method: "POST",
      body: input,
    });
    if (!r.success) throw new Error(r.error ?? "Une erreur est survenue.");
  }, []);

  const signOut = useCallback(async () => {
    // Retirer l'appareil tant que le jeton de session est encore valable.
    await desactiverPush().catch(() => {});
    // Compte retiré de « Changer de compte » (comme performLogout du site).
    const { data: actuelle } = await supabase.auth.getSession();
    if (actuelle.session?.user?.id) await retirerCompte(actuelle.session.user.id).catch(() => {});
    await supabase.auth.signOut();
    setRole(null);
    queryClient.clear();
  }, [queryClient]);

  const changerDeCompte = useCallback(async (userId: string) => {
    // Les notifications de cet appareil ne doivent plus aller à l'ancien compte
    // (elles sont réactivées pour le nouveau par l'effet « push » ci-dessus).
    await desactiverPush().catch(() => {});
    const ok = await ouvrirCompteMemorise(userId);
    if (ok) {
      setRole(null);
      queryClient.clear(); // aucune donnée de l'ancien compte ne doit rester affichée
    }
    return ok;
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, userId: session?.user?.id ?? null, role, initialising, signIn, signInCommercial, register, signOut, changerDeCompte }),
    [session, role, initialising, signIn, signInCommercial, register, signOut, changerDeCompte],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}
