import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoostSheet } from "@/components/feed/BoostSheet";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  CATEGORIES_DEPENSE,
  useAjouterDepense,
  useStatistiquesHotel,
  useSupprimerDepense,
  type CategorieDepense,
} from "@/hooks/pro-statistiques";
import { alerte } from "@/lib/alerte";
import { dateCourte, dateHeure, fcfa, moisAnnee, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const VERT = "#10B981";
const ROUGE = "#EF4444";
const signe = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Statistiques de l'établissement — port natif du tableau de bord complet
 * du site (web/app/admin/dashboard) : KPI du jour, revenus, avis, vidéos du
 * feed, maintenance, historique mensuel et dépenses du jour.
 */
export default function StatistiquesScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId, acteur } = useHotelPro();
  const stats = useStatistiquesHotel(hotelId);
  const ajouter = useAjouterDepense(hotelId, acteur?.id);
  const supprimer = useSupprimerDepense(hotelId);
  const [boost, setBoost] = useState<string | null>(null);
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [categorie, setCategorie] = useState<CategorieDepense>("autre");

  const d = stats.data;

  const enregistrerDepense = () => {
    const m = Number(montant.replace(/\s/g, "").replace(",", "."));
    if (!m || m <= 0 || !motif.trim()) {
      alerte("Dépense incomplète", "Indiquez un montant et un motif.");
      return;
    }
    ajouter.mutate(
      { montant: m, motif, categorie },
      {
        onSuccess: () => { setMontant(""); setMotif(""); setCategorie("autre"); },
        onError: (e) => alerte("Enregistrement impossible", e instanceof Error ? e.message : undefined),
      },
    );
  };

  const confirmerSuppression = (id: string) =>
    alerte("Supprimer cette dépense ?", undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: () => supprimer.mutate(id, { onError: (e) => alerte("Échec de la suppression", e instanceof Error ? e.message : undefined) }),
      },
    ]);

  return (
    <EcranHotel
      titre="Statistiques"
      chargement={chargement || (Boolean(hotelId) && stats.isLoading)}
      hotelId={hotelId}
      erreur={stats.isError}
      onReessayer={() => { stats.refetch(); }}
    >
      {d ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => { stats.refetch(); }} tintColor={colors.white} />}
        >
          {d.nomHotel ? <Text style={stylesPro.detail}>{Tauto("État de")} {d.nomHotel}</Text> : null}

          {/* ── KPI ── */}
          <View style={styles.kpis}>
            <Kpi
              icone="bed"
              libelle="Taux d'occupation"
              valeur={`${d.occupation}%`}
              badge={`${signe(d.evolutionOccupation)} pts ${Tauto("vs hier")}`}
              couleurBadge={d.evolutionOccupation >= 0 ? VERT : ROUGE}
            />
            <Kpi
              icone="group"
              libelle="Clients présents"
              valeur={nombre(d.clientsPresents)}
              badge={`${Tauto("Capacité")} : ${d.capacite}`}
              couleurBadge={colors.white50}
            />
            <Kpi
              icone="warning"
              libelle="Alertes"
              valeur={nombre(d.tickets.length)}
              badge={d.tickets.length ? Tauto("Action requise") : Tauto("Aucune")}
              couleurBadge={d.tickets.length ? ROUGE : colors.white50}
            />
            <Kpi
              icone="play-circle"
              libelle="Vues vidéos feed"
              valeur={nombre(d.vuesTotal)}
              badge={d.vuesTotal > 0 ? Tauto("En direct") : Tauto("0 vue")}
              couleurBadge={d.vuesTotal > 0 ? VERT : colors.white50}
            />
          </View>

          {/* ── Revenus cumulés ── */}
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <View style={styles.titreIcone}>
                <Icon name="payments" size={20} color={colors.otelixRed} />
                <Text style={stylesPro.titre}><Tr>{"Revenus cumulés"}</Tr></Text>
              </View>
              <Pastille libelle={`${signe(d.evolutionRevenus)}% ${Tauto("vs hier")}`} couleur={d.evolutionRevenus >= 0 ? VERT : ROUGE} />
            </View>
            <Text style={styles.grosChiffre} numberOfLines={1} adjustsFontSizeToFit>{fcfa(d.revenus.total)}</Text>
            <Ligne libelle="Hébergement" valeur={fcfa(d.revenus.hebergement)} />
            {d.revenus.walkin ? <Ligne libelle="Walk-in" valeur={fcfa(d.revenus.walkin)} /> : null}
            <Ligne libelle="Restauration" valeur={fcfa(d.revenus.restauration)} />
            <Ligne libelle="Dépenses du jour" valeur={`- ${fcfa(d.revenus.depenses)}`} couleur={ROUGE} />
          </View>

          {/* ── Majordome Yield ── */}
          <View style={styles.raccourcis}>
            <Raccourci icone="insights" libelle="Majordome Yield" href="/pro/ia-yield" />
            <Raccourci icone="calendar-view-week" libelle="Planning" href="/pro/reservations" />
            <Raccourci icone="account-balance" libelle="Finances" href="/pro/finances" />
          </View>

          {/* ── Avis ── */}
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <View style={styles.titreIcone}>
                <Icon name="rate-review" size={20} color={colors.otelixRed} />
                <Text style={stylesPro.titre}><Tr>{"Avis & Notoriété"}</Tr></Text>
              </View>
              <Text style={styles.note}>★ {d.avis.moyenne.toFixed(1)} · {d.avis.total}</Text>
            </View>
            {d.avis.total ? (
              <Pastille
                libelle={d.avis.enAttente ? `${d.avis.enAttente} ${Tauto("en attente de réponse")}` : "100% répondu"}
                couleur={d.avis.enAttente ? ROUGE : VERT}
              />
            ) : null}
            {d.avis.recents.length ? (
              d.avis.recents.map((a) => (
                <View key={a.id} style={styles.avis}>
                  <View style={stylesPro.ligne}>
                    <Text style={styles.avisNom} numberOfLines={1}>{(a.client_nom || "Client").replace(/^@/, "")}</Text>
                    <Text style={styles.note}>★ {a.rating_global ?? 5}/5</Text>
                  </View>
                  {a.commentaire ? <Text style={styles.avisTexte} numberOfLines={2}>« {a.commentaire} »</Text> : null}
                  <View style={stylesPro.ligne}>
                    <Text style={stylesPro.petit}>{dateCourte(a.created_at)}</Text>
                    <Text style={[stylesPro.petit, { color: a.reponse_hotel ? VERT : ROUGE }]}>
                      <Tr>{a.reponse_hotel ? "Répondu" : "À répondre"}</Tr>
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <Text style={stylesPro.petit}><Tr>{"Aucun avis client pour le moment."}</Tr></Text>
            )}
            <Button label="Gérer les avis & répondre" variant="secondary" onPress={() => router.push("/pro/etablissement?onglet=avis" as never)} />
          </View>

          {/* ── Vidéos du feed ── */}
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <View style={styles.titreIcone}>
                <Icon name="play-circle" size={20} color={colors.otelixRed} />
                <Text style={stylesPro.titre}><Tr>{"Vidéos du feed"}</Tr></Text>
              </View>
              <Pastille
                libelle={d.nbBoosts ? `${d.nbBoosts} ${Tauto("boostée(s)")}` : "Diffusion organique"}
                couleur={d.nbBoosts ? VERT : colors.white50}
              />
            </View>
            {d.videos.length ? (
              d.videos.map((v, i) => (
                <View key={v.url} style={[stylesPro.ligne, styles.video]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={stylesPro.titre}>{Tauto("Vidéo")} #{i + 1}</Text>
                    <Text style={stylesPro.detail}>{nombre(v.vues)} {Tauto(v.vues <= 1 ? "vue" : "vues")}</Text>
                    {v.boostee ? <Text style={[stylesPro.petit, { color: colors.otelixRed }]}><Tr>{"BOOST actif"}</Tr></Text> : null}
                  </View>
                  <Pressable onPress={() => setBoost(v.url)} style={styles.boost} accessibilityRole="button">
                    <Icon name="rocket-launch" size={16} color={colors.white} />
                    <Text style={styles.boostTexte}><Tr>{v.boostee ? "Prolonger" : "Booster"}</Tr></Text>
                  </Pressable>
                </View>
              ))
            ) : (
              <Text style={stylesPro.petit}><Tr>{"Aucune vidéo publiée pour le moment."}</Tr></Text>
            )}
          </View>

          {/* ── Maintenance ── */}
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <View style={styles.titreIcone}>
                <Icon name="build" size={20} color={colors.otelixRed} />
                <Text style={stylesPro.titre}><Tr>{"Maintenance"}</Tr></Text>
              </View>
              <Pastille libelle={`${d.tickets.length} ${Tauto("actives")}`} couleur={d.tickets.length ? ROUGE : colors.white50} />
            </View>
            {d.tickets.slice(0, 3).map((t) => {
              const urgent = t.priorite === "critique" || t.priorite === "haute";
              return (
                <View key={t.id} style={[styles.ticket, { borderLeftColor: urgent ? ROUGE : colors.hospitalityGold }]}>
                  <Text style={stylesPro.titre} numberOfLines={1}>{Tauto("Ch.")} {t.chambre} — {t.type}</Text>
                  <Text style={stylesPro.petit}>{Tauto("Priorité")} : {t.priorite.toUpperCase()} · {t.statut.toUpperCase()}</Text>
                </View>
              );
            })}
            {!d.tickets.length ? <Text style={stylesPro.petit}><Tr>{"Aucun ticket en cours."}</Tr></Text> : null}
            <Button label="Voir tout le planning" variant="secondary" onPress={() => router.push("/pro/maintenance" as never)} />
          </View>

          {/* ── Historique des revenus ── */}
          <View style={stylesPro.carte}>
            <View style={styles.titreIcone}>
              <Icon name="bar-chart" size={20} color={colors.otelixRed} />
              <Text style={stylesPro.titre}><Tr>{"Historique des revenus"}</Tr></Text>
            </View>
            <Text style={stylesPro.petit}><Tr>{"Détail mensuel · Toutes périodes"}</Tr></Text>
            {d.historique.length ? (
              <>
                {(() => {
                  const max = Math.max(...d.historique.map((h) => h.total), 1);
                  return d.historique.map((h) => (
                    <View key={h.cle} style={{ gap: 4, marginTop: 6 }}>
                      <View style={stylesPro.ligne}>
                        <Text style={stylesPro.detail}>{majuscule(moisAnnee(`${h.cle}-01`))} · {h.nb} {Tauto("rés.")}</Text>
                        <Text style={[stylesPro.titre, { color: VERT }]}>{fcfa(h.total)}</Text>
                      </View>
                      <View style={styles.barreFond}>
                        <View style={[styles.barre, { width: `${Math.round((h.total / max) * 100)}%` }]} />
                      </View>
                    </View>
                  ));
                })()}
                <View style={[stylesPro.ligne, styles.totalLigne]}>
                  <Text style={stylesPro.titre}>
                    <Tr>{"Total"}</Tr> · {d.historique.reduce((s, h) => s + h.nb, 0)}
                  </Text>
                  <Text style={stylesPro.titre}>{fcfa(d.historique.reduce((s, h) => s + h.total, 0))}</Text>
                </View>
              </>
            ) : (
              <Text style={stylesPro.petit}><Tr>{"Aucune donnée de revenu pour le moment"}</Tr></Text>
            )}
          </View>

          {/* ── Dépenses du jour ── */}
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <View style={styles.titreIcone}>
                <Icon name="money-off" size={20} color={ROUGE} />
                <Text style={stylesPro.titre}><Tr>{"Dépenses du jour"}</Tr></Text>
              </View>
              {d.depensesJour.length ? <Text style={[stylesPro.titre, { color: ROUGE }]}>- {fcfa(d.revenus.depenses)}</Text> : null}
            </View>
            <Text style={stylesPro.petit}><Tr>{"Dépenses déduites du revenu journalier"}</Tr></Text>
            <Field label="Montant (FCFA)" value={montant} onChangeText={setMontant} keyboardType="numeric" placeholder="5 000" />
            <Field label="Motif" value={motif} onChangeText={setMotif} placeholder="ex : Achat produits nettoyage" />
            <Puces options={CATEGORIES_DEPENSE.map((c) => ({ cle: c, libelle: majuscule(c) }))} valeur={categorie} onChange={setCategorie} />
            <Button label={ajouter.isPending ? "Enregistrement…" : "Ajouter la dépense"} icon="add" onPress={enregistrerDepense} disabled={ajouter.isPending} />

            {d.depensesJour.map((dep) => (
              <View key={dep.id} style={[stylesPro.ligne, styles.depense]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={stylesPro.titre} numberOfLines={1}>{dep.motif}</Text>
                  <Text style={stylesPro.petit}>{Tauto(majuscule(dep.categorie))} · {dateHeure(dep.created_at)}</Text>
                </View>
                <Text style={[stylesPro.titre, { color: ROUGE }]}>{fcfa(dep.montant)}</Text>
                <Pressable onPress={() => confirmerSuppression(dep.id)} hitSlop={10} accessibilityLabel={Tauto("Supprimer")}>
                  <Icon name="delete-outline" size={20} color={colors.white50} />
                </Pressable>
              </View>
            ))}
            {!d.depensesJour.length ? <Text style={stylesPro.petit}><Tr>{"Aucune dépense enregistrée aujourd'hui"}</Tr></Text> : null}
          </View>
        </ScrollView>
      ) : null}

      <BoostSheet visible={Boolean(boost)} onClose={() => setBoost(null)} videoUrl={boost ?? ""} hotelId={hotelId} etablissement />
    </EcranHotel>
  );
}

