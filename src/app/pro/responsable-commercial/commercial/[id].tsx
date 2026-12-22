import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonEquipe, SaisiePin } from "@/components/commerciaux/Equipe";
import { CarteKpi, RangKpi, Vide, stylesCompta } from "@/components/comptable/Commun";
import { EcranRC } from "@/components/responsable-commercial/Commun";
import { CarteSA, COULEURS_SA, initiales } from "@/components/superadmin/Commun";
import { Icon } from "@/components/ui/Icon";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, OPERATEURS } from "@/hooks/commercial";
import { statsCommerciauxSA, useCommerciauxSA } from "@/hooks/superadmin";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROUGE = "#a80008";
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });

/** Fiche d'un commercial — web/app/responsable-commercial/(protege)/commerciaux/[id]. */
export default function CommercialRC() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useCommerciauxSA();
  const [pinOuvert, setPinOuvert] = useState(false);

  const mois = moisCourant();
  const stats = useMemo(() => (q.data ? statsCommerciauxSA(q.data, mois) : []), [q.data, mois]);
  const parId = useMemo(() => new Map(stats.map((x) => [x.id, x])), [stats]);
  const c = id ? parId.get(id) : undefined;
  const demande = useMemo(() => (q.data?.demandesPin ?? []).find((d) => d.commercial_id === id) ?? null, [q.data, id]);
  const recentes = useMemo(() => (c ? [...c.commissions].sort((a, b) => b.mois.localeCompare(a.mois)).slice(0, 12) : []), [c]);

  const nom = c ? `${c.prenom} ${c.nom}` : "";
  const op = c ? OPERATEURS.find((o) => o.value === c.operateur_paiement) : undefined;

  return (
    <EcranRC titre={nom || "Commercial"} chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      {!c ? (
        <Message icon="person-off" title="Commercial introuvable." actionLabel="Retour à la liste" onAction={() => router.back()} />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        >
          <LinearGradient colors={["#E5000A", "#a80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.heros}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={s.avatar}><Text style={s.initiales}>{initiales(nom)}</Text></View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={s.nomHeros} numberOfLines={1}>{nom}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <Text style={s.pilule}>{c.code_commercial}</Text>
                  {c.ville || c.pays ? <Text style={s.pilule}>{[c.ville, c.pays].filter(Boolean).join(", ")}</Text> : null}
                  {demande ? <Text style={[s.pilule, { backgroundColor: colors.white, color: colors.otelixRed }]}>{T("PIN oublié en attente")}</Text> : null}
                </View>
              </View>
            </View>
            {pinOuvert ? (
              <SaisiePin
                commercialId={c.id}
                demandeId={demande?.id}
                onFini={() => { setPinOuvert(false); qc.invalidateQueries({ queryKey: ["superadmin", "commerciaux"] }); }}
                onAnnuler={() => setPinOuvert(false)}
              />
            ) : (
              <View style={{ flexDirection: "row" }}>
                <BoutonEquipe libelle="Réinitialiser le PIN" icone="lock-reset" onPress={() => setPinOuvert(true)} />
              </View>
            )}
          </LinearGradient>

          <RangKpi>
            <CarteKpi icone="domain" libelle="Hôtels parrainés" valeur={`${c.totalHotels} (${c.hotelsActifs} ${T("actif(s)")})`} fond={ROUGE} />
            <CarteKpi icone="payments" libelle="Gains ce mois" valeur={montantLocal(c.gainsCeMois, c.pays)} fond={ROUGE} />
            <CarteKpi icone="account-balance-wallet" libelle="Gains totaux" valeur={montantLocal(c.gainsTotal, c.pays)} fond={ROUGE} />
            <CarteKpi
              icone="diversity-3"
              libelle="Filleuls"
              valeur={String(c.filleuls.length)}
              sous={c.gainsReseau > 0 ? `${montantLocal(c.gainsReseau, c.pays)} ${T("réseau")}` : undefined}
              fond={ROUGE}
            />
          </RangKpi>

          <CarteSA titre="Informations">
            <Info libelle="Téléphone" valeur={c.telephone || "—"} />
            <Info libelle="Email" valeur={c.email || "—"} />
            <Info libelle="Opérateur mobile money" valeur={op ? T(op.label) : "—"} />
            <Info libelle="Ville / Commune" valeur={[c.ville, c.commune].filter(Boolean).join(" / ") || "—"} />
            <Info libelle="Pays" valeur={c.pays || "—"} />
            <Info libelle="Inscrit le" valeur={dateFr(c.created_at)} />
            {c.parrain ? (
              <Pressable onPress={() => router.push(`/pro/responsable-commercial/commercial/${c.parrain?.id}` as never)} style={s.info}>
                <Text style={stylesCompta.detail}><Tr>{"Parrainé par"}</Tr></Text>
                <Text style={[s.valeur, { color: colors.otelixRed }]}>{c.parrain.prenom} {c.parrain.nom} ({c.parrain.code_commercial})</Text>
              </Pressable>
            ) : null}
          </CarteSA>

          <CarteSA titre="Hôtels parrainés">
            {c.parrainages.length === 0 ? (
              <Vide texte="Aucun hôtel parrainé pour le moment." />
            ) : (
              c.parrainages.map((p, i) => {
                const actif = p.hotels?.statut === "actif";
                return (
                  <View key={`${p.hotel_id}-${i}`} style={stylesCompta.ligne}>
                    <View style={[s.rond, { backgroundColor: `${COULEURS_SA.bleu}22` }]}><Icon name="domain" size={16} color={COULEURS_SA.bleu} /></View>
                    <Text style={[stylesCompta.nom, { flex: 1 }]} numberOfLines={1}>{p.hotels?.nom ?? T("Hôtel inconnu")}</Text>
                    <View style={{ alignItems: "flex-end", gap: 2 }}>
                      <Text style={[s.statut, { color: actif ? COULEURS_SA.emeraude : "#f87171" }]}>{T(actif ? "Actif" : "Suspendu")}</Text>
                      <Text style={stylesCompta.ref}>{dateFr(p.created_at)}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </CarteSA>

          <CarteSA titre={`${T("Réseau")} · ${c.filleuls.length} ${T("filleul(s)")}`}>
            {c.filleuls.length === 0 ? (
              <Vide texte="Aucun filleul pour le moment." />
            ) : (
              c.filleuls.map((f) => {
                const e = parId.get(f.id);
                return (
                  <Pressable key={f.id} onPress={() => router.push(`/pro/responsable-commercial/commercial/${f.id}` as never)} style={stylesCompta.ligne}>
                    <View style={s.rond}><Icon name="person" size={16} color={colors.otelixRed} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={stylesCompta.nom} numberOfLines={1}>{f.prenom} {f.nom}</Text>
                      <Text style={stylesCompta.ref}>{f.code_commercial}</Text>
                    </View>
                    {e ? (
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={stylesCompta.nom}>{e.totalHotels} {T("hôtel(s)")}</Text>
                        <Text style={stylesCompta.ref}>{montantLocal(e.gainsCeMois, f.pays)} {T("ce mois")}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </CarteSA>

          <CarteSA titre="Historique des commissions">
            {recentes.length === 0 ? (
              <Vide texte="Aucune commission enregistrée pour le moment." />
            ) : (
              recentes.map((k, i) => (
                <View key={i} style={stylesCompta.ligne}>
                  <Text style={[stylesCompta.detail, { flex: 1, textTransform: "capitalize" }]}>
                    {new Date(k.mois).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} · {T(k.type === "reseau" ? "réseau" : "direct")}
                  </Text>
                  <Text style={stylesCompta.montant}>{montantLocal(k.montant_fcfa, c.pays)}</Text>
                </View>
              ))
            )}
          </CarteSA>

          <CarteSA titre="Accès">
            {demande ? (
              <View style={{ gap: 6 }}>
                <Text style={stylesCompta.detail}><Tr>{"Ce commercial a demandé une réinitialisation de PIN."}</Tr></Text>
                {demande.message ? <Text style={[stylesCompta.detail, { fontStyle: "italic" }]}>« {demande.message} »</Text> : null}
                <Text style={stylesCompta.ref}>{dateFr(demande.created_at)}</Text>
              </View>
            ) : (
              <Text style={stylesCompta.detail}><Tr>{"Aucune demande de réinitialisation en attente."}</Tr></Text>
            )}
          </CarteSA>
        </ScrollView>
      )}
    </EcranRC>
  );
}

function Info({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={s.info}>
      <Text style={stylesCompta.detail}><Tr>{libelle}</Tr></Text>
      <Text style={s.valeur} numberOfLines={2}>{valeur}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  heros: { borderRadius: 20, padding: 18, gap: 14 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  initiales: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  nomHeros: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  pilule: { overflow: "hidden", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.15)", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  valeur: { flexShrink: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  rond: { width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(229,0,10,0.1)", alignItems: "center", justifyContent: "center" },
  statut: { fontFamily: fonts.interSemiBold, fontSize: 11 },
});
