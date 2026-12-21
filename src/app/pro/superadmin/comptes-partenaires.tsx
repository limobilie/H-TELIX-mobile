import { Image } from "expo-image";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FONDS_STATS, StatsDefilantes, stylesGestion } from "@/components/gestion/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { demanderMotDePassePartenaireSA, useComptesPartenairesSA, type ComptePartenaireSA } from "@/hooks/superadmin";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Comptes de connexion partenaires — portage de web/app/superadmin/comptes-partenaires.
 * Le nouveau mot de passe n'est appliqué qu'après confirmation par email du partenaire.
 */
export default function SuperadminComptesPartenaires() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useComptesPartenairesSA();
  const [cible, setCible] = useState<ComptePartenaireSA | null>(null);
  const [mdp, setMdp] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [retour, setRetour] = useState<string | null>(null);
  const comptes = q.data ?? [];

  const ouvrir = (a: ComptePartenaireSA) => {
    setCible(a);
    setMdp("");
    setRetour(null);
  };

  const envoyer = async () => {
    if (!cible || mdp.length < 8) return;
    setEnvoi(true);
    setRetour(null);
    try {
      const r = await demanderMotDePassePartenaireSA(cible.userId, mdp);
      setRetour(r.message ?? null);
      q.refetch();
    } catch (e) {
      setRetour(`${T("Erreur")} : ${e instanceof Error ? e.message : ""}`);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <EcranSuperadmin titre="Comptes Partenaires" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={comptes}
        keyExtractor={(a) => a.userId}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View>
              <Text style={stylesGestion.h1}><Tr>{"Comptes de connexion partenaires"}</Tr></Text>
              <Text style={stylesGestion.petit}><Tr>{"Un changement de mot de passe n'est appliqué qu'après confirmation par email envoyée au partenaire concerné."}</Tr></Text>
            </View>
            <StatsDefilantes
              stats={[
                { libelle: "Comptes partenaires", valeur: comptes.length, icone: "person", fond: FONDS_STATS.rouge },
                { libelle: "Changements en attente", valeur: comptes.filter((a) => a.pendingChange).length, icone: "hourglass-top", fond: "#b45309" },
              ]}
            />
          </View>
        }
        ListEmptyComponent={<Text style={[stylesGestion.petit, { textAlign: "center", paddingVertical: 30 }]}><Tr>{"Aucun compte partenaire pour le moment."}</Tr></Text>}
        renderItem={({ item: a }) => (
          <View style={styles.carte}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={styles.logo}>
                {a.logoUrl ? <Image source={{ uri: a.logoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="storefront" size={20} color={colors.white60} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={stylesGestion.titre} numberOfLines={1}>{a.partnerNom}</Text>
                {a.email ? <Text style={stylesGestion.petit} numberOfLines={1}>{a.email}</Text> : null}
                {a.pendingChange ? (
                  <Text style={styles.attente}>⏳ {T("Changement en attente de confirmation par email")}</Text>
                ) : null}
              </View>
            </View>
            <Button label={T("Changer le mot de passe")} icon="lock-reset" variant="secondary" onPress={() => ouvrir(a)} />
          </View>
        )}
      />

      <Sheet visible={Boolean(cible)} onClose={() => setCible(null)} title={T("Nouveau mot de passe")} subtitle={cible?.partnerNom} icon="lock-reset">
        <View style={{ gap: 12 }}>
          <Field label={T("Nouveau mot de passe")} value={mdp} onChangeText={setMdp} placeholder={T("Au moins 8 caractères")} autoCapitalize="none" autoCorrect={false} />
          <Text style={stylesGestion.petit}>
            {T("Un email de confirmation sera envoyé à")} <Text style={{ color: colors.white, fontFamily: fonts.interSemiBold }}>{cible?.email}</Text>.{" "}
            {T("Le changement ne sera actif qu'après confirmation.")}
          </Text>
          {retour ? <Text style={[styles.attente, { fontSize: 12 }]}>{retour}</Text> : null}
          <Button label={envoi ? T("Envoi…") : T("Envoyer la confirmation")} icon="save" loading={envoi} disabled={mdp.length < 8} onPress={envoyer} />
        </View>
      </Sheet>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  logo: { width: 44, height: 44, borderRadius: 22, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  attente: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 11, marginTop: 2 },
});
