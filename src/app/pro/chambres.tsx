import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, ORDRE_CHAMBRE as ORDRE, Pastille, Puces, STATUTS_CHAMBRE, stylesPro } from "@/components/pro/Commun";
import { STATUTS_RESA } from "@/components/pro/ReservationCarte";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useChambres, useHistoriqueChambre, useHotelPro, useStatutChambre, type Chambre, type StatutChambre } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { apresFermeture } from "@/lib/apresFermeture";
import { dateCourte, fcfa } from "@/lib/format";
import { colors, fonts } from "@/theme";

/**
 * Chambres de l'établissement (web/app/admin/chambres) : état en temps réel,
 * changement rapide de statut et historique des séjours. Ajout et
 * modification des fiches (photos, tarifs, équipements) en natif :
 * /pro/chambre-edition (aucune page web ouverte).
 */
export default function ChambresScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const chambres = useChambres(hotelId);
  const changer = useStatutChambre(hotelId);
  const [filtre, setFiltre] = useState<StatutChambre | "tous">("tous");
  const [choisie, setChoisie] = useState<Chambre | null>(null);

  const liste = useMemo(
    () => (chambres.data ?? []).filter((c) => filtre === "tous" || c.statut === filtre),
    [chambres.data, filtre],
  );
  const total = chambres.data?.length ?? 0;
  const nb = (s: StatutChambre) => (chambres.data ?? []).filter((c) => c.statut === s).length;

  return (
    <EcranHotel
      titre="Chambres"
      chargement={chargement || (Boolean(hotelId) && chambres.isLoading)}
      hotelId={hotelId}
      erreur={chambres.isError}
      onReessayer={() => { chambres.refetch(); }}
      droite={
        <Pressable onPress={() => router.push("/pro/chambre-edition")} hitSlop={10} accessibilityLabel={T("Ajouter une chambre")} style={styles.rond}>
          <Icon name="add" size={22} />
        </Pressable>
      }
    >
      <FlatList
        data={liste}
        keyExtractor={(c) => c.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={chambres.isRefetching}
        onRefresh={() => { chambres.refetch(); }}
        ListHeaderComponent={
          <Puces
            valeur={filtre}
            onChange={setFiltre}
            options={[{ cle: "tous" as const, libelle: "Toutes", nombre: total }, ...ORDRE.map((s) => ({ cle: s, libelle: STATUTS_CHAMBRE[s].libelle, nombre: nb(s) }))]}
          />
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 12, paddingTop: 24 }}>
            <Text style={stylesPro.vide}><Tr>{"Aucune chambre."}</Tr></Text>
            <Button label="Ajouter une chambre" icon="add" onPress={() => router.push("/pro/chambre-edition")} />
          </View>
        }
        renderItem={({ item: c }) => {
          const s = STATUTS_CHAMBRE[c.statut] ?? STATUTS_CHAMBRE.libre;
          return (
            <Pressable onPress={() => setChoisie(c)} style={({ pressed }) => [styles.tuile, { borderLeftColor: s.couleur }, pressed && { opacity: 0.7 }]}>
              <Text style={styles.numero}>{c.numero}</Text>
              <Text style={stylesPro.detail} numberOfLines={1}>{c.type.replace(/_/g, " ")}</Text>
              <Pastille libelle={s.libelle} couleur={s.couleur} />
            </Pressable>
          );
        }}
      />

      {choisie ? (
        <FicheChambre
          chambre={choisie}
          enCours={changer.isPending}
          onClose={() => setChoisie(null)}
          onModifier={() => { const id = choisie.id; setChoisie(null); apresFermeture(() => router.push({ pathname: "/pro/chambre-edition", params: { id } })); }}
          onStatut={(statut) =>
            changer.mutate(
              { id: choisie.id, statut },
              {
                onSuccess: () => setChoisie(null),
                onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined),
              },
            )
          }
        />
      ) : null}
    </EcranHotel>
  );
}

function FicheChambre({
  chambre,
  enCours,
  onClose,
  onModifier,
  onStatut,
}: {
  chambre: Chambre;
  enCours: boolean;
  onClose: () => void;
  onModifier: () => void;
  onStatut: (s: StatutChambre) => void;
}) {
  const historique = useHistoriqueChambre(chambre.id);
  return (
    <Sheet
      visible
      onClose={onClose}
      title={`Chambre ${chambre.numero}`}
      subtitle={`${chambre.type.replace(/_/g, " ")}${chambre.tarif_nuit ? ` · ${fcfa(chambre.tarif_nuit)} / nuit` : ""}`}
      icon="bed"
    >
      <Button label="Modifier la fiche" icon="edit" variant="secondary" onPress={onModifier} />
      <Text style={stylesPro.section}><Tr>{"Changer le statut"}</Tr></Text>
      <View style={styles.statuts}>
        {ORDRE.map((s) => (
          <Button
            key={s}
            label={STATUTS_CHAMBRE[s].libelle}
            variant={chambre.statut === s ? "primary" : "secondary"}
            disabled={enCours || chambre.statut === s}
            onPress={() => onStatut(s)}
            style={{ flexGrow: 1, minWidth: "45%" }}
          />
        ))}
      </View>

      <Text style={[stylesPro.section, { marginTop: 12 }]}><Tr>{"Historique"}</Tr></Text>
      {historique.isLoading ? (
        <Text style={stylesPro.detail}><Tr>{"Chargement…"}</Tr></Text>
      ) : (historique.data ?? []).length === 0 ? (
        <Text style={stylesPro.detail}><Tr>{"Aucun séjour dans cette chambre."}</Tr></Text>
      ) : (
        historique.data!.map((h) => {
          const st = STATUTS_RESA[h.statut] ?? { libelle: h.statut, couleur: colors.white50 };
          return (
            <View key={h.id} style={[stylesPro.ligne, styles.histo]}>
              <View style={{ flex: 1 }}>
                <Text style={stylesPro.titre}>{h.client}</Text>
                <Text style={stylesPro.petit}>{dateCourte(h.date_arrivee)} → {dateCourte(h.date_depart)} · {fcfa(h.montant_total)}</Text>
              </View>
              <Pastille libelle={st.libelle} couleur={st.couleur} />
            </View>
          );
        })
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  tuile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: colors.white10,
    borderLeftWidth: 4,
    alignItems: "flex-start",
  },
  numero: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 22 },
  statuts: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  histo: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
});
