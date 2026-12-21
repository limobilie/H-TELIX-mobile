import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type KeyboardTypeOptions } from "react-native";
import { COULEURS_SA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { mfaRequis } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Boîte à outils de l'administration OTELIX Créateur (web/app/superadmin/createurs) :
 * appels /api/superadmin/createurs/*, formats, badges, et les saisies
 * (window.prompt / confirm du web) en version mobile.
 */

export const API_CR = "/api/superadmin/createurs";

export const fcfaCR = (n: unknown) => `${Math.round(Number(n) || 0).toLocaleString("fr-FR")} FCFA`;
export const nbCR = (n: unknown) => (Number(n) || 0).toLocaleString("fr-FR");
export const dateCR = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const moisLongCR = (iso: string) =>
  new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
export const moisCourtCR = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" });
/** « AAAA-MM-JJ » valide (les filtres de date du web sont des <input type="date">). */
export const dateValideCR = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime());

export function appelCR<T = unknown>(chemin: string, method: "GET" | "POST" | "PATCH" = "GET", body?: unknown) {
  return api<T>(`${API_CR}${chemin}`, { method, body });
}

/** Lecture d'une route créateurs ; la clé suit le chemin (filtres compris). */
export function useCR<T>(chemin: string, active = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ["superadmin", "createurs", chemin, userId],
    enabled: Boolean(userId) && active,
    retry: (n, e) => !mfaRequis(e) && n < 2,
    queryFn: () => appelCR<T>(chemin),
  });
}

/* ── Badges de statut (BADGE du web) ─────────────────────────────── */

const AMBRE = "#F59E0B";
const ROUGE = "#EF4444";
const VERT = COULEURS_SA.emeraude;
const CIEL = "#38BDF8";
const INDIGO = "#818CF8";
const COULEURS_BADGE: Record<string, string> = {
  en_attente: AMBRE, en_attente_validation: AMBRE, en_cours_calcul: AMBRE, ouvert: AMBRE, ouverte: AMBRE, en_cours: AMBRE,
  actif: VERT, payee: VERT, paye: VERT, verifie: VERT, cloturee: VERT, abonne: VERT, atteint: VERT,
  suspendu: ROUGE, suspendue: ROUGE, fraude_suspectee: ROUGE, non_atteint: ROUGE,
  validee: CIEL, valide: CIEL,
  en_attente_paiement: INDIGO,
};

export function BadgeCR({ s }: { s: string }) {
  const c = COULEURS_BADGE[s] ?? "rgba(255,255,255,0.6)";
  return (
    <View style={[styles.badge, { backgroundColor: `${c}33`, borderColor: `${c}AA` }]}>
      <Text style={styles.badgeTexte}>{String(s).replace(/_/g, " ")}</Text>
    </View>
  );
}

/* ── Boutons, boîtes, indicateurs ────────────────────────────────── */

type Ton = "neutre" | "ok" | "danger" | "principal";
const FONDS: Record<Ton, string | undefined> = { neutre: undefined, ok: "#059669", danger: "#DC2626", principal: colors.otelixRed };

