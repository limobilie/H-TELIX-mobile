import { usePathname } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { ouvrirSuperadmin } from "@/lib/espaces";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Tous les éléments du back-office superadmin, dans l'ordre et les sections
 * de la sidebar du site (web/lib/nav/superadminNav.ts). ouvrirSuperadmin
 * ouvre l'écran natif de chaque module.
 */
type ElementMenu = { chemin: string; icone: IconName; libelle: string; couleur: string };

export const MENU_SUPERADMIN: { titre: string; elements: ElementMenu[] }[] = [
  {
    titre: "Pilotage",
    elements: [
      { chemin: "/superadmin/dashboard", icone: "dashboard", libelle: "Vue globale", couleur: "#E5000A" },
      { chemin: "/superadmin/analytiques", icone: "analytics", libelle: "Analytiques", couleur: "#3B6FD9" },
      { chemin: "/superadmin/commissions", icone: "percent", libelle: "Commissions", couleur: "#C9943A" },
      { chemin: "/superadmin/finances", icone: "account-balance", libelle: "Finances & Audit", couleur: "#10B981" },
    ],
  },
  {
    titre: "Gestion",
    elements: [
      { chemin: "/superadmin/inscriptions", icone: "assignment-ind", libelle: "Inscriptions", couleur: "#3B6FD9" },
      { chemin: "/superadmin/support", icone: "support-agent", libelle: "Support", couleur: "#10B981" },
      { chemin: "/superadmin/signalements", icone: "flag", libelle: "Signalements", couleur: "#E5000A" },
      { chemin: "/superadmin/moderation", icone: "gavel", libelle: "Modération", couleur: "#8B5CF6" },
      { chemin: "/superadmin/avis", icone: "rate-review", libelle: "Avis", couleur: "#F59E0B" },
      { chemin: "/superadmin/hotels", icone: "apartment", libelle: "Hôtels", couleur: "#E5000A" },
      { chemin: "/superadmin/utilisateurs", icone: "group", libelle: "Utilisateurs", couleur: "#3B6FD9" },
      { chemin: "/superadmin/roles", icone: "admin-panel-settings", libelle: "Rôles", couleur: "#8B5CF6" },
      { chemin: "/superadmin/contenu", icone: "edit-note", libelle: "Contenu du site", couleur: "#64748B" },
      { chemin: "/superadmin/publicites", icone: "campaign", libelle: "Publicités", couleur: "#F59E0B" },
      { chemin: "/superadmin/partenaires", icone: "diversity-3", libelle: "Partenaires", couleur: "#10B981" },
      { chemin: "/superadmin/immobilier", icone: "villa", libelle: "Immobilier", couleur: "#C9943A" },
      { chemin: "/superadmin/otelix", icone: "verified", libelle: "OTELIX Officiel", couleur: "#E5000A" },
      { chemin: "/superadmin/storiz", icone: "storefront", libelle: "Boutique STORIZ", couleur: "#8B5CF6" },
      { chemin: "/superadmin/comptes-partenaires", icone: "key", libelle: "Comptes partenaires", couleur: "#64748B" },
      { chemin: "/superadmin/commerciaux", icone: "handshake", libelle: "Commerciaux", couleur: "#3B6FD9" },
      { chemin: "/superadmin/createurs", icone: "movie-edit", libelle: "Créateurs", couleur: "#E5000A" },
      { chemin: "/superadmin/miss-we", icone: "emoji-events", libelle: "Miss Wê", couleur: "#C9943A" },
      { chemin: "/superadmin/miss-we/votes", icone: "how-to-vote", libelle: "Votes Miss", couleur: "#F59E0B" },
      { chemin: "/superadmin/rappels", icone: "campaign", libelle: "Message de rappel", couleur: "#25D366" },
      { chemin: "/superadmin/responsable-commercial", icone: "groups", libelle: "Resp. commercial", couleur: "#3B6FD9" },
      { chemin: "/superadmin/comptable", icone: "account-balance", libelle: "Comptable", couleur: "#10B981" },
      { chemin: "/superadmin/abonnements", icone: "card-membership", libelle: "Abonnements", couleur: "#8B5CF6" },
      { chemin: "/superadmin/plans", icone: "sell", libelle: "Plans tarifaires", couleur: "#E5000A" },
      { chemin: "/superadmin/recompenses", icone: "workspace-premium", libelle: "Récompenses", couleur: "#C9943A" },
      { chemin: "/superadmin/aides", icone: "help", libelle: "Aides", couleur: "#64748B" },
    ],
  },
  {
    titre: "Système",
    elements: [
      { chemin: "/superadmin/paiements", icone: "payments", libelle: "Paiements", couleur: "#10B981" },
      { chemin: "/superadmin/logs", icone: "terminal", libelle: "Logs", couleur: "#64748B" },
      { chemin: "/superadmin/parametres", icone: "settings", libelle: "Paramètres", couleur: "#64748B" },
    ],
  },
];

/** Grille compacte (4 par ligne) de tous les éléments, par section. */
export function GrilleModules({ onChoisi, masquer }: { onChoisi?: () => void; masquer?: string }) {
  return (
    <View style={{ gap: 12 }}>
      {MENU_SUPERADMIN.map((s) => {
        const elements = s.elements.filter((e) => e.chemin !== masquer);
        if (!elements.length) return null;
        return (
          <View key={s.titre} style={{ gap: 6 }}>
            <Text style={styles.section}><Tr>{s.titre}</Tr></Text>
            <View style={styles.grille}>
              {elements.map((e) => (
                <Pressable
                  key={e.chemin}
                  accessibilityRole="button"
                  onPress={() => { onChoisi?.(); ouvrirSuperadmin(e.chemin, e.libelle); }}
                  style={({ pressed }) => [styles.tuile, pressed && { opacity: 0.7 }]}
                >
                  <View style={[styles.rond, { backgroundColor: `${e.couleur}26` }]}>
                    <Icon name={e.icone} size={18} color={e.couleur} />
                  </View>
                  <Text style={styles.libelle} numberOfLines={2}><Tr>{e.libelle}</Tr></Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Bouton ☰ d'en-tête : ouvre le menu complet du superadmin (l'écran affiché n'y figure pas). */
export function BoutonMenuSuperadmin() {
  const { T } = useT();
  const ecran = usePathname();
  const masquer = MENU_SUPERADMIN.flatMap((s) => s.elements).find((e) => `/pro${e.chemin}` === ecran)?.chemin;
  const [ouvert, setOuvert] = useState(false);
  const total = MENU_SUPERADMIN.reduce((n, s) => n + s.elements.filter((e) => e.chemin !== masquer).length, 0);
  // L'en-tête est partagé avec les espaces Comptable et Responsable commercial :
  // le menu ne s'affiche que dans l'espace superadmin.
  if (!ecran.startsWith("/pro/superadmin")) return null;
  return (
    <>
      <Pressable onPress={() => setOuvert(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={T("Menu")} style={styles.bouton}>
        <Icon name="menu" size={22} color={colors.white} />
      </Pressable>
      <Sheet visible={ouvert} onClose={() => setOuvert(false)} title="Menu Super Admin" subtitle={`${total} ${T("éléments")}`} icon="apps">
        <GrilleModules onChoisi={() => setOuvert(false)} masquer={masquer} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  section: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase" },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tuile: {
    width: "23.5%",
    alignItems: "center",
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 14,
    backgroundColor: "rgba(16,18,26,0.85)",
    borderWidth: 1,
    borderColor: colors.white10,
  },
  rond: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  libelle: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 10.5, textAlign: "center", lineHeight: 13 },
  bouton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
});
