import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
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

  // Notifications push : appareil (ré)enregistré pour ce compte si
  // l'autorisation est déjà accordée — la demande se fait depuis le profil.
  useEffect(() => {
    if (!session?.user?.id) return;
    activerPush(false).catch(() => {});
  }, [session?.user?.id]);

  // Connexion par la même route que le web, qui limite les tentatives et
  // refuse les comptes hôtel bloqués, puis reprise des jetons dans Supabase.
  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api<ConnexionReponse>("/api/auth/connexion", {
      method: "POST",
      body: { email: email.trim(), password },
    });
    const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
    if (error) throw new Error("Connexion impossible. Réessayez.");
    setRole(r.role);
    queryClient.invalidateQueries();
    return r.role;
  }, [queryClient]);

  const signInCommercial = useCallback(async (identifiant: string, pin: string) => {
    const r = await api<{ access_token: string; refresh_token: string }>("/api/commercial/connexion", {
      method: "POST",
      body: { telephone: identifiant.trim(), pin: pin.trim() },
    });
    const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
    if (error) throw new Error("Connexion impossible. Réessayez.");
    setRole("commercial");
    queryClient.invalidateQueries();
  }, [queryClient]);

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
    await supabase.auth.signOut();
    setRole(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, userId: session?.user?.id ?? null, role, initialising, signIn, signInCommercial, register, signOut }),
    [session, role, initialising, signIn, signInCommercial, register, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}
