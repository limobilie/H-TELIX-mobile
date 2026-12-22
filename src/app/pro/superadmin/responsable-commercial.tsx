import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccesRapide, EcranSuperadmin, stylesSA } from "@/components/superadmin/Commun";
import type { IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { colors, fonts } from "@/theme";

type Entree = { vue: string; ecran: string; icone: IconName; libelle: string; desc: string };

/** Pages observables de l'espace responsable commercial (ResponsableCommercialObservation du web). */
const SECTIONS: { titre: string; entrees: Entree[] }[] = [
  {
    titre: "Équipe",
    entrees: [
      { vue: "/responsable-commercial/dashboard", ecran: "/pro/responsable-commercial/dashboard", icone: "dashboard", libelle: "Vue d'ensemble", desc: "Activité du mois et points à traiter" },
      { vue: "/responsable-commercial/commerciaux", ecran: "/pro/responsable-commercial/commerciaux", icone: "groups", libelle: "Équipe commerciale", desc: "Commerciaux, PIN, recrutement" },
      { vue: "/responsable-commercial/support", ecran: "/pro/responsable-commercial/support", icone: "support-agent", libelle: "Support commerciaux", desc: "Tickets ouverts par les commerciaux" },
    ],
  },
  {
    titre: "Hôtel consulté",
    entrees: [
      { vue: "/responsable-commercial/hotel/apercu", ecran: "/pro/responsable-commercial/hotel-apercu", icone: "insights", libelle: "Aperçu hôtel", desc: "Chiffres clés de l'hôtel choisi" },
      { vue: "/responsable-commercial/hotel/etablissement", ecran: "/pro/responsable-commercial/hotel-etablissement", icone: "apartment", libelle: "Mon établissement", desc: "Informations en consultation seule" },
      { vue: "/responsable-commercial/hotel/reservations", ecran: "/pro/responsable-commercial/hotel-reservations", icone: "calendar-month", libelle: "Réservations", desc: "Séjours et paiements" },
      { vue: "/responsable-commercial/hotel/chambres", ecran: "/pro/responsable-commercial/hotel-chambres", icone: "bed", libelle: "Chambres", desc: "Statuts et tarifs" },
    ],
  },
];

const PREFIXE_FICHE = "/responsable-commercial/commerciaux/";

/**
 * Observation de l'espace responsable commercial par le superadmin
 * (web/app/superadmin/responsable-commercial) : mêmes écrans natifs.
 * Le lien ?view=/responsable-commercial/… ouvre directement la page demandée.
 */
export default function SuperadminResponsableCommercial() {
  const insets = useSafeAreaInsets();
  const { view } = useLocalSearchParams<{ view?: string }>();
  if (view?.startsWith(PREFIXE_FICHE)) {
    return <Redirect href={`/pro/responsable-commercial/commercial/${view.slice(PREFIXE_FICHE.length)}` as never} />;
  }
  const cible = view ? SECTIONS.flatMap((s) => s.entrees).find((e) => e.vue === view) : undefined;
  if (cible) return <Redirect href={cible.ecran as never} />;

  return (
    <EcranSuperadmin titre="Responsable commercial" chargement={false} erreur={null} onReessayer={() => {}}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 32 }}>
        <Text style={stylesSA.detail}><Tr>{"Observation de l'espace responsable commercial — mêmes données et mêmes actions que le responsable commercial."}</Tr></Text>
        {SECTIONS.map((s) => (
          <View key={s.titre} style={{ gap: 8 }}>
            <Text style={{ color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 2, textTransform: "uppercase" }}><Tr>{s.titre}</Tr></Text>
            {s.entrees.map((e) => (
              <AccesRapide key={e.vue} icone={e.icone} libelle={e.libelle} desc={e.desc} couleur={colors.otelixRed} onPress={() => router.push(e.ecran as never)} />
            ))}
          </View>
        ))}
      </ScrollView>
    </EcranSuperadmin>
  );
}
