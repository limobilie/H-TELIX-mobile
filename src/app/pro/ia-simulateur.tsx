import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel } from "@/components/pro/Commun";
import { CarteChiffre, GrilleChiffres, OR, Reglage, stylesIa, VERT, BLEU } from "@/components/pro/Ia";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useNombreChambres } from "@/hooks/pro-ia";
import { fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

const borner = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Simulateur de scénarios (web/app/ia/simulateur) : RevPAR et chiffre
 * d'affaires projetés selon l'occupation, le tarif moyen et le nombre de
 * chambres (par défaut celui de l'établissement).
 */
export default function IaSimulateurScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const nb = useNombreChambres(hotelId);
  const [occ, setOcc] = useState(80);
  const [adr, setAdr] = useState(95000);
  const [choixChambres, setChoixChambres] = useState<number | null>(null);
  // Tant que l'utilisateur n'a rien réglé : nombre réel de chambres de l'hôtel.
  const chambres = choixChambres ?? borner(nb.data || 60, 5, 200);

  const revpar = Math.round((occ / 100) * adr);
  const caJour = revpar * chambres;
  const caMois = caJour * 30;

  const analyse =
    occ >= 85
      ? "Excellente performance ! Envisagez d'augmenter l'ADR de 10–15% pour maximiser le RevPAR."
      : occ >= 65
        ? "Performance correcte. Une offre promotionnelle ciblée pourrait combler les créneaux faibles."
        : "Occupation faible détectée. Activez le mode tarif dynamique et les canaux OTA supplémentaires.";

  return (
    <EcranHotel titre="Simulateur" chargement={chargement} hotelId={hotelId} erreur={false} onReessayer={() => {}}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}>
        <View style={stylesIa.bloc}>
          <Text style={stylesIa.titreBloc}><Tr>Paramètres du scénario</Tr></Text>
          <Reglage libelle="Taux d'occupation cible" valeur={`${occ}%`} onMoins={() => setOcc((v) => borner(v - 5, 10, 100))} onPlus={() => setOcc((v) => borner(v + 5, 10, 100))} />
          <Reglage libelle="Tarif moyen / nuit (ADR)" valeur={fcfa(adr)} onMoins={() => setAdr((v) => borner(v - 5000, 30000, 400000))} onPlus={() => setAdr((v) => borner(v + 5000, 30000, 400000))} />
          <Reglage
            libelle="Nombre de chambres"
            valeur={`${chambres}`}
            onMoins={() => setChoixChambres(borner(chambres - 1, 5, 200))}
            onPlus={() => setChoixChambres(borner(chambres + 1, 5, 200))}
          />
        </View>

        <Text style={stylesIa.titreBloc}><Tr>Résultats projetés</Tr></Text>
        <GrilleChiffres>
          <CarteChiffre icone="payments" couleur={OR} valeur={fcfa(revpar)} libelle="RevPAR" />
          <CarteChiffre icone="today" couleur={VERT} valeur={fcfa(caJour)} libelle="CA journalier" />
          <CarteChiffre icone="calendar-month" couleur={BLEU} valeur={fcfa(caMois)} libelle="CA mensuel estimé" />
          <CarteChiffre icone="hotel" couleur={colors.white} valeur={`${Math.round((chambres * occ) / 100)} / ${chambres}`} libelle="Chambres occupées/j" />
        </GrilleChiffres>

        <View style={[stylesIa.bloc, { flexDirection: "row", gap: 10 }]}>
          <Icon name="auto-awesome" size={20} color={OR} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[stylesIa.texte, { color: colors.white }]}><Tr>Analyse</Tr></Text>
            <Text style={stylesIa.texte}>{Tauto(analyse)}</Text>
          </View>
        </View>
      </ScrollView>
    </EcranHotel>
  );
}
