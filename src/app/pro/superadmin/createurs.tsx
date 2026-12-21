import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { OngletCommissions, OngletExports, OngletParametres, OngletPeriodes } from "@/components/superadmin/createurs/Argent";
import { OngletCreateurs } from "@/components/superadmin/createurs/Createurs";
import { OngletGlobal, PaiementsAVerifier } from "@/components/superadmin/createurs/Global";
import { ActionsCR, useCR } from "@/components/superadmin/createurs/Kit";
import { OngletContestations, OngletPropositions, OngletSignalements, OngletVues } from "@/components/superadmin/createurs/Moderation";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Tr } from "@/components/ui/Tr";
import { colors, fonts } from "@/theme";

type Onglet = "global" | "createurs" | "signalements" | "vues" | "commissions" | "periodes" | "contestations" | "propositions" | "parametres" | "exports";
const ONGLETS: { cle: Onglet; libelle: string }[] = [
  { cle: "global", libelle: "Vue globale" },
  { cle: "createurs", libelle: "Créateurs" },
  { cle: "signalements", libelle: "Signalements" },
  { cle: "vues", libelle: "Vues en attente" },
  { cle: "commissions", libelle: "Commissions" },
  { cle: "periodes", libelle: "Périodes & relevés" },
  { cle: "contestations", libelle: "Contestations" },
  { cle: "propositions", libelle: "Hôtels proposés" },
  { cle: "parametres", libelle: "Paramètres" },
  { cle: "exports", libelle: "Exports" },
];

/**
 * Administration OTELIX Créateur — portage de web/app/superadmin/createurs
 * (cahier §13). Toutes les règles et contrôles restent côté serveur.
 * Lien direct possible : ?tab=createurs&statut=en_attente (comme le web).
 */
export default function SuperadminCreateurs() {
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const p = useLocalSearchParams<{ tab?: string; statut?: string }>();
  const [onglet, setOnglet] = useState<Onglet>(() => (ONGLETS.some((o) => o.cle === p.tab) ? (p.tab as Onglet) : "global"));
  // Sert de sonde d'accès : MFA demandée ou accès refusé s'affichent avant les onglets.
  const sonde = useCR<unknown>("/paiements");
  const [rafraichit, setRafraichit] = useState(false);

  const rafraichir = async () => {
    setRafraichit(true);
    await qc.invalidateQueries({ queryKey: ["superadmin", "createurs"] });
    setRafraichit(false);
  };

  return (
    <EcranSuperadmin titre="OTELIX Créateur" chargement={sonde.isLoading} erreur={sonde.error} onReessayer={() => sonde.refetch()}>
      <ActionsCR>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={() => { rafraichir(); }} tintColor={colors.white} />}
        >
          <View>
            <Text style={styles.h1}><Tr>{"OTELIX Créateur"}</Tr></Text>
            <Text style={styles.sous}>
              <Tr>{"Validation des créateurs, contrôle antifraude, commissions de parrainage, clôture des périodes et paiements Mobile Money."}</Tr>
            </Text>
          </View>
          <PaiementsAVerifier />
          <Puces valeur={onglet} onChange={setOnglet} options={ONGLETS} />
          {onglet === "global" ? <OngletGlobal /> : null}
          {onglet === "createurs" ? <OngletCreateurs statutInitial={p.statut} /> : null}
          {onglet === "signalements" ? <OngletSignalements /> : null}
          {onglet === "vues" ? <OngletVues /> : null}
          {onglet === "commissions" ? <OngletCommissions /> : null}
          {onglet === "periodes" ? <OngletPeriodes /> : null}
          {onglet === "contestations" ? <OngletContestations /> : null}
          {onglet === "propositions" ? <OngletPropositions /> : null}
          {onglet === "parametres" ? <OngletParametres /> : null}
          {onglet === "exports" ? <OngletExports /> : null}
        </ScrollView>
      </ActionsCR>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2, lineHeight: 19 },
});
