import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useT } from "@/providers/LangProvider";
import type { StatutChambre } from "@/hooks/pro";
import { colors, fonts } from "@/theme";

/** Libellés et couleurs des statuts (ROOM_STATUS_LABEL / CARD_ACCENT du web). */
export const STATUTS_CHAMBRE: Record<StatutChambre, { libelle: string; couleur: string }> = {
  libre: { libelle: "Libre", couleur: "#10B981" },
  occupee: { libelle: "Occupée", couleur: "#3B82F6" },
  nettoyage: { libelle: "À nettoyer", couleur: "#F59E0B" },
  reservee: { libelle: "Réservée", couleur: "#8B5CF6" },
  maintenance: { libelle: "Maintenance", couleur: "#EF4444" },
};
export const ORDRE_CHAMBRE: StatutChambre[] = ["libre", "occupee", "nettoyage", "reservee", "maintenance"];


/** Puces de filtre horizontales (onglets de statut des pages admin du web). */
export function Puces<T extends string>({
  options,
  valeur,
  onChange,
}: {
  options: { cle: T; libelle: string; nombre?: number }[];
  valeur: T;
  onChange: (v: T) => void;
}) {
  const { Tauto } = useT();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.puces}>
      {options.map((o) => {
        const actif = o.cle === valeur;
        return (
          <Pressable
            key={o.cle}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
            onPress={() => onChange(o.cle)}
            style={[styles.puce, actif && styles.puceActive]}
          >
            <Text style={[styles.puceTexte, actif && { color: colors.white }]}>
              {Tauto(o.libelle)}{o.nombre !== undefined ? ` · ${o.nombre}` : ""}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Pastille de statut colorée. */
export function Pastille({ libelle, couleur }: { libelle: string; couleur: string }) {
  const { Tauto } = useT();
  return (
    <View style={[styles.pastille, { borderColor: couleur }]}>
      <Text style={[styles.pastilleTexte, { color: couleur }]}>{Tauto(libelle)}</Text>
    </View>
  );
}

/**
 * Écran d'un module hôtelier : en-tête + états communs (chargement, compte
 * sans établissement, erreur réseau) avant le contenu.
 */
export function EcranHotel({
  titre,
  droite,
  chargement,
  hotelId,
  erreur,
  onReessayer,
  children,
}: {
  titre: string;
  droite?: ReactNode;
  chargement: boolean;
  hotelId: string | null;
  erreur: boolean;
  onReessayer: () => void;
  children: ReactNode;
}) {
  return (
    <View style={styles.root}>
      <ScreenHeader title={titre} right={droite} />
      {chargement ? (
        <Loading />
      ) : !hotelId ? (
        <Message icon="apartment" title="Aucun établissement" text="Ce compte n'est rattaché à aucun établissement." />
      ) : erreur ? (
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={onReessayer} />
      ) : (
        children
      )}
    </View>
  );
}

export const stylesPro = StyleSheet.create({
  carte: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 6, borderWidth: 1, borderColor: colors.white10 },
  ligne: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  titre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 15, flexShrink: 1 },
  detail: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
  actions: { flexDirection: "row", gap: 8, marginTop: 6, flexWrap: "wrap" },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  puces: { gap: 8, paddingVertical: 2 },
  puce: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  pastille: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pastilleTexte: { fontFamily: fonts.interMedium, fontSize: 11 },
});
