import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { moisAnnee } from "@/lib/format";
import type { TravelerPublicProfile } from "@/lib/types";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * « À propos du voyageur » (modale du site) : mode de voyage, séjours,
 * ancienneté, biographie. Ouverte depuis le profil (vue visiteur) et depuis
 * le Menu du propriétaire. `onSignaler` : bouton Signaler (visiteurs seulement).
 */
export function AProposVoyageurSheet({
  visible,
  onClose,
  voyageur: t,
  onSignaler,
}: {
  visible: boolean;
  onClose: () => void;
  voyageur: TravelerPublicProfile | null | undefined;
  onSignaler?: () => void;
}) {
  const { Tauto } = useT();
  return (
    <Sheet visible={visible} onClose={onClose} title={Tauto("À propos du voyageur")} icon="badge">
      {t ? (
        <>
          <Ligne libelle="Mode de voyage favori" valeur={t.modeVoyage || "Vacances"} />
          <Ligne libelle="Séjours effectués" valeur={`${t.nbSejours} ${Tauto("séjour(s)")}`} couleur={colors.hospitalityGold} />
          {t.memberSince ? <Ligne libelle="Membre depuis" valeur={moisAnnee(t.memberSince)} /> : null}
          {t.bio ? (
            <View style={styles.ligne}>
              <Text style={styles.ligneLibelle}><Tr>{"Biographie"}</Tr></Text>
              <Text style={styles.bio}>{t.bio}</Text>
            </View>
          ) : null}
        </>
      ) : null}
      {onSignaler ? <Button label="Signaler" icon="flag" variant="secondary" onPress={onSignaler} /> : null}
      <Button label="Fermer" variant="ghost" onPress={onClose} />
    </Sheet>
  );
}

function Ligne({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={[styles.ligne, { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}>
      <Text style={styles.ligneLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.ligneValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white10, gap: 4 },
  ligneLibelle: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 12 },
  ligneValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, textTransform: "capitalize" },
  bio: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
});
