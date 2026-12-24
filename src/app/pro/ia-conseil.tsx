import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { demanderAuMajordome, useAnalyseConseil, type PeriodeConseil, type RecommandationConseil } from "@/hooks/pro-conseil";
import { useExchangeDisponible } from "@/hooks/pro-exchange";
import { ApiError } from "@/lib/api";
import { ouvrirHotel } from "@/lib/espaces";
import { nombre } from "@/lib/format";
import { colors, fonts } from "@/theme";

const VERT = "#10B981";
const AMBRE = "#F59E0B";
const VIOLET = "#A855F7";

type MessageChat = { id: string; role: "user" | "assistant"; contenu: string; heure: string };

function heure(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Majordome Conseil & Yield (web/app/admin/ia-conseil) : diagnostic, recommandations et questions. */
export default function IaConseilScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const [periode, setPeriode] = useState<PeriodeConseil>("30j");
  const analyse = useAnalyseConseil(hotelId, periode);
  const exchange = useExchangeDisponible(Boolean(hotelId));
  const [messages, setMessages] = useState<MessageChat[]>([]);
  const [saisie, setSaisie] = useState("");
  const [enCours, setEnCours] = useState(false);
  const defilement = useRef<ComponentRef<typeof ScrollView>>(null);
  const compteur = useRef(0);

  const d = analyse.data;
  const k = d?.kpis ?? null;
  const questions = [
    "Pourquoi mon taux d'occupation baisse en milieu de semaine ?",
    "Quel prix recommandes-tu pour mes chambres haut de gamme ?",
    ...(exchange.data ? ["Comment fonctionne la redirection intelligente OTELIX Exchange ?"] : []),
    "Quel est le retour sur investissement estimé du Boost Vidéo 50k FCFA ?",
  ];

  const ajouter = (role: MessageChat["role"], contenu: string) => {
    compteur.current += 1;
    const m: MessageChat = { id: `${role}_${compteur.current}`, role, contenu, heure: heure() };
    setMessages((prev) => [...prev, m]);
  };

  const demander = async (q: string) => {
    const question = q.trim();
    if (!question || enCours) return;
    ajouter("user", question);
    setSaisie("");
    setEnCours(true);
    try {
      ajouter("assistant", await demanderAuMajordome(periode, question));
    } catch (e) {
      ajouter("assistant", e instanceof ApiError || e instanceof Error ? e.message : "Erreur réseau. Réessayez.");
    } finally {
      setEnCours(false);
      setTimeout(() => defilement.current?.scrollToEnd({ animated: true }), 150);
    }
  };

  return (
    <EcranHotel
      titre="Majordome Conseil & Yield"
      chargement={chargement || (Boolean(hotelId) && analyse.isLoading)}
      hotelId={hotelId}
      erreur={analyse.isError}
      onReessayer={() => { analyse.refetch(); }}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
        <ScrollView
          ref={defilement}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={analyse.isRefetching} onRefresh={() => { analyse.refetch(); }} tintColor={colors.white} />}
        >
          <Text style={styles.titre}><Tr>OTELIX Majordome & Yield Management</Tr></Text>
          <Text style={stylesPro.detail}>
            <Tr>Diagnostic de performance et optimisation du RevPAR par votre Majordome pour</Tr>{" "}
            <Text style={{ color: colors.white, fontFamily: fonts.interBold }}>{d?.hotel?.nom || T("votre établissement")}</Text>
          </Text>

          <Puces
            valeur={periode}
            onChange={setPeriode}
            options={[
              { cle: "7j" as const, libelle: "7 derniers jours" },
              { cle: "30j" as const, libelle: "30 derniers jours" },
            ]}
          />

          {/* KPIs */}
          <View style={[stylesPro.carte, { borderColor: colors.otelixRed + "4D" }]}>
            <View style={stylesPro.ligne}>
              <Text style={styles.kpiLibelle}><Tr>Score Majordome</Tr></Text>
              <Icon name="auto-awesome" size={18} color={colors.otelixRed} />
            </View>
            <Text style={[styles.kpiValeur, { color: colors.otelixRed, fontSize: 34 }]}>
              {typeof k?.aiScore === "number" ? k.aiScore : "—"} <Text style={stylesPro.petit}>/ 100</Text>
            </Text>
            <View style={styles.jauge}>
              <View style={[styles.jaugePleine, { width: `${Math.max(0, Math.min(100, k?.aiScore ?? 0))}%` }]} />
            </View>
            {typeof k?.aiScore === "number" ? (
              <Text style={stylesPro.petit}>
                <Tr>{k.aiScore >= 75 ? "Bonne performance" : k.aiScore >= 50 ? "Potentiel d'optimisation" : "Potentiel d'optimisation élevé"}</Tr>
              </Text>
            ) : null}
          </View>
          <View style={styles.kpis}>
            <Kpi libelle="Taux d'Occupation" icone="hotel" valeur={k ? `${k.occupancyRate}%` : "—"} sous={k ? `Sur ${k.totalRooms} chambres configurées` : ""} />
            <Kpi libelle="RevPAR" icone="trending-up" valeur={k ? `${nombre(k.revpar)} F` : "—"} sous="Revenu moyen par chambre dispo" couleur={colors.otelixRed} />
          </View>
          <View style={styles.kpis}>
            <Kpi libelle="ADR (Prix Moyen)" icone="sell" valeur={k ? `${nombre(k.adr)} F` : "—"} sous="Tarif moyen par nuitée vendue" />
            <Kpi libelle="Chiffre d'Affaires" icone="payments" valeur={k ? `${nombre(k.totalRevenue)} F` : "—"} sous={k ? `Période de ${k.periodDays} jours` : ""} couleur={VERT} />
          </View>

          {/* Diagnostic */}
          {d?.diagnostic ? (
            <View style={stylesPro.carte}>
              <Entete icone="insights" titre="Diagnostic & Analyse du Majordome" />
              <Text style={styles.synthese}>{d.diagnostic.synthese}</Text>
              <Liste titre="Points Forts" icone="check-circle" couleur={VERT} elements={d.diagnostic.pointsForts} />
              <Liste titre="Axes de Gain" icone="warning" couleur={AMBRE} elements={d.diagnostic.axesAmelioration} />
            </View>
          ) : null}

          {d?.diagnostic && k ? (
            <View style={stylesPro.carte}>
              <Entete icone="calendar-month" titre="Flux Hebdomadaires" />
              <View style={[styles.flux, { borderColor: "#EF444433", backgroundColor: "#EF44441A" }]}>
                <Text style={[styles.fluxTitre, { color: "#EF4444" }]}><Tr>Jours Creux Identifiés</Tr></Text>
                <Text style={stylesPro.titre}>{k.slowDays.join(" et ") || "—"}</Text>
                <Text style={stylesPro.petit}><Tr>Cible prioritaire pour les offres de Yield Séjour Long et Boosts ciblés.</Tr></Text>
              </View>
              <View style={[styles.flux, { borderColor: VERT + "33", backgroundColor: VERT + "1A" }]}>
                <Text style={[styles.fluxTitre, { color: VERT }]}><Tr>Pics de Demande</Tr></Text>
                <Text style={stylesPro.titre}>{k.peakDays.join(" et ") || "—"}</Text>
                <Text style={stylesPro.petit}><Tr>Maintien des tarifs pleins conseillé. Partage de surcapacité possible sur Exchange.</Tr></Text>
              </View>
              <Button label="Voir le calendrier complet des réservations →" variant="secondary" onPress={() => router.push("/pro/reservations" as never)} />
            </View>
          ) : null}

          {/* Recommandations */}
          <Entete
            icone="bolt"
            titre={d?.recommendations.length ? `${d.recommendations.length} Actions Recommandées par votre Majordome` : "Actions Recommandées par votre Majordome"}
          />
          {(d?.recommendations ?? []).map((r) => <CarteRecommandation key={r.id} r={r} />)}

          {/* Questions */}
          <View style={stylesPro.carte}>
            <View style={[styles.rangee, { alignItems: "flex-start" }]}>
              <View style={styles.avatar}><Icon name="support-agent" size={20} color={colors.otelixRed} /></View>
              <View style={{ flex: 1 }}>
                <Text style={stylesPro.titre}><Tr>Posez une question stratégique à votre Majordome</Tr></Text>
                <Text style={stylesPro.petit}><Tr>Votre Majordome analyse les données en temps réel de</Tr> {d?.hotel?.nom ?? T("votre établissement")} <Tr>pour vous conseiller</Tr></Text>
              </View>
            </View>
            {questions.map((q) => (
              <Pressable key={q} onPress={() => demander(q)} disabled={enCours} style={styles.suggestion}>
                <Icon name="help" size={14} color={colors.otelixRed} />
                <Text style={[stylesPro.detail, { flex: 1 }]}><Tr>{q}</Tr></Text>
              </Pressable>
            ))}

            {messages.length > 0 ? (
              <View style={styles.fil}>
                {messages.map((m) => (
                  <View key={m.id} style={[styles.rangee, { alignItems: "flex-start", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }]}>
                    {m.role === "assistant" ? <View style={styles.avatarPetit}><Icon name="support-agent" size={16} color={colors.otelixRed} /></View> : null}
                    <View style={[styles.bulle, m.role === "user" ? styles.bulleMoi : styles.bulleIa]}>
                      <Text style={styles.bulleTexte}>{m.contenu}</Text>
                      <Text style={styles.bulleHeure}>{m.heure}</Text>
                    </View>
                  </View>
                ))}
                {enCours ? (
                  <Text style={[stylesPro.petit, { marginLeft: 40 }]}><Tr>Votre Majordome calcule votre recommandation stratégique...</Tr></Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.saisie}>
              <TextInput
                value={saisie}
                onChangeText={setSaisie}
                placeholder={T("Ex : Comment optimiser mes tarifs et remplir mes chambres en milieu de semaine ?")}
                placeholderTextColor={colors.white50}
                editable={!enCours}
                style={styles.champ}
                multiline
                returnKeyType="send"
                onSubmitEditing={() => demander(saisie)}
              />
              <Pressable
                onPress={() => demander(saisie)}
                disabled={!saisie.trim() || enCours}
                style={[styles.envoyer, (!saisie.trim() || enCours) && { opacity: 0.4 }]}
                accessibilityLabel={T("Demander")}
              >
                <Icon name="send" size={20} color={colors.white} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </EcranHotel>
  );
}

function CarteRecommandation({ r }: { r: RecommandationConseil }) {
  const couleur = r.type === "boost_video" ? colors.otelixRed : r.type === "marche_nocturne" ? VIOLET : colors.white50;
  return (
    <View style={[stylesPro.carte, { borderColor: r.type === "dynamic_pricing" || r.type === "exchange" ? colors.white10 : couleur + "4D" }]}>
      <View style={stylesPro.ligne}>
        <View style={[styles.badge, { borderColor: couleur + "4D", backgroundColor: couleur + "1A" }]}>
          <Text style={[styles.badgeTexte, { color: couleur }]}>{r.badge}</Text>
        </View>
        <View style={styles.impact}><Text style={styles.impactTexte}>{r.impactEstime}</Text></View>
      </View>
      <Text style={[stylesPro.titre, { fontSize: 16 }]}>{r.title}</Text>
      <Text style={stylesPro.detail}>{r.description}</Text>
      <Button
        label={r.actionCta}
        icon="arrow-forward"
        variant={r.type === "boost_video" ? "primary" : "secondary"}
        onPress={() => ouvrirHotel(r.payload?.href || "/admin/support")}
      />
    </View>
  );
}

function Entete({ icone, titre }: { icone: IconName; titre: string }) {
  return (
    <View style={styles.rangee}>
      <Icon name={icone} size={20} color={colors.otelixRed} />
      <Text style={[stylesPro.section, { flex: 1 }]}><Tr>{titre}</Tr></Text>
    </View>
  );
}

function Liste({ titre, icone, couleur, elements }: { titre: string; icone: IconName; couleur: string; elements: string[] }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.rangee, { gap: 6 }]}>
        <Icon name={icone} size={14} color={couleur} />
        <Text style={[styles.fluxTitre, { color: couleur }]}><Tr>{titre}</Tr></Text>
      </View>
      {elements.map((e, i) => (
        <View key={i} style={[styles.rangee, { alignItems: "flex-start", gap: 6 }]}>
          <Text style={{ color: couleur }}>•</Text>
          <Text style={[stylesPro.detail, { flex: 1 }]}>{e}</Text>
        </View>
      ))}
    </View>
  );
}

