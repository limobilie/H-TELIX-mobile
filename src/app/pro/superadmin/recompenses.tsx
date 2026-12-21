import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteSA, COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { decernerRecompenseSA, popupPalmaresSA, useRecompensesSA, type RecompensesSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Palmarès & Récompenses — portage de web/app/superadmin/recompenses. */
export default function SuperadminRecompenses() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useRecompensesSA();
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [popup, setPopup] = useState<boolean | null>(null);
  const d = q.data;
  const popupActif = popup ?? d?.popupActif ?? true;

  const hotel = (id: string) => d?.hotels.find((h) => h.id === id);
  const deja = (id: string, type: string, periode: string) => d?.recompenses.some((r) => r.hotel_id === id && r.type === type && r.periode === periode);

  const basculerPopup = async (v: boolean) => {
    setPopup(v);
    try {
      await popupPalmaresSA(v);
      await qc.invalidateQueries({ queryKey: ["superadmin", "recompenses"] });
    } catch (e) {
      setPopup(!v);
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    }
  };

  const decerner = async (id: string, type: "mois" | "annee", periode: string, nb: number) => {
    setEnvoi(`${id}-${type}`);
    try {
      await decernerRecompenseSA(id, type, periode, nb);
      await qc.invalidateQueries({ queryKey: ["superadmin", "recompenses"] });
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(null);
    }
  };

  const classement = (type: "mois" | "annee", bloc: RecompensesSA["mois"]) => {
    const premier = type === "mois" ? "🥇" : "🏆";
    const reduction = type === "mois" ? "-10%" : "-20%";
    const couleur = type === "mois" ? COULEURS_SA.bleu : colors.otelixRed;
    if (bloc.top.length === 0) {
      return (
        <View style={{ alignItems: "center", paddingVertical: 20, gap: 6 }}>
          <Icon name="hotel" size={32} color={colors.white50} />
          <Text style={styles.petit}>{type === "mois" ? T("Aucune réservation ce mois") : T("Aucune réservation cette année")}</Text>
        </View>
      );
    }
    return bloc.top.map(([id, nb], i) => {
      const h = hotel(id);
      const cle = `${id}-${type}`;
      return (
        <View key={id} style={[styles.ligne, i === 0 && { backgroundColor: `${couleur}11` }]}>
          <Text style={styles.rang}>{i === 0 ? premier : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}</Text>
          <View style={styles.logo}>
            {h?.logo_url ? <Image source={{ uri: h.logo_url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : <Icon name="hotel" size={18} color={colors.white60} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.nom} numberOfLines={1}>{h?.nom ?? id.slice(0, 8)}</Text>
            <Text style={styles.petit}>{nb} {T("réservation(s)")}</Text>
          </View>
          {i === 0 ? (
            deja(id, type, bloc.periode) ? (
              <View style={styles.decernee}>
                <Icon name="check-circle" size={15} color={COULEURS_SA.emeraude} />
                <Text style={[styles.btnTexte, { color: COULEURS_SA.emeraude }]}><Tr>{"Décernée"}</Tr></Text>
              </View>
            ) : (
              <Pressable disabled={envoi === cle} onPress={() => decerner(id, type, bloc.periode, nb)} style={[styles.btn, { backgroundColor: couleur }]}>
                {envoi === cle ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="emoji-events" size={15} color={colors.white} />}
                <Text style={styles.btnTexte}>{T("Décerner")} {reduction}</Text>
              </Pressable>
            )
          ) : null}
        </View>
      );
    });
  };

  return (
    <EcranSuperadmin titre="Récompenses" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Palmarès & Récompenses"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Décernez les récompenses aux meilleurs hôtels. Une réduction automatique est appliquée sur leur prochain abonnement."}</Tr></Text>
        </View>

        <View style={styles.carte}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.nom}><Tr>{"Popup Palmarès sur le site public"}</Tr></Text>
            <Text style={styles.petit}><Tr>{"Affiche le meilleur hôtel du mois/de l'année aux visiteurs de la page hôtels. Se désactive ici sans affecter les récompenses ci-dessous."}</Tr></Text>
          </View>
          <Switch value={popupActif} onValueChange={basculerPopup} trackColor={{ true: COULEURS_SA.emeraude, false: colors.white20 }} />
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={[styles.regle, { borderColor: "rgba(59,111,217,0.3)" }]}>
            <Text style={{ fontSize: 22 }}>🥇</Text>
            <Text style={styles.nom}><Tr>{"Meilleur du mois"}</Tr></Text>
            <Text style={styles.petit}>{T("Réduction de")} <Text style={{ color: COULEURS_SA.bleu, fontFamily: fonts.interBold }}>-10%</Text> {T("sur le prochain abonnement")}</Text>
          </View>
          <View style={[styles.regle, { borderColor: "rgba(229,0,10,0.3)" }]}>
            <Text style={{ fontSize: 22 }}>🏆</Text>
            <Text style={styles.nom}><Tr>{"Meilleur de l'année"}</Tr></Text>
            <Text style={styles.petit}>{T("Réduction de")} <Text style={{ color: colors.otelixRed, fontFamily: fonts.interBold }}>-20%</Text> {T("sur le prochain abonnement")}</Text>
          </View>
        </View>

        {d ? (
          <>
            <CarteSA titre={`🥇 ${T("Meilleur Hôtel du Mois")}`}>
              <Text style={styles.petit}>{d.mois.periode} · -10% {T("sur abonnement")}</Text>
              {classement("mois", d.mois)}
            </CarteSA>
            <CarteSA titre={`🏆 ${T("Meilleur Hôtel de l'Année")}`}>
              <Text style={styles.petit}>{d.annee.periode} · -20% {T("sur abonnement")}</Text>
              {classement("annee", d.annee)}
            </CarteSA>
            {d.recompenses.length > 0 ? (
              <CarteSA titre="Historique des récompenses">
                {d.recompenses.map((r) => (
                  <View key={r.id} style={styles.ligne}>
                    <Text style={{ fontSize: 18 }}>{r.type === "mois" ? "🥇" : "🏆"}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nom}>{hotel(r.hotel_id)?.nom ?? r.hotel_id.slice(0, 8)}</Text>
                      <Text style={styles.petit}>{r.type === "mois" ? T("Mois") : T("Année")} {r.periode} · {r.nb_reservations} {T("réservations")}</Text>
                    </View>
                    <Text style={[styles.nom, { color: COULEURS_SA.bleu }]}>-{r.reduction}%</Text>
                    <Text style={[styles.etat, r.appliquee ? null : { color: COULEURS_SA.emeraude, backgroundColor: "rgba(16,185,129,0.1)" }]}>
                      {r.appliquee ? T("Utilisée") : T("Active")}
                    </Text>
                  </View>
                ))}
              </CarteSA>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  carte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  regle: { flex: 1, gap: 4, padding: 14, borderRadius: 16, borderWidth: 2, backgroundColor: "rgba(16,18,26,0.85)" },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rang: { width: 30, textAlign: "center", color: colors.white70, fontFamily: fonts.syneBold, fontSize: 15 },
  logo: { width: 38, height: 38, borderRadius: 10, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  btnTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  decernee: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: "rgba(16,185,129,0.1)" },
  etat: { color: colors.white60, fontFamily: fonts.interMedium, fontSize: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.white08, overflow: "hidden" },
});
