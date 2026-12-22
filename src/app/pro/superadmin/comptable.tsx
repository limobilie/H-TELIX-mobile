import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AccesRapide, EcranSuperadmin, stylesSA } from "@/components/superadmin/Commun";
import type { IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { colors, fonts } from "@/theme";

type Entree = { vue: string; ecran: string; icone: IconName; libelle: string; desc: string };

/** Navigation de l'espace comptable (COMPTABLE_NAV_ITEMS du web), par section. */
const SECTIONS: { titre: string; entrees: Entree[] }[] = [
  {
    titre: "Pilotage",
    entrees: [
      { vue: "/comptable/dashboard", ecran: "/pro/comptable/dashboard", icone: "dashboard", libelle: "Vue d'ensemble", desc: "Chiffres clés et alertes" },
      { vue: "/comptable/tresorerie", ecran: "/pro/comptable/tresorerie", icone: "account-balance-wallet", libelle: "Trésorerie", desc: "Solde, engagements, comparatif mensuel" },
      { vue: "/comptable/budget", ecran: "/pro/comptable/budget", icone: "pie-chart", libelle: "Budget & prévisions", desc: "Budget vs réel, projection annuelle" },
    ],
  },
  {
    titre: "Comptabilité",
    entrees: [
      { vue: "/comptable/journal", ecran: "/pro/comptable/journal", icone: "menu-book", libelle: "Grand livre", desc: "Tous les mouvements, en un journal" },
      { vue: "/comptable/paiements", ecran: "/pro/comptable/paiements", icone: "payments", libelle: "Paiements & Abonnements", desc: "Transactions, reçus PDF, renouvellements" },
      { vue: "/comptable/creances", ecran: "/pro/comptable/creances", icone: "request-quote", libelle: "Créances", desc: "Hôtels en retard de paiement" },
      { vue: "/comptable/depenses", ecran: "/pro/comptable/depenses", icone: "receipt-long", libelle: "Dépenses", desc: "Charges de l'entreprise" },
      { vue: "/comptable/rapports", ecran: "/pro/comptable/rapports", icone: "summarize", libelle: "Rapports & exports", desc: "Rapport mensuel, créances, par hôtel" },
    ],
  },
  {
    titre: "Commerciaux",
    entrees: [
      { vue: "/comptable/commerciaux", ecran: "/pro/comptable/commerciaux", icone: "handshake", libelle: "Commissions commerciales", desc: "Suivi et marquage des versements" },
      { vue: "/comptable/recus", ecran: "/pro/comptable/recus", icone: "history", libelle: "Historique des reçus", desc: "Retélécharger un reçu déjà généré" },
    ],
  },
  {
    titre: "Système",
    entrees: [{ vue: "/comptable/logs", ecran: "/pro/comptable/logs", icone: "terminal", libelle: "Logs", desc: "Piste d'audit complète" }],
  },
];

/**
 * Observation de l'espace comptable par le superadmin (web/app/superadmin/comptable) :
 * mêmes écrans natifs que le comptable, ouverts avec les droits superadmin.
 * Le lien ?view=/comptable/… ouvre directement la page demandée.
 */
export default function SuperadminComptable() {
  const insets = useSafeAreaInsets();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const cible = view ? SECTIONS.flatMap((s) => s.entrees).find((e) => e.vue === view) : undefined;
  if (cible) return <Redirect href={cible.ecran as never} />;

  return (
    <EcranSuperadmin titre="Espace comptable" chargement={false} erreur={null} onReessayer={() => {}}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 32 }}>
        <Text style={stylesSA.detail}><Tr>{"Observation de l'espace comptable — mêmes données et mêmes actions que le comptable."}</Tr></Text>
        {SECTIONS.map((s) => (
          <View key={s.titre} style={{ gap: 8 }}>
            <Text style={{ color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 2, textTransform: "uppercase" }}><Tr>{s.titre}</Tr></Text>
            {s.entrees.map((e) => (
              <AccesRapide key={e.vue} icone={e.icone} libelle={e.libelle} desc={e.desc} couleur="#0EA5A4" onPress={() => router.push(e.ecran as never)} />
            ))}
          </View>
        ))}
      </ScrollView>
    </EcranSuperadmin>
  );
}