export function BtnCR({ libelle, onPress, ton = "neutre", desactive }: { libelle: string; onPress: () => void; ton?: Ton; desactive?: boolean }) {
  const fond = FONDS[ton];
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      style={[styles.btn, fond ? { backgroundColor: fond, borderColor: fond } : null, desactive && { opacity: 0.4 }]}
    >
      <Text style={[styles.btnTexte, fond ? { color: colors.white } : null]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

export function BoiteCR({ titre, children }: { titre?: string; children: ReactNode }) {
  return (
    <View style={styles.boite}>
      {titre ? <Text style={styles.boiteTitre}><Tr>{titre}</Tr></Text> : null}
      {children}
    </View>
  );
}

export function KpiCR({ libelle, valeur, aide, ton }: { libelle: string; valeur: string; aide?: string; ton?: "alerte" | "ok" }) {
  return (
    <View style={[styles.kpi, ton === "alerte" && { borderColor: `${AMBRE}AA` }, ton === "ok" && { borderColor: `${VERT}AA` }]}>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={styles.kpiValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {aide ? <Text style={styles.kpiAide}>{aide}</Text> : null}
    </View>
  );
}

export function VideCR({ texte }: { texte: string }) {
  return <Text style={styles.vide}><Tr>{texte}</Tr></Text>;
}

export function NoteCR({ texte }: { texte: string }) {
  return <Text style={styles.note}><Tr>{texte}</Tr></Text>;
}

/* ── Actions : exécution, message, saisie, confirmation ──────────── */

type Demande = { titre: string; message?: string; defaut?: string; clavier?: KeyboardTypeOptions; multiligne?: boolean; optionnel?: boolean };
type ContexteActions = {
  occupe: boolean;
  /** Lance une action serveur ; affiche le message de réussite ou l'erreur, puis rafraîchit le module. */
  executer: (fn: () => Promise<unknown>, ok: string) => Promise<boolean>;
  /** Remplace window.prompt : renvoie le texte saisi, ou null si annulé (ou vide sauf `optionnel`). */
  demander: (d: Demande) => Promise<string | null>;
  /** Remplace window.confirm. */
  confirmer: (titre: string, message: string) => Promise<boolean>;
  effacerMessage: () => void;
};
const Ctx = createContext<ContexteActions | null>(null);

export function useActionsCR(): ContexteActions {
  const c = useContext(Ctx);
  if (!c) throw new Error("useActionsCR hors de ActionsCR");
  return c;
}

export function ActionsCR({ children }: { children: ReactNode }) {
  const { T } = useT();
  const qc = useQueryClient();
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [demande, setDemande] = useState<Demande | null>(null);
  const [saisie, setSaisie] = useState("");
  const resolveur = useRef<((v: string | null) => void) | null>(null);

  const executer = useCallback(
    async (fn: () => Promise<unknown>, ok: string) => {
      setOccupe(true);
      setMessage(null);
      try {
        await fn();
        setMessage({ ok: true, texte: T(ok) });
        await qc.invalidateQueries({ queryKey: ["superadmin", "createurs"] });
        return true;
      } catch (e) {
        setMessage({ ok: false, texte: e instanceof ApiError && e.status > 0 ? e.message : e instanceof Error ? e.message : T("Erreur") });
        return false;
      } finally {
        setOccupe(false);
      }
    },
    [qc, T],
  );

  const demander = useCallback((d: Demande) => {
    setSaisie(d.defaut ?? "");
    setDemande(d);
    return new Promise<string | null>((resolve) => {
      resolveur.current = resolve;
    });
  }, []);

  const fermer = (valeur: string | null) => {
    resolveur.current?.(valeur);
    resolveur.current = null;
    setDemande(null);
  };

  const confirmer = useCallback(
    (titre: string, message: string) =>
      new Promise<boolean>((resolve) => {
        alerte(titre, message, [
          { text: "Annuler", style: "cancel", onPress: () => resolve(false) },
          { text: "Confirmer", onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
      }),
    [],
  );

  const valeur = useMemo(
    () => ({ occupe, executer, demander, confirmer, effacerMessage: () => setMessage(null) }),
    [occupe, executer, demander, confirmer],
  );

  const texte = saisie.trim();
  return (
    <Ctx.Provider value={valeur}>
      {message ? (
        <Pressable onPress={() => setMessage(null)} style={[styles.message, message.ok ? styles.messageOk : styles.messageErreur]}>
          <Icon name={message.ok ? "check-circle" : "error-outline"} size={16} color={message.ok ? "#6EE7B7" : "#FCA5A5"} />
          <Text style={[styles.messageTexte, { color: message.ok ? "#A7F3D0" : "#FECACA" }]}>{message.texte}</Text>
        </Pressable>
      ) : null}
      {children}
      <Sheet visible={demande !== null} onClose={() => fermer(null)} title={demande?.titre ?? ""} icon="edit-note">
        {demande?.message ? <Text style={styles.demandeMessage}>{T(demande.message)}</Text> : null}
        <Field
          label={T("Saisie")}
          value={saisie}
          onChangeText={setSaisie}
          keyboardType={demande?.clavier}
          multiline={demande?.multiligne}
          autoFocus
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Annuler" variant="secondary" onPress={() => fermer(null)} style={{ flex: 1 }} />
          <Button
            label="Valider"
            disabled={!texte && !demande?.optionnel}
            onPress={() => fermer(texte || (demande?.optionnel ? "" : null))}
            style={{ flex: 1 }}
          />
        </View>
      </Sheet>
    </Ctx.Provider>
  );
}

/** Virement bancaire : l'admin fait le virement depuis la banque, puis saisit sa référence. */
export function demanderVirement(
  demander: ContexteActions["demander"],
  montant: unknown,
  v: { rib?: string | null; banque?: string | null; titulaire?: string | null },
) {
  return demander({
    titre: `Virement bancaire de ${fcfaCR(montant)}`,
    message:
      `Titulaire : ${v.titulaire || "—"}\nBanque : ${v.banque || "—"}\nRIB / compte : ${v.rib || "—"}\n\n` +
      "Effectuez d'abord le virement, puis saisissez sa référence bancaire pour le marquer payé.",
  });
}

export const stylesCR = StyleSheet.create({
  ligne: { gap: 6, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  mono: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 11, letterSpacing: 0.3 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  champ: {
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white15,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
});

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  badgeTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  btn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: colors.white15 },
  btnTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  boite: { padding: 14, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  boiteTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15, marginBottom: 6 },
  kpi: { flexGrow: 1, flexBasis: "45%", padding: 12, gap: 3, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 19 },
  kpiAide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, lineHeight: 14 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", paddingVertical: 20 },
  note: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  message: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  messageOk: { backgroundColor: "rgba(16,185,129,0.12)", borderColor: "rgba(16,185,129,0.35)" },
  messageErreur: { backgroundColor: "rgba(239,68,68,0.12)", borderColor: "rgba(239,68,68,0.35)" },
  messageTexte: { flex: 1, fontFamily: fonts.interSemiBold, fontSize: 13 },
  demandeMessage: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
});
