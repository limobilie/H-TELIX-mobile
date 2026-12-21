import { colors } from "@/theme";
import type { IconName } from "@/components/ui/Icon";
import type { SignalementUtilisateurSA } from "@/hooks/superadmin";

/** Catégories et statuts des signalements (web/app/superadmin/signalements). */
export const CATEGORIES_SIG: Record<SignalementUtilisateurSA["categorie"], { libelle: string; icone: IconName; couleur: string }> = {
  erreur: { libelle: "Erreur", icone: "bug-report", couleur: "#F87171" },
  aide: { libelle: "Aide", icone: "support-agent", couleur: "#60A5FA" },
  renseignement: { libelle: "Renseignement", icone: "info", couleur: "#FBBF24" },
};
export const STATUTS_SIG: Record<SignalementUtilisateurSA["statut"], { libelle: string; couleur: string }> = {
  nouveau: { libelle: "À traiter", couleur: colors.otelixRed },
  repondu: { libelle: "Répondu", couleur: "#34D399" },
  clos: { libelle: "Clos", couleur: "rgba(255,255,255,0.7)" },
};
export const dateHeureSig = (d: string | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
