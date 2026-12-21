import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { repondreAvisSA, supprimerAvisSA, useAvisSA, type AvisSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const AMBRE = "#FBBF24";
const VERT = "#34D399";
const ROSE = "#FB7185";
const BLEU = "#60A5FA";
const PAS = 8;
const note = (n: number | null | undefined) => (n == null ? "—" : `${n}/5`);
const date = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("fr-FR", o);

/**
 * Avis & notations post-séjour — portage de web/app/superadmin/avis.
 * Les notes manquantes s'affichent « — » (le web affichait 5/5 par défaut).
 */
export default function SuperadminAvis() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const [hotelId, setHotelId] = useState("all");
  const [statut, setStatut] = useState<"all" | "pending" | "replied">("all");
  const [noteFiltre, setNoteFiltre] = useState<"all" | "5" | "4" | "3" | "2" | "1">("all");
  const [recherche, setRecherche] = useState("");
  const [limite, setLimite] = useState(PAS);
  const [choixHotel, setChoixHotel] = useState(false);
  const [reponse, setReponse] = useState<{ avis: AvisSA; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const q = useAvisSA({ hotelId, statut, note: noteFiltre });

  const stats = q.data?.stats;
  const hotels = useMemo(() => q.data?.hotels ?? [], [q.data]);
  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return (q.data?.avis ?? []).filter((a) => {
      if (hotelId !== "all" && a.hotel_id !== hotelId) return false;
      if (statut === "replied" && !a.reponse_hotel) return false;
      if (statut === "pending" && a.reponse_hotel) return false;
      if (noteFiltre !== "all" && a.rating_global !== Number(noteFiltre)) return false;
      if (!r) return true;
      return [a.client_nom, a.profiles?.username, a.hotels?.nom, a.hotels?.ville, a.commentaire].some((v) => (v ?? "").toLowerCase().includes(r));
    });
  }, [q.data, recherche, hotelId, statut, noteFiltre]);
  const visibles = useMemo(() => filtres.slice(0, limite), [filtres, limite]);
  const total = stats?.totalReviews ?? 0;
  const cinq = stats?.distribution?.["5"] ?? 0;
  const hotelChoisi = hotels.find((h) => h.id === hotelId);
  const rafraichir = () => qc.invalidateQueries({ queryKey: ["superadmin", "avis"] });

  const enregistrer = async () => {
    if (!reponse?.texte.trim()) return;
    setEnvoi(true);
    try {
      await repondreAvisSA(reponse.avis.id, reponse.texte.trim());
      await rafraichir();
      setReponse(null);
      alerte("Réponse officielle enregistrée avec succès.");
    } catch (e) {
      alerte("Erreur lors de la sauvegarde.", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = (a: AvisSA) =>
    alerte("Supprimer l'avis", T("Êtes-vous certain de vouloir supprimer définitivement cet avis ?"), [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await supprimerAvisSA(a.id);
            await rafraichir();
            alerte("Avis supprimé avec succès.");
          } catch (e) {
            alerte("Erreur lors de la suppression.", e instanceof Error ? e.message : undefined);
          }
        },
      },
    ]);

  return (
    <EcranSuperadmin titre="Avis" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={visibles}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <Text style={styles.surtitre}>★ {T("Surveillance Globale des Établissements")}</Text>
            <Text style={styles.h1}>{T("Avis & Notations")} <Text style={{ color: AMBRE }}>{T("Post-Séjour")}</Text></Text>
            <Text style={styles.petit}><Tr>{"Supervisez les retours clients certifiés, la réputation de chaque hôtel et la réactivité des équipes."}</Tr></Text>
            <View style={styles.grille}>
              <Kpi libelle="Note Moyenne Plateforme" valeur={total ? `${(stats?.averageRating ?? 0).toFixed(1)} / 5.0` : "—"} couleur={colors.white} sous={`★ ${total} ${T("avis vérifiés cumulés")}`} />
              <Kpi libelle="Taux de Réponse Hôteliers" valeur={total ? `${stats?.responseRate ?? 0}%` : "—"} couleur={VERT} sous={`${stats?.repliedCount ?? 0} ${T("avis avec réponse officielle")}`} />
              <Kpi libelle="En Attente de Réponse" valeur={String(stats?.pendingCount ?? 0)} couleur={ROSE} sous={T("Hôtels à relancer pour réponse")} />
              <Kpi libelle="Excellence 5 Étoiles" valeur={total ? `${Math.round((cinq / total) * 100)}%` : "—"} couleur={BLEU} sous={`${cinq} ${T("avis à 5 étoiles")}`} />
            </View>
            <View style={styles.recherche}>
              <Icon name="search" size={18} color={colors.white60} />
              <TextInput
                value={recherche}
                onChangeText={(t) => { setRecherche(t); setLimite(PAS); }}
                placeholder={T("Rechercher client, hôtel, mot-clé...")}
                placeholderTextColor={colors.white50}
                style={styles.saisie}
              />
            </View>
            <Pressable onPress={() => setChoixHotel(true)} style={styles.selecteur}>
              <Icon name="apartment" size={16} color={AMBRE} />
              <Text style={[styles.nom, { flex: 1 }]} numberOfLines={1}>
                {hotelChoisi ? `${hotelChoisi.nom} (${hotelChoisi.ville || hotelChoisi.pays || ""})` : `${T("Tous les Hôtels")} (${hotels.length})`}
              </Text>
              <Icon name="expand-more" size={18} color={colors.white60} />
            </Pressable>
            <Puces
              valeur={statut}
              onChange={(v) => { setStatut(v); setLimite(PAS); }}
              options={[
                { cle: "all" as const, libelle: "Tous les Statuts" },
                { cle: "pending" as const, libelle: "⏳ En attente de réponse" },
                { cle: "replied" as const, libelle: "✓ Répondu par l'hôtel" },
              ]}
            />
            <Puces
              valeur={noteFiltre}
              onChange={(v) => { setNoteFiltre(v); setLimite(PAS); }}
              options={[
                { cle: "all" as const, libelle: "Toutes les Notes" },
                ...(["5", "4", "3", "2", "1"] as const).map((n) => ({ cle: n, libelle: `★ ${n}` })),
              ]}
            />
            <Text style={styles.petit}>{filtres.length} {T("avis affiché(s)")}</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 30 }}>
            <Icon name="rate-review" size={44} color={AMBRE} />
            <Text style={styles.nom}><Tr>{"Aucun avis correspondant aux critères"}</Tr></Text>
            <Text style={styles.petit}><Tr>{"Essayez de réinitialiser vos filtres ou de changer d'établissement."}</Tr></Text>
          </View>
        }
        ListFooterComponent={
          filtres.length > PAS ? (
            <Pressable onPress={() => setLimite((l) => (l >= filtres.length ? PAS : l + PAS))} style={styles.plus}>
              <Text style={{ color: AMBRE, fontFamily: fonts.interBold, fontSize: 12 }}>
                {limite >= filtres.length ? T("Afficher moins") : `${T("Voir plus d'avis")} (+${Math.min(PAS, filtres.length - limite)})`}
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item: a }) => {
          const nom = (a.client_nom || a.profiles?.username || T("Voyageur Anonyme")).replace(/^@/, "");
          const resa = a.reservations;
          const chambre = resa?.chambres;
          return (
            <View style={styles.carte}>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={styles.avatar}>
                  {a.profiles?.avatar_url ? (
                    <Image source={{ uri: a.profiles.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : (
                    <Text style={styles.initiale}>{nom.charAt(0).toUpperCase() || "C"}</Text>
                  )}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.rang}>
                    <Text style={styles.nom}>{nom}</Text>
                    <Text style={styles.verifie}>✓ {T("Séjour Vérifié")}</Text>
                  </View>
                  <Text style={styles.petit}>
                    {T("Publié le")} {date(a.created_at, { day: "numeric", month: "long", year: "numeric" })}
                    {resa ? ` • ${T("Séjour du")} ${date(resa.date_arrivee, { day: "numeric", month: "short" })} ${T("au")} ${date(resa.date_depart, { day: "numeric", month: "short" })}` : ""}
                    {chambre ? ` • ${chambre.type} (N°${chambre.numero})` : ""}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => a.hotels?.id && router.push(`/hotels/${a.hotels.id}` as never)} style={styles.hotel}>
                <Icon name="apartment" size={16} color={AMBRE} />
                <Text style={[styles.nom, { flex: 1, fontSize: 12 }]} numberOfLines={1}>{a.hotels?.nom || T("Hôtel Inconnu")}</Text>
                {a.hotels?.ville ? <Text style={styles.petit}>{a.hotels.ville}</Text> : null}
                <Icon name="open-in-new" size={13} color={colors.white60} />
              </Pressable>
              <View style={styles.rang}>
                <Text style={styles.etoiles}>
                  {[1, 2, 3, 4, 5].map((s) => (s <= (a.rating_global ?? 0) ? "★" : "☆")).join("")}{" "}
                  <Text style={{ color: colors.white }}>{a.rating_global == null ? "—" : `${Number(a.rating_global).toFixed(1)} / 5`}</Text>
                </Text>
              </View>
              <View style={styles.rang}>
                <Critere libelle="Propreté" valeur={note(a.rating_proprete)} />
                <Critere libelle="Confort" valeur={note(a.rating_confort)} />
                <Critere libelle="Accueil" valeur={note(a.rating_service)} />
                <Critere libelle="Q/Prix" valeur={note(a.rating_qualite_prix)} />
              </View>
              {a.points_forts?.length ? (
                <View style={styles.rang}>
                  {a.points_forts.map((t) => <Text key={t} style={styles.tag}>✨ {t}</Text>)}
                </View>
              ) : null}
              {a.commentaire ? <Text style={styles.commentaire}>{a.commentaire}</Text> : null}
              {a.reponse_hotel ? (
                <View style={styles.reponse}>
                  <View style={[styles.rang, { justifyContent: "space-between" }]}>
                    <Text style={{ color: VERT, fontFamily: fonts.interBold, fontSize: 12 }}>🏨 {T("Réponse officielle de l'hôtel")}</Text>
                    {a.reponse_date ? <Text style={styles.petit}>{date(a.reponse_date, { day: "numeric", month: "short", year: "numeric" })}</Text> : null}
                  </View>
                  <Text style={[styles.petit, { color: colors.white70, lineHeight: 16 }]}>{a.reponse_hotel}</Text>
                </View>
              ) : (
                <View style={styles.attente}>
                  <Text style={{ color: ROSE, fontSize: 12, fontFamily: fonts.inter }}>
                    ⏳ <Text style={{ fontFamily: fonts.interBold }}>{T("En attente de réponse")}</Text> — {T("L'établissement n'a pas encore répondu à ce voyageur.")}
                  </Text>
                </View>
              )}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Button
                  label={a.reponse_hotel ? T("Modifier la réponse") : T("Répondre pour l'hôtel")}
                  icon="reply"
                  variant="secondary"
                  onPress={() => setReponse({ avis: a, texte: a.reponse_hotel || "" })}
                  style={{ flex: 1 }}
                />
                <Pressable onPress={() => supprimer(a)} style={styles.supprimer} accessibilityLabel={T("Supprimer l'avis")}>
                  <Icon name="delete" size={18} color={ROSE} />
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      <Sheet visible={choixHotel} onClose={() => setChoixHotel(false)} title={T("Établissement")} icon="apartment">
        <View style={{ gap: 8 }}>
          <Choice label={`${T("Tous les Hôtels")} (${hotels.length})`} selected={hotelId === "all"} onPress={() => { setHotelId("all"); setChoixHotel(false); setLimite(PAS); }} />
          {hotels.map((h) => (
            <Choice key={h.id} label={h.nom} detail={h.ville || h.pays || undefined} selected={hotelId === h.id} onPress={() => { setHotelId(h.id); setChoixHotel(false); setLimite(PAS); }} />
          ))}
        </View>
      </Sheet>

      <Sheet visible={Boolean(reponse)} onClose={() => setReponse(null)} title={`${T("Réponse Officielle")} · ${reponse?.avis.hotels?.nom ?? ""}`} icon="reply">
        {reponse ? (
          <View style={{ gap: 12 }}>
            <View style={styles.extrait}>
              <Text style={styles.petit}>{T("Avis de")} <Text style={{ fontFamily: fonts.interBold, color: colors.white }}>{reponse.avis.client_nom}</Text> :</Text>
              <Text style={[styles.petit, { fontStyle: "italic", color: colors.white70 }]}>« {reponse.avis.commentaire} »</Text>
            </View>
            <Text style={styles.nom}><Tr>{"Texte de la réponse officielle :"}</Tr></Text>
            <TextInput
              value={reponse.texte}
              onChangeText={(t) => setReponse((r) => (r ? { ...r, texte: t } : r))}
              multiline
              placeholder={T("Rédigez la réponse officielle au nom de la direction de l'établissement...")}
              placeholderTextColor={colors.white50}
              style={[styles.saisieBloc]}
            />
            <Button label={T("Enregistrer la réponse")} icon="send" loading={envoi} disabled={!reponse.texte.trim()} onPress={enregistrer} />
          </View>
        ) : null}
      </Sheet>
    </EcranSuperadmin>
  );
}

function Kpi({ libelle, valeur, couleur, sous }: { libelle: string; valeur: string; couleur: string; sous: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.petit}>{sous}</Text>
    </View>
  );
}

