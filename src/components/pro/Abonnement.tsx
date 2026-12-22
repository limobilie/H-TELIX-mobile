import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { fcfa } from "@/lib/format";
import { MESSAGES_PAIEMENT, type IssuePaiement } from "@/lib/paiement";
import { DUREES, type DureeAbonnement } from "@/lib/plans";
import { colors, fonts } from "@/theme";

export const VERT = "#10B981";

/** Sélecteur 1 mois / 3 mois / 1 an (switcher du site). */
export function SelecteurDuree({ valeur, onChange }: { valeur: DureeAbonnement; onChange: (d: DureeAbonnement) => void }) {
  return (
    <View style={styles.duree}>
      {DUREES.map((d) => {
        const actif = d.cle === valeur;
        return (
          <Pressable key={d.cle} onPress={() => onChange(d.cle)} style={[styles.dureeBouton, actif && styles.dureeActif]}>
            <Text style={[styles.dureeTexte, actif && { color: colors.black }]}>
              <Tr>{d.libelle}</Tr>
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Badge « Économisez X FCFA ». */
export function BadgeEconomie({ montant }: { montant: number }) {
  if (montant <= 0) return null;
  return (
    <View style={styles.economie}>
      <Icon name="savings" size={13} color={VERT} />
      <Text style={styles.economieTexte}><Tr>Réduction : Économisez</Tr> {fcfa(montant)}</Text>
    </View>
  );
}

/** Bannière d'état (essai, expiration, formule gratuite…). */
export function Banniere({ icone, couleur, titre, texte, children }: { icone: IconName; couleur: string; titre: string; texte?: string; children?: React.ReactNode }) {
  return (
    <View style={[styles.banniere, { borderColor: couleur + "55", backgroundColor: couleur + "12" }]}>
      <Icon name={icone} size={26} color={couleur} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.banniereTitre, { color: couleur }]}><Tr>{titre}</Tr></Text>
        {texte ? <Text style={styles.banniereTexte}><Tr>{texte}</Tr></Text> : null}
        {children}
      </View>
    </View>
  );
}

/** Retour du paiement : informatif, c'est le webhook Jèko qui active réellement la formule. */
export function ResultatPaiement({ issue, texteSucces }: { issue: IssuePaiement; texteSucces: string }) {
  const ok = issue === "paye";
  const couleur = issue === "annule" ? "#EF4444" : ok ? colors.otelixRed : colors.amber;
  return (
    <Banniere
      icone={issue === "annule" ? "cancel" : ok ? "workspace-premium" : "hourglass-top"}
      couleur={couleur}
      titre={ok ? "Paiement reçu !" : issue === "annule" ? "Paiement annulé" : "Paiement en cours"}
      texte={ok ? texteSucces : issue === "annule" ? "Votre paiement n'a pas abouti. Vous pouvez réessayer ci-dessous." : MESSAGES_PAIEMENT.en_attente}
    />
  );
}

export const stylesAbo = StyleSheet.create({
  carte: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.white10 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  sousTitre: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  ligne: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  libelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  valeur: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 13, flexShrink: 1, textAlign: "right" },
  barre: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 12, textDecorationLine: "line-through" },
  prix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  erreur: { color: "#EF4444", fontFamily: fonts.inter, fontSize: 13 },
  aide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, textAlign: "center" },
  avantage: { flexDirection: "row", alignItems: "center", gap: 8 },
  avantageTexte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, flex: 1 },
});

const styles = StyleSheet.create({
  duree: { flexDirection: "row", padding: 4, gap: 4, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  dureeBouton: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: "center" },
  dureeActif: { backgroundColor: colors.white },
  dureeTexte: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 13 },
  economie: { flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: VERT + "66", backgroundColor: VERT + "18" },
  economieTexte: { color: VERT, fontFamily: fonts.interBold, fontSize: 11 },
  banniere: { flexDirection: "row", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5 },
  banniereTitre: { fontFamily: fonts.syneBold, fontSize: 15 },
  banniereTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
});