function Kpi({ libelle, icone, valeur, sous, couleur }: { libelle: string; icone: IconName; valeur: string; sous: string; couleur?: string }) {
  return (
    <View style={[stylesPro.carte, { flex: 1 }]}>
      <View style={stylesPro.ligne}>
        <Text style={styles.kpiLibelle} numberOfLines={2}><Tr>{libelle}</Tr></Text>
        <Icon name={icone} size={16} color={couleur ?? colors.white50} />
      </View>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {sous ? <Text style={stylesPro.petit}><Tr>{sous}</Tr></Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 10 },
  kpis: { flexDirection: "row", gap: 10 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", flex: 1 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  jauge: { height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  jaugePleine: { height: "100%", borderRadius: 3, backgroundColor: colors.otelixRed },
  synthese: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, backgroundColor: colors.card, padding: 12, borderRadius: 12 },
  flux: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 4 },
  fluxTitre: { fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase" },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2, flexShrink: 1 },
  badgeTexte: { fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase" },
  impact: { backgroundColor: VERT + "1A", borderColor: VERT + "33", borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  impactTexte: { color: VERT, fontFamily: fonts.interBold, fontSize: 11 },
  avatar: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.otelixRed + "1A", alignItems: "center", justifyContent: "center" },
  avatarPetit: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.otelixRed + "1A", alignItems: "center", justifyContent: "center", marginTop: 4 },
  suggestion: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  fil: { gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08 },
  bulle: { maxWidth: "85%", padding: 12, borderRadius: 16, borderWidth: 1 },
  bulleMoi: { backgroundColor: colors.otelixRed + "1A", borderColor: colors.otelixRed + "33", borderTopRightRadius: 4 },
  bulleIa: { backgroundColor: colors.card, borderColor: colors.white10, borderTopLeftRadius: 4 },
  bulleTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  bulleHeure: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, textAlign: "right", marginTop: 4 },
  saisie: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 4 },
  champ: { flex: 1, minHeight: 46, maxHeight: 120, color: colors.white, fontFamily: fonts.inter, fontSize: 13, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, paddingHorizontal: 12, paddingVertical: 12 },
  envoyer: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center" },
});