function Critere({ libelle, valeur }: { libelle: string; valeur: string }) {
  const { T } = useT();
  return (
    <Text style={styles.critere}>
      {T(libelle)} : <Text style={{ color: colors.white, fontFamily: fonts.interBold }}>{valeur}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  surtitre: { alignSelf: "flex-start", color: AMBRE, fontFamily: fonts.syneBold, fontSize: 10, letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(251,191,36,0.3)" },
  h1: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 24 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpi: { flexGrow: 1, flexBasis: "45%", gap: 4, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.white10, backgroundColor: "#12141F" },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5 },
  kpiValeur: { fontFamily: fonts.syneExtraBold, fontSize: 24 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08 },
  saisie: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  selecteur: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.white10 },
  carte: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.white10, backgroundColor: "#12141F" },
  avatar: { width: 44, height: 44, borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: "rgba(251,191,36,0.3)", backgroundColor: "rgba(251,191,36,0.15)", alignItems: "center", justifyContent: "center" },
  initiale: { color: AMBRE, fontFamily: fonts.syneBold, fontSize: 16 },
  rang: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  verifie: { color: VERT, fontFamily: fonts.interBold, fontSize: 10, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: "rgba(52,211,153,0.3)", backgroundColor: "rgba(52,211,153,0.1)", overflow: "hidden" },
  hotel: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08 },
  etoiles: { color: AMBRE, fontFamily: fonts.syneBold, fontSize: 14, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: "rgba(251,191,36,0.1)", overflow: "hidden" },
  critere: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08, overflow: "hidden" },
  tag: { color: "#FCD34D", fontFamily: fonts.interMedium, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: "rgba(251,191,36,0.2)", backgroundColor: "rgba(251,191,36,0.1)", overflow: "hidden" },
  commentaire: { color: colors.white, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white08, backgroundColor: "rgba(255,255,255,0.03)" },
  reponse: { gap: 6, padding: 12, borderLeftWidth: 4, borderLeftColor: VERT, borderRadius: 10, backgroundColor: "rgba(52,211,153,0.06)" },
  attente: { padding: 10, borderRadius: 10, borderWidth: 1, borderColor: "rgba(251,113,133,0.2)", backgroundColor: "rgba(251,113,133,0.1)" },
  supprimer: { width: 48, borderRadius: 12, borderWidth: 1, borderColor: "rgba(251,113,133,0.3)", backgroundColor: "rgba(251,113,133,0.1)", alignItems: "center", justifyContent: "center" },
  plus: { alignItems: "center", paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: "rgba(251,191,36,0.3)" },
  extrait: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.white08 },
  saisieBloc: { minHeight: 110, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(0,0,0,0.4)", color: colors.white, fontFamily: fonts.inter, fontSize: 13, textAlignVertical: "top" },
});
