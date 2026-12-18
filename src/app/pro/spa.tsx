import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { FicheCarte } from "@/components/pro/FicheCarte";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { CONFIG_CARTE, iconeCarte, useActionsCarte, useSpa, type ElementCarte } from "@/hooks/pro-carte";
import { alerte } from "@/lib/alerte";
import { fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

/**
 * Spa (web/app/admin/spa) : soins par catégorie, disponibilité, création,
 * modification (photo, durée, icône) et suppression.
 */
export default function SpaScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const spa = useSpa(hotelId);
  const { disponibilite } = useActionsCarte("spa", hotelId);
  const [categorie, setCategorie] = useState("Tout");
  const [fiche, setFiche] = useState<{ element?: ElementCarte } | null>(null);

  const soins = useMemo(() => spa.data ?? [], [spa.data]);
  const presentes = ["Tout", ...CONFIG_CARTE.spa.categories.filter((c) => soins.some((s) => s.categorie === c))];
  const liste = categorie === "Tout" ? soins : soins.filter((s) => s.categorie === categorie);
  const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

  return (
    <EcranHotel
      titre="Spa"
      chargement={chargement || (Boolean(hotelId) && spa.isLoading)}
      hotelId={hotelId}
      erreur={spa.isError}
      onReessayer={() => { spa.refetch(); }}
      droite={
        <Pressable onPress={() => setFiche({})} hitSlop={10} accessibilityLabel={Tauto("Ajouter un soin")} style={styles.rond}>
          <Icon name="add" size={22} />
        </Pressable>
      }
    >
      <FlatList
        data={liste}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={spa.isRefetching}
        onRefresh={() => { spa.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <Text style={stylesPro.petit}>
              {soins.length} {Tauto("soins")} · {soins.filter((s) => s.disponible).length} {Tauto("disponibles")}
            </Text>
            {presentes.length > 2 ? (
              <Puces valeur={categorie} onChange={setCategorie} options={presentes.map((c) => ({ cle: c, libelle: c }))} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={{ gap: 12 }}>
            <Text style={stylesPro.vide}><Tr>{"Aucun soin pour le moment."}</Tr></Text>
            <Button label="Ajouter un soin" icon="add" onPress={() => setFiche({})} />
          </View>
        }
        renderItem={({ item: s }) => (
          <Pressable onPress={() => setFiche({ element: s })} style={({ pressed }) => [stylesPro.carte, styles.rangee, pressed && { opacity: 0.7 }]}>
            {s.photo_url ? (
              <Image source={{ uri: s.photo_url }} style={styles.vignette} contentFit="cover" />
            ) : (
              <View style={[styles.vignette, styles.vignetteVide]}>
                <Icon name={iconeCarte(s.icon, "spa")} size={24} color={colors.white70} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[stylesPro.titre, !s.disponible && { color: colors.white50 }]} numberOfLines={1}>{s.nom}</Text>
              <Text style={stylesPro.petit}>
                {Tauto(s.categorie)}{s.duree_min ? ` · ${s.duree_min} min` : ""}
              </Text>
              <Text style={stylesPro.titre}>{fcfa(s.prix)}</Text>
            </View>
            <Switch
              value={s.disponible}
              disabled={disponibilite.isPending && disponibilite.variables?.id === s.id}
              onValueChange={() => disponibilite.mutate(s, { onError: erreur })}
              trackColor={{ true: colors.success, false: colors.white20 }}
              accessibilityLabel={Tauto(s.disponible ? "Disponible" : "Indisponible")}
            />
          </Pressable>
        )}
      />
      {fiche ? <FicheCarte type="spa" element={fiche.element} hotelId={hotelId} onClose={() => setFiche(null)} /> : null}
    </EcranHotel>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 56, height: 56, borderRadius: 12 },
  vignetteVide: { backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
});
