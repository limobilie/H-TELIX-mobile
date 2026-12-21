import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { COULEURS_SA, EcranSuperadmin, STATUTS_HOTEL } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { majHotelSA, nomPlan, useAnalytiquesSA, type HotelSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type FiltrePlan = "tous" | "prestige" | "privilege";
type FiltreStatut = "tous" | "actif" | "suspendu" | "en_attente_validation" | "rejete" | "essai";

/**
 * Gestion des hôtels — portage de web/app/superadmin/hotels : indicateurs,
 * recherche, filtres pays / plan / statut, sélection multiple et
 * activation / suspension (PATCH /api/superadmin/hotels/:id).
 */
export default function SuperadminHotels() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useAnalytiquesSA();
  const hotels = useMemo(() => q.data?.hotels ?? [], [q.data]);

  const [recherche, setRecherche] = useState("");
  const [pays, setPays] = useState("tous");
  const [plan, setPlan] = useState<FiltrePlan>("tous");
  const [statut, setStatut] = useState<FiltreStatut>("tous");
  const [selection, setSelection] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [erreurGroupe, setErreurGroupe] = useState<string | null>(null);

  const listePays = useMemo(() => Array.from(new Set(hotels.map((h) => h.pays).filter(Boolean))).sort(), [hotels]);
  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    return hotels.filter((h) => {
      const okR = !r || h.nom.toLowerCase().includes(r) || (h.ville ?? "").toLowerCase().includes(r) || (h.pays ?? "").toLowerCase().includes(r);
      return okR && (pays === "tous" || h.pays === pays) && (plan === "tous" || h.plan === plan) && (statut === "tous" || h.statut === statut);
    });
  }, [hotels, recherche, pays, plan, statut]);

  const actifs = hotels.filter((h) => h.statut === "actif").length;
  const suspendus = hotels.filter((h) => h.statut === "suspendu").length;
  const enAttente = hotels.filter((h) => h.statut === "en_attente_validation").length;
  const prestige = hotels.filter((h) => h.plan === "prestige").length;
  const filtreActif = Boolean(recherche) || pays !== "tous" || plan !== "tous" || statut !== "tous";

  // Même règle que le web : seuls les hôtels actif/suspendu basculent ; un
  // dossier en attente passe par la validation (fiche de l'hôtel).
  const changerStatut = async (ids: string[], nouveau: "actif" | "suspendu") => {
    setOccupe(true);
    setErreurGroupe(null);
    const resultats = await Promise.all(
      ids.map(async (id) => {
        try {
          await majHotelSA(id, { statut: nouveau });
          return { id, ok: true };
        } catch {
          return { id, ok: false };
        }
      }),
    );
    const reussis = resultats.filter((r) => r.ok).map((r) => r.id);
    const echecs = resultats.filter((r) => !r.ok);
    if (reussis.length) {
      qc.setQueriesData({ queryKey: ["superadmin", "analytiques"] }, (old: typeof q.data) =>
        old ? { ...old, hotels: old.hotels.map((h) => (reussis.includes(h.id) ? { ...h, statut: nouveau } : h)) } : old,
      );
      qc.invalidateQueries({ queryKey: ["superadmin", "analytiques"] });
    }
    if (echecs.length) {
      const noms = echecs.map((e) => hotels.find((h) => h.id === e.id)?.nom ?? e.id).join(", ");
      setErreurGroupe(T("{count} hôtel(s) n'ont pas pu être mis à jour : {noms}", { count: echecs.length, noms }));
    }
    setSelection((s) => s.filter((id) => !reussis.includes(id)));
    setOccupe(false);
  };

  const confirmer = (ids: string[], nouveau: "actif" | "suspendu") => {
    alerte(
      nouveau === "suspendu" ? T("Suspendre") : T("Réactiver"),
      ids.length > 1 ? T("{count} sélectionné(s)", { count: ids.length }) : hotels.find((h) => h.id === ids[0])?.nom ?? "",
      [
        { text: T("Annuler"), style: "cancel" },
        { text: nouveau === "suspendu" ? T("Suspendre") : T("Activer"), style: nouveau === "suspendu" ? "destructive" : "default", onPress: () => changerStatut(ids, nouveau) },
      ],
    );
  };

  const basculer = (id: string) => setSelection((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const entete = (
    <View style={{ gap: 14 }}>
      <View>
        <Text style={styles.h1}><Tr>{"Gestion des Hôtels"}</Tr></Text>
        <Text style={styles.sous}>{T("{count} établissements enregistrés · {active} actifs", { count: hotels.length, active: actifs })}</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        <Stat icone="apartment" libelle="Total enregistrés" valeur={hotels.length} sous="établissements" fond="#12141D" />
        <Stat icone="check-circle" libelle="Actifs" valeur={actifs} sous="en activité" fond="#0b6b4f" />
        <Stat icone="warning" libelle="En attente de validation" valeur={enAttente} sous="à examiner sous 24h" fond="#9a4f0b" />
        <Stat icone="block" libelle="Suspendus" valeur={suspendus} sous="accès bloqué" fond="#8a0006" />
        <Stat icone="sell" libelle="Plan OTELIX PRESTIGE" valeur={prestige} sous="établissements premium" fond="#23468f" />
      </ScrollView>

      <View style={styles.recherche}>
        <Icon name="search" size={18} color={colors.white50} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          placeholder={T("Rechercher un hôtel, ville…")}
          placeholderTextColor={colors.white50}
          style={styles.rechercheChamp}
        />
      </View>
      <Puces<FiltreStatut>
        valeur={statut}
        onChange={setStatut}
        options={[
          { cle: "tous", libelle: "Tous" },
          { cle: "actif", libelle: "Actif" },
          { cle: "suspendu", libelle: "Suspendu" },
          { cle: "en_attente_validation", libelle: "En attente de validation", nombre: enAttente || undefined },
          { cle: "rejete", libelle: "Rejeté" },
          { cle: "essai", libelle: "Essai" },
        ]}
      />
      <Puces<FiltrePlan>
        valeur={plan}
        onChange={setPlan}
        options={[
          { cle: "tous", libelle: "Tous les plans" },
          { cle: "prestige", libelle: "OTELIX PRESTIGE" },
          { cle: "privilege", libelle: "OTELIX PRIVILÈGE" },
        ]}
      />
      {listePays.length > 1 ? (
        <Puces<string> valeur={pays} onChange={setPays} options={[{ cle: "tous", libelle: "Tous les pays" }, ...listePays.map((p) => ({ cle: p, libelle: p }))]} />
      ) : null}
      {filtreActif ? (
        <Pressable
          onPress={() => { setRecherche(""); setPays("tous"); setPlan("tous"); setStatut("tous"); }}
          style={styles.reinit}
          accessibilityRole="button"
        >
          <Icon name="close" size={16} color={colors.white70} />
          <Text style={styles.reinitTexte}><Tr>{"Réinitialiser"}</Tr></Text>
        </Pressable>
      ) : null}

      {erreurGroupe ? (
        <View style={styles.erreur}>
          <Icon name="warning" size={18} color="#f87171" />
          <Text style={styles.erreurTexte}>{erreurGroupe}</Text>
        </View>
      ) : null}

      <Text style={styles.resultats}>
        {filtres.length > 1 ? T("{count} résultats", { count: filtres.length }) : T("{count} résultat", { count: filtres.length })}
      </Text>
    </View>
  );

  return (
    <EcranSuperadmin titre="Hôtels" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={filtres}
        keyExtractor={(h) => h.id}
        ListHeaderComponent={entete}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + (selection.length ? 120 : 32) }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        ListEmptyComponent={<Text style={styles.vide}><Tr>{"Aucun hôtel ne correspond aux critères sélectionnés."}</Tr></Text>}
        renderItem={({ item }) => (
          <CarteHotel
            h={item}
            choisi={selection.includes(item.id)}
            occupe={occupe}
            onSelection={() => basculer(item.id)}
            onOuvrir={() => router.push(`/pro/superadmin/hotel/${item.id}` as never)}
            onStatut={() => confirmer([item.id], item.statut === "actif" ? "suspendu" : "actif")}
          />
        )}
      />
      {selection.length > 0 ? (
        <View style={[styles.barreGroupe, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.groupeTexte}>{T("{count} sélectionné(s)", { count: selection.length })}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <BoutonGroupe libelle="Activer" couleur={COULEURS_SA.emeraude} desactive={occupe} onPress={() => confirmer(selection, "actif")} />
            <BoutonGroupe libelle="Suspendre" couleur={colors.error} desactive={occupe} onPress={() => confirmer(selection, "suspendu")} />
            <BoutonGroupe libelle="Annuler" desactive={occupe} onPress={() => setSelection([])} />
          </View>
        </View>
      ) : null}
    </EcranSuperadmin>
  );
}

function CarteHotel({
  h,
  choisi,
  occupe,
  onSelection,
  onOuvrir,
  onStatut,
}: {
  h: HotelSA;
  choisi: boolean;
  occupe: boolean;
  onSelection: () => void;
  onOuvrir: () => void;
  onStatut: () => void;
}) {
  const { T } = useT();
  const s = STATUTS_HOTEL[h.statut] ?? { libelle: h.statut, couleur: colors.white50 };
  return (
    <Pressable onPress={onOuvrir} onLongPress={onSelection} style={({ pressed }) => [styles.carte, choisi && styles.carteChoisie, pressed && { opacity: 0.85 }]}>
      <Pressable onPress={onSelection} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: choisi }} style={[styles.case, choisi && styles.caseCochee]}>
        {choisi ? <Icon name="check" size={14} color={colors.white} /> : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={styles.nom} numberOfLines={1}>{h.nom}</Text>
        {h.email ? <Text style={styles.detail} numberOfLines={1}>{h.email}</Text> : null}
        <Text style={styles.detail} numberOfLines={1}>{[h.ville, h.pays].filter(Boolean).join(", ")} · {h.nb_chambres} {T("chambres")}</Text>
        <View style={styles.pastilles}>
          <Pastille libelle={nomPlan(h.plan === "prestige" ? "prestige" : "privilege")} couleur={h.plan === "prestige" ? colors.otelixRed : colors.white70} />
          <Pastille libelle={T(s.libelle)} couleur={s.couleur} />
        </View>
      </View>
      {h.statut === "actif" || h.statut === "suspendu" ? (
        <Pressable
          onPress={onStatut}
          disabled={occupe}
          hitSlop={8}
          accessibilityLabel={h.statut === "actif" ? T("Suspendre") : T("Réactiver")}
          style={[styles.action, occupe && { opacity: 0.5 }]}
        >
          <Icon name={h.statut === "actif" ? "block" : "check-circle"} size={20} color={h.statut === "actif" ? "#f87171" : COULEURS_SA.emeraude} />
        </Pressable>
      ) : h.statut === "en_attente_validation" ? (
        <View style={styles.examiner}><Text style={styles.examinerTexte}><Tr>{"À examiner"}</Tr></Text></View>
      ) : (
        <Icon name="chevron-right" size={22} color={colors.white50} />
      )}
    </Pressable>
  );
}

