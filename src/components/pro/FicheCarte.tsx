import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { CONFIG_CARTE, iconeCarte, useActionsCarte, type ElementCarte, type FormulaireCarte, type TypeCarte } from "@/hooks/pro-carte";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

/** Création / modification d'un plat de la carte ou d'un soin du spa. */
export function FicheCarte({ type, element, hotelId, onClose }: { type: TypeCarte; element?: ElementCarte; hotelId: string | null; onClose: () => void }) {
  const { Tauto } = useT();
  const conf = CONFIG_CARTE[type];
  const { enregistrer, supprimer, photo } = useActionsCarte(type, hotelId);
  const [form, setForm] = useState<FormulaireCarte>(() => ({
    nom: element?.nom ?? "",
    description: element?.description ?? "",
    prix: element ? String(element.prix) : "",
    categorie: element?.categorie ?? conf.categorieDefaut,
    icon: element?.icon ?? conf.iconeDefaut,
    disponible: element?.disponible ?? true,
    photo_url: element?.photo_url ?? null,
    duree_min: element?.duree_min != null ? String(element.duree_min) : "60",
  }));
  const set = <K extends keyof FormulaireCarte>(k: K, v: FormulaireCarte[K]) => setForm((f) => ({ ...f, [k]: v }));
  const categories = conf.categories.includes(form.categorie) ? conf.categories : [form.categorie, ...conf.categories];
  const icones = conf.icones.filter((i) => iconeCarte(i, "help-outline") !== "help-outline");
  const spa = type === "spa";

  const confirmerSuppression = () => {
    if (!element) return;
    alerte(spa ? "Supprimer ce soin ?" : "Supprimer ce plat ?", "Cette action est irréversible.", [
      { text: "Annuler", style: "cancel" },
      { text: "Supprimer", style: "destructive", onPress: () => supprimer.mutate(element.id, { onSuccess: onClose, onError: erreur }) },
    ]);
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={element ? (spa ? "Modifier le soin" : "Modifier le plat") : spa ? "Ajouter un soin" : "Ajouter un plat"}
      icon={spa ? "spa" : "restaurant"}
    >
      <Text style={stylesPro.section}>{Tauto(spa ? "Photo du soin" : "Photo du plat")} ({Tauto("optionnel")})</Text>
      <View style={styles.rangee}>
        {form.photo_url ? (
          <Image source={{ uri: form.photo_url }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.photoVide]}>
            <Icon name="add-photo-alternate" size={26} color={colors.white50} />
          </View>
        )}
        <View style={{ flex: 1, gap: 8 }}>
          <Button
            label={form.photo_url ? "Changer la photo" : "Ajouter une photo"}
            icon="photo-library"
            variant="secondary"
            loading={photo.isPending}
            onPress={() => photo.mutate(undefined, { onSuccess: (url) => { if (url) set("photo_url", url); }, onError: erreur })}
          />
          {form.photo_url ? <Button label="Retirer la photo" icon="delete-outline" variant="secondary" onPress={() => set("photo_url", null)} /> : null}
        </View>
      </View>

      <Field label="Nom *" value={form.nom} onChangeText={(v) => set("nom", v)} maxLength={100} />
      <Field label="Description" value={form.description} onChangeText={(v) => set("description", v)} multiline />
      <View style={styles.deux}>
        <View style={{ flex: 1 }}>
          <Field label="Prix (FCFA)" value={form.prix} onChangeText={(v) => set("prix", v)} keyboardType="numeric" />
        </View>
        {spa ? (
          <View style={{ flex: 1 }}>
            <Field label="Durée (min)" value={form.duree_min} onChangeText={(v) => set("duree_min", v.replace(/\D/g, ""))} keyboardType="number-pad" />
          </View>
        ) : null}
      </View>
      <Text style={stylesPro.section}><Tr>{"Catégorie"}</Tr></Text>
      <View style={styles.options}>
        {categories.map((c) => (
          <Pressable key={c} onPress={() => set("categorie", c)} style={[styles.option, form.categorie === c && styles.optionActive]}>
            <Text style={[styles.optionTexte, form.categorie === c && { color: colors.white }]}>{Tauto(c)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={stylesPro.section}><Tr>{"Icône"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {icones.map((i) => (
          <Pressable key={i} onPress={() => set("icon", i)} style={[styles.icone, form.icon === i && styles.optionActive]} accessibilityLabel={i}>
            <Icon name={iconeCarte(i)} size={22} color={form.icon === i ? colors.white : colors.white70} />
          </Pressable>
        ))}
      </ScrollView>
      <View style={stylesPro.ligne}>
        <Text style={stylesPro.titre}><Tr>{"Disponible"}</Tr></Text>
        <Switch value={form.disponible} onValueChange={(v) => set("disponible", v)} trackColor={{ true: colors.success, false: colors.white20 }} />
      </View>

      <Button
        label={element ? "Enregistrer" : "Ajouter"}
        icon="check"
        loading={enregistrer.isPending}
        disabled={!form.nom.trim() || !form.prix.trim() || photo.isPending}
        onPress={() => enregistrer.mutate({ id: element?.id, form }, { onSuccess: onClose, onError: erreur })}
      />
      {element ? <Button label="Supprimer" icon="delete" variant="secondary" loading={supprimer.isPending} onPress={confirmerSuppression} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  photo: { width: 96, height: 96, borderRadius: 14 },
  photoVide: { backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  deux: { flexDirection: "row", gap: 10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  icone: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
});
