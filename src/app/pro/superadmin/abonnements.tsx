import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COULEURS_SA, EcranSuperadmin, fcfa } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { renouvelerAbonnementSA, useAbonnementsSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const MOYENS = [
  { id: "wave", libelle: "Wave" },
  { id: "orange", libelle: "Orange Money" },
  { id: "moov", libelle: "Moov Money" },
  { id: "virement", libelle: "Virement" },
  { id: "cash", libelle: "Espèces" },
];

/**
 * Gestion des abonnements — portage de web/app/superadmin/abonnements :
 * compteurs, alertes (expirés / sous 7 jours) avec enregistrement d'un
 * renouvellement, historique des paiements.
 */
export default function SuperadminAbonnements() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useAbonnementsSA();
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [moyen, setMoyen] = useState("wave");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [maintenant] = useState(() => Date.now());

  const abonnements = useMemo(() => q.data?.abonnements ?? [], [q.data]);
  const hotels = useMemo(() => q.data?.hotels ?? [], [q.data]);

  // Jours restants calculés depuis le dernier abonnement (expires_at), comme le web.
  const parHotel = useMemo(
    () =>
      hotels.map((h) => {
        const dernier = abonnements
          .filter((a) => a.hotel_id === h.id)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
        const jours = dernier?.expires_at ? Math.ceil((new Date(dernier.expires_at).getTime() - maintenant) / 86_400_000) : 999;
        return { ...h, jours, statutAbo: dernier?.statut ?? h.statut };
      }),
    [hotels, abonnements, maintenant],
  );
  const expires = parHotel.filter((h) => h.statutAbo === "suspendu" || h.jours < 0);
  const bientot = parHotel.filter((h) => h.jours <= 7 && h.jours > 0);
  const actifs = parHotel.filter((h) => h.statutAbo === "actif" && !bientot.some((b) => b.id === h.id));

  const renouveler = async (hotelId: string) => {
    setOccupe(true);
    setErreur(null);
    try {
      await renouvelerAbonnementSA(hotelId, moyen);
      setOuvert(null);
      qc.invalidateQueries({ queryKey: ["superadmin"] });
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec du renouvellement."));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <EcranSuperadmin titre="Abonnements" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Gestion des Abonnements"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Suivi des abonnements et renouvellements de tous les hôtels."}</Tr></Text>
        </View>

        <View style={styles.stats}>
          <Stat icone="apartment" libelle="Total hôtels" valeur={hotels.length} sous="hôtels enregistrés" fond="#12141D" />
          <Stat icone="check-circle" libelle="Actifs" valeur={actifs.length} sous="en règle" fond="#0b6b4f" />
          <Stat icone="schedule" libelle="Expirent bientôt" valeur={bientot.length} sous="sous 7 jours" fond="#23468f" />
          <Stat icone="block" libelle="Expirés / Bloqués" valeur={expires.length} sous="accès bloqué" fond="#8a0006" />
        </View>

        {expires.length + bientot.length > 0 ? (
          <View style={styles.bloc}>
            <View style={styles.alerteEntete}>
              <Icon name="warning" size={20} color={colors.error} />
              <Text style={styles.alerteTitre}><Tr>{"Alertes urgentes"}</Tr></Text>
            </View>
            {[...expires, ...bientot].map((h) => {
              const expire = expires.some((x) => x.id === h.id);
              const estOuvert = ouvert === h.id;
              return (
                <View key={h.id} style={styles.ligne}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Icon name={expire ? "block" : "schedule"} size={22} color={expire ? colors.error : COULEURS_SA.bleu} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nom}>{h.nom}</Text>
                      <Text style={[styles.detail, { color: expire ? "#f87171" : COULEURS_SA.bleu }]}>
                        {expire ? T("Expiré — accès bloqué") : `${T("Expire dans")} ${h.jours} ${T("jour")}${h.jours > 1 ? "s" : ""}`}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => { setOuvert(estOuvert ? null : h.id); setErreur(null); }}
                      style={[styles.bouton, { borderColor: COULEURS_SA.emeraude }]}
                    >
                      <Text style={[styles.boutonTexte, { color: COULEURS_SA.emeraude }]}><Tr>{"Enregistrer un renouvellement"}</Tr></Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/pro/superadmin/hotel/${h.id}` as never)}
                      style={[styles.bouton, expire ? { backgroundColor: colors.error, borderColor: colors.error } : { borderColor: COULEURS_SA.bleu }]}
                    >
                      <Text style={[styles.boutonTexte, { color: expire ? colors.white : COULEURS_SA.bleu }]}>{expire ? T("Gérer") : T("Voir")}</Text>
                    </Pressable>
                  </View>
                  {estOuvert ? (
                    <View style={{ gap: 10 }}>
                      <View style={styles.choix}>
                        {MOYENS.map((m) => (
                          <Pressable key={m.id} onPress={() => setMoyen(m.id)} style={[styles.puce, moyen === m.id && styles.puceActive]}>
                            <Text style={[styles.puceTexte, moyen === m.id && { color: colors.white }]}><Tr>{m.libelle}</Tr></Text>
                          </Pressable>
                        ))}
                      </View>
                      <Button label="Confirmer" loading={occupe} onPress={() => renouveler(h.id)} style={{ backgroundColor: COULEURS_SA.emeraude }} />
                      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.bloc}>
          <View style={styles.historiqueEntete}>
            <Icon name="receipt" size={20} color={COULEURS_SA.emeraude} />
            <Text style={styles.historiqueTitre}><Tr>{"Historique des paiements"}</Tr></Text>
            <Text style={styles.compteur}>{abonnements.length} {T("entrées")}</Text>
          </View>
          {abonnements.length === 0 ? (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 28 }}>
              <Icon name="receipt" size={40} color={colors.white20} />
              <Text style={styles.detail}><Tr>{"Aucun paiement enregistré"}</Tr></Text>
            </View>
          ) : (
            abonnements.map((a) => {
              const h = hotels.find((x) => x.id === a.hotel_id);
              const prestige = a.plan === "prestige";
              return (
                <View key={a.id} style={styles.ligne}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={[styles.nom, { flex: 1 }]} numberOfLines={1}>{h?.nom ?? `${a.hotel_id.slice(0, 8)}…`}</Text>
                    <Text style={styles.montant}>{a.montant != null ? fcfa(a.montant) : "—"}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <View style={[styles.pastille, { backgroundColor: prestige ? "rgba(229,0,10,0.15)" : colors.white10 }]}>
                      <Text style={[styles.pastilleTexte, { color: prestige ? colors.otelixRed : colors.white70 }]}>{a.plan}</Text>
                    </View>
                    <Text style={[styles.detail, { textTransform: "capitalize" }]}>{a.moyen_paiement ?? "—"}</Text>
                    <Text style={styles.detail}>
                      {new Date(a.created_at).toLocaleDateString("fr-FR")} → {a.expires_at ? new Date(a.expires_at).toLocaleDateString("fr-FR") : "—"}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </EcranSuperadmin>
  );
}

function Stat({ icone, libelle, valeur, sous, fond }: { icone: IconName; libelle: string; valeur: number; sous: string; fond: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: fond }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <View style={styles.statRond}><Icon name={icone} size={18} color={colors.white} /></View>
        <Text style={styles.statLibelle} numberOfLines={2}><Tr>{libelle}</Tr></Text>
      </View>
      <Text style={styles.statValeur}>{valeur}</Text>
      <Text style={styles.statSous}><Tr>{sous}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { flexGrow: 1, flexBasis: "45%", borderRadius: 18, padding: 14, gap: 8 },
  statRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statLibelle: { flex: 1, textAlign: "right", color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  statSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  bloc: { borderRadius: 20, overflow: "hidden", backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  alerteEntete: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: "rgba(186,26,26,0.06)" },
  alerteTitre: { color: colors.error, fontFamily: fonts.syneBold, fontSize: 16 },
  historiqueEntete: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  historiqueTitre: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  compteur: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.white08 },
  ligne: { gap: 8, padding: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13 },
  bouton: { flexShrink: 1, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
  boutonTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  choix: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  puceActive: { backgroundColor: COULEURS_SA.emeraude, borderColor: COULEURS_SA.emeraude },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "capitalize" },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
});