function Pastille({ libelle, couleur }: { libelle: string; couleur: string }) {
  return (
    <View style={[styles.pastille, { backgroundColor: `${couleur}1F` }]}>
      <Text style={[styles.pastilleTexte, { color: couleur }]} numberOfLines={1}>{libelle}</Text>
    </View>
  );
}

function Stat({ icone, libelle, valeur, sous, fond }: { icone: IconName; libelle: string; valeur: number; sous: string; fond: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: fond }]}>
      <View style={styles.statHaut}>
        <View style={styles.statRond}><Icon name={icone} size={18} color={colors.white} /></View>
        <Text style={styles.statLibelle} numberOfLines={2}><Tr>{libelle}</Tr></Text>
      </View>
      <Text style={styles.statValeur}>{valeur}</Text>
      <Text style={styles.statSous}><Tr>{sous}</Tr></Text>
    </View>
  );
}

function BoutonGroupe({ libelle, couleur, desactive, onPress }: { libelle: string; couleur?: string; desactive?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      style={[styles.boutonGroupe, couleur ? { backgroundColor: couleur } : { borderWidth: 1, borderColor: colors.white20 }, desactive && { opacity: 0.6 }]}
    >
      <Text style={styles.boutonGroupeTexte}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  stat: { width: 170, borderRadius: 18, padding: 14, gap: 8 },
  statHaut: { flexDirection: "row", alignItems: "center", gap: 8 },
  statRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statLibelle: { flex: 1, color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  statSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  rechercheChamp: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingVertical: 11 },
  reinit: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  reinitTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  erreur: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.1)", borderWidth: 1, borderColor: "rgba(186,26,26,0.3)" },
  erreurTexte: { flex: 1, color: "#f87171", fontFamily: fonts.interSemiBold, fontSize: 12 },
  resultats: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 32 },
  carte: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  carteChoisie: { borderColor: colors.otelixRed },
  case: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.white20, alignItems: "center", justifyContent: "center" },
  caseCochee: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  pastilles: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  action: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  examiner: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: "rgba(194,101,15,0.15)" },
  examinerTexte: { color: "#E08A3C", fontFamily: fonts.interSemiBold, fontSize: 11 },
  barreGroupe: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    gap: 10,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.white15,
  },
  groupeTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  boutonGroupe: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 10 },
  boutonGroupeTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
});