function Kpi({ icone, libelle, valeur, badge, couleurBadge }: { icone: IconName; libelle: string; valeur: string; badge: string; couleurBadge: string }) {
  return (
    <View style={styles.kpi}>
      <Icon name={icone} size={20} color={colors.otelixRed} />
      <Text style={styles.kpiValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.kpiLibelle} numberOfLines={1}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiBadge, { color: couleurBadge }]} numberOfLines={1}>{badge}</Text>
    </View>
  );
}

function Ligne({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={stylesPro.ligne}>
      <Text style={stylesPro.detail}><Tr>{libelle}</Tr></Text>
      <Text style={[stylesPro.detail, { fontFamily: fonts.interBold }, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

function Raccourci({ icone, libelle, href }: { icone: IconName; libelle: string; href: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(href as never)}
      style={({ pressed }) => [styles.raccourci, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icone} size={22} color={colors.otelixRed} />
      <Text style={styles.raccourciTexte} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { width: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 3, borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 26 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  kpiBadge: { fontFamily: fonts.interMedium, fontSize: 11 },
  titreIcone: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  grosChiffre: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28, marginVertical: 4 },
  raccourcis: { flexDirection: "row", gap: 8 },
  raccourci: { flex: 1, alignItems: "center", gap: 6, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  raccourciTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 11 },
  note: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 13 },
  avis: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.white10 },
  avisNom: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13, flexShrink: 1 },
  avisTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12, fontStyle: "italic" },
  video: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.white10 },
  boost: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.otelixRed },
  boostTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  ticket: { padding: 10, borderRadius: 12, backgroundColor: colors.white10, borderLeftWidth: 4, gap: 2 },
  barreFond: { height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  barre: { height: 6, borderRadius: 3, backgroundColor: colors.otelixRed },
  totalLigne: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.white10 },
  depense: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.white10 },
});
