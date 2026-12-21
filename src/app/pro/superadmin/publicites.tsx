import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { enregistrerPubliciteSA, supprimerPubliciteSA, usePublicitesSA, type PubliciteSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { choisirEtEnvoyerMedia } from "@/lib/stockage";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Statut = "active" | "planifiee" | "expiree" | "inactive";
type Formulaire = { lien: string; image_url: string; video_url: string; date_debut: string; date_fin: string; actif: boolean; ordre: number };
const VIDE: Formulaire = { lien: "", image_url: "", video_url: "", date_debut: "", date_fin: "", actif: true, ordre: 0 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function statutPub(p: PubliciteSA, aujourdhui: string): Statut {
  if (!p.actif) return "inactive";
  if (p.date_debut && aujourdhui < p.date_debut) return "planifiee";
  if (p.date_fin && aujourdhui > p.date_fin) return "expiree";
  return "active";
}

/** Gestion des publicités — portage de web/app/superadmin/publicites. */
export default function SuperadminPublicites() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = usePublicitesSA();
  const [edition, setEdition] = useState<PubliciteSA | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [form, setForm] = useState<Formulaire>(VIDE);
  const [envoi, setEnvoi] = useState(false);
  const [envoiMedia, setEnvoiMedia] = useState<"image" | "video" | null>(null);
  const [suppression, setSuppression] = useState<string | null>(null);
  const [aujourdhui] = useState(() => new Date().toISOString().split("T")[0]);

  const pubs = useMemo(() => q.data ?? [], [q.data]);
  const compte = (s: Statut) => pubs.filter((p) => statutPub(p, aujourdhui) === s).length;
  const rafraichir = () => qc.invalidateQueries({ queryKey: ["superadmin", "publicites"] });

  const ouvrir = (p: PubliciteSA | null) => {
    setEdition(p);
    setForm(
      p
        ? { lien: p.lien ?? "", image_url: p.image_url ?? "", video_url: p.video_url ?? "", date_debut: p.date_debut ?? "", date_fin: p.date_fin ?? "", actif: p.actif, ordre: p.ordre }
        : VIDE,
    );
    setOuvert(true);
  };
  const peutEnregistrer = Boolean(form.lien.trim() && (form.image_url.trim() || form.video_url.trim()));

  const enregistrer = async () => {
    if (!peutEnregistrer) return;
    for (const d of [form.date_debut, form.date_fin]) {
      if (d && !DATE_RE.test(d)) return alerte("Date invalide", T("Format attendu : AAAA-MM-JJ"));
    }
    setEnvoi(true);
    try {
      await enregistrerPubliciteSA(
        {
          lien: form.lien.trim() || null,
          image_url: form.image_url.trim() || null,
          video_url: form.video_url.trim() || null,
          date_debut: form.date_debut || null,
          date_fin: form.date_fin || null,
          actif: form.actif,
          ordre: Number(form.ordre) || 0,
        },
        edition?.id,
      );
      await rafraichir();
      setOuvert(false);
      alerte(edition ? "Publicité modifiée !" : "Publicité créée !");
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = (p: PubliciteSA) =>
    alerte("Supprimer cette publicité ?", undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          setSuppression(p.id);
          try {
            await supprimerPubliciteSA(p.id);
            await rafraichir();
          } catch (e) {
            alerte("Erreur", e instanceof Error ? e.message : undefined);
          } finally {
            setSuppression(null);
          }
        },
      },
    ]);

  const basculer = async (p: PubliciteSA) => {
    try {
      await enregistrerPubliciteSA({ actif: !p.actif }, p.id);
      await rafraichir();
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    }
  };

  const importer = async (genre: "image" | "video") => {
    setEnvoiMedia(genre);
    try {
      const url = await choisirEtEnvoyerMedia("publicites", genre);
      if (url) setForm((f) => (genre === "image" ? { ...f, image_url: url } : { ...f, video_url: url }));
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoiMedia(null);
    }
  };

  const exporter = async () => {
    try {
      await partagerCsv("OTELIX_Publicites", [
        ["Titre", "Statut", "Lien", "Date début", "Date fin", "Ordre"],
        ...pubs.map((p) => [p.titre, statutPub(p, aujourdhui), p.lien ?? "—", p.date_debut ?? "—", p.date_fin ?? "—", p.ordre]),
      ]);
    } catch {
      alerte("Export impossible");
    }
  };

  const stats: { libelle: string; valeur: number; icone: IconName; fond: string; sous: string }[] = [
    { libelle: "Total", valeur: pubs.length, icone: "campaign", fond: "#1a1d26", sous: "publicités créées" },
    { libelle: "Actives", valeur: compte("active"), icone: "visibility", fond: "#0b7a57", sous: "visibles maintenant" },
    { libelle: "Planifiées", valeur: compte("planifiee"), icone: "schedule", fond: "#2c55ad", sous: "à venir" },
    { libelle: "Expirées", valeur: compte("expiree"), icone: "block", fond: "#a3000a", sous: "période terminée" },
    { libelle: "Inactives", valeur: compte("inactive"), icone: "visibility-off", fond: "#1a1d26", sous: "masquées du site" },
  ];

  return (
    <EcranSuperadmin titre="Publicités" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={pubs}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View>
              <Text style={styles.h1}><Tr>{"Gestion des Publicités"}</Tr></Text>
              <Text style={styles.petit}><Tr>{"Carrousels affichés sur toutes les pages publiques."}</Tr></Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="CSV" icon="table-view" variant="secondary" onPress={exporter} style={{ flex: 1 }} />
              <Button label={T("Nouvelle publicité")} icon="add" onPress={() => ouvrir(null)} style={{ flex: 2 }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {stats.map((s) => (
                <View key={s.libelle} style={[styles.stat, { backgroundColor: s.fond }]}>
                  <View style={styles.entre}>
                    <Icon name={s.icone} size={18} color={colors.white} />
                    <Text style={styles.statLibelle}>{T(s.libelle)}</Text>
                  </View>
                  <Text style={styles.statValeur}>{s.valeur}</Text>
                  <Text style={styles.statLibelle}>{T(s.sous)}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 10, paddingVertical: 30 }}>
            <Icon name="campaign" size={48} color={colors.white50} />
            <Text style={styles.titre}><Tr>{"Aucune publicité"}</Tr></Text>
            <Button label={T("Créer une publicité")} onPress={() => ouvrir(null)} />
          </View>
        }
        renderItem={({ item: p }) => {
          const s = statutPub(p, aujourdhui);
          const meta: Record<Statut, { libelle: string; couleur: string }> = {
            active: { libelle: T("Active"), couleur: COULEURS_SA.emeraude },
            planifiee: { libelle: T("Planifiée (Dès le {date})", { date: p.date_debut ?? "" }), couleur: COULEURS_SA.bleu },
            expiree: { libelle: T("Expirée (Depuis le {date})", { date: p.date_fin ?? "" }), couleur: colors.error },
            inactive: { libelle: T("Inactive"), couleur: colors.white50 },
          };
          return (
            <View style={[styles.carte, { borderColor: `${meta[s].couleur}44` }, (s === "expiree" || s === "inactive") && { opacity: 0.75 }]}>
              <View style={styles.vignette}>
                {p.image_url ? (
                  <Image source={{ uri: p.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Icon name={p.video_url ? "videocam" : "image"} size={22} color={colors.white60} />
                )}
                {p.video_url ? (
                  <View style={styles.badgeVideo}><Icon name="videocam" size={10} color={colors.white} /></View>
                ) : null}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.titre} numberOfLines={1}>{p.titre}</Text>
                <Text style={[styles.statut, { color: meta[s].couleur, backgroundColor: `${meta[s].couleur}1a` }]}>{meta[s].libelle}</Text>
                {p.description ? <Text style={styles.petit} numberOfLines={1}>{p.description}</Text> : null}
                {p.lien ? <Text style={[styles.petit, { color: colors.otelixRed }]} numberOfLines={1}>{p.lien}</Text> : null}
                {p.date_debut || p.date_fin ? (
                  <Text style={styles.petit}>
                    📅 {T("Période")} : {p.date_debut ? T("du {date}", { date: p.date_debut }) : T("toujours")} {p.date_fin ? T("au {date}", { date: p.date_fin }) : T("sans fin")}
                  </Text>
                ) : null}
                <View style={styles.actions}>
                  <Pressable onPress={() => basculer(p)} style={[styles.action, p.actif && { borderColor: "rgba(16,185,129,0.4)" }]} accessibilityLabel={p.actif ? T("Masquer") : T("Afficher")}>
                    <Icon name={p.actif ? "visibility" : "visibility-off"} size={17} color={p.actif ? COULEURS_SA.emeraude : colors.white60} />
                  </Pressable>
                  <Pressable onPress={() => ouvrir(p)} style={styles.action} accessibilityLabel={T("Modifier")}>
                    <Icon name="edit" size={17} color={colors.white} />
                  </Pressable>
                  <Pressable onPress={() => supprimer(p)} disabled={suppression === p.id} style={[styles.action, { borderColor: "rgba(229,0,10,0.35)" }]} accessibilityLabel={T("Supprimer")}>
                    {suppression === p.id ? <ActivityIndicator size="small" color={colors.error} /> : <Icon name="delete" size={17} color={colors.error} />}
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />

      <Sheet visible={ouvert} onClose={() => setOuvert(false)} title={edition ? T("Modifier") : T("Nouvelle publicité")} icon="campaign">
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Field label={`${T("Lien")} *`} value={form.lien} placeholder="https://…" autoCapitalize="none" keyboardType="url" onChangeText={(t) => setForm((f) => ({ ...f, lien: t }))} />
            <Text style={styles.petit}><Tr>{"L'affiche importée ci-dessous s'affiche telle quelle — cliquer dessus redirige vers ce lien."}</Tr></Text>
          </View>
          <BlocMedia
            libelle={T("Image")}
            placeholder="https://… (.jpg, .png)"
            valeur={form.image_url}
            onChange={(t) => setForm((f) => ({ ...f, image_url: t }))}
            envoi={envoiMedia === "image"}
            onImporter={() => importer("image")}
            boutonLibelle={T("Importer une image")}
            image
          />
          <BlocMedia
            libelle={T("Vidéo (optionnel)")}
            placeholder="https://… (.mp4)"
            valeur={form.video_url}
            onChange={(t) => setForm((f) => ({ ...f, video_url: t }))}
            envoi={envoiMedia === "video"}
            onImporter={() => importer("video")}
            boutonLibelle={T("Importer une vidéo")}
          />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={T("Date Début (Optionnel)")} placeholder="AAAA-MM-JJ" value={form.date_debut} onChangeText={(t) => setForm((f) => ({ ...f, date_debut: t.trim() }))} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label={T("Date Fin (Optionnel)")} placeholder="AAAA-MM-JJ" value={form.date_fin} onChangeText={(t) => setForm((f) => ({ ...f, date_fin: t.trim() }))} />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Field label={T("Ordre d'affichage")} keyboardType="number-pad" value={String(form.ordre)} onChangeText={(t) => setForm((f) => ({ ...f, ordre: Number(t.replace(/\D/g, "")) || 0 }))} />
            </View>
            <View style={[styles.entre, { flex: 1, paddingBottom: 8 }]}>
              <Text style={styles.titre}>{form.actif ? T("Active") : T("Inactive")}</Text>
              <Switch value={form.actif} onValueChange={(v) => setForm((f) => ({ ...f, actif: v }))} trackColor={{ true: COULEURS_SA.emeraude, false: colors.white20 }} />
            </View>
          </View>
          <Button
            label={envoi ? T("Enregistrement…") : edition ? T("Modifier") : T("Créer")}
            icon="save"
            loading={envoi}
            disabled={!peutEnregistrer || Boolean(envoiMedia)}
            onPress={enregistrer}
          />
        </View>
      </Sheet>
    </EcranSuperadmin>
  );
}

function BlocMedia({
  libelle, placeholder, valeur, onChange, envoi, onImporter, boutonLibelle, image = false,
}: {
  libelle: string; placeholder: string; valeur: string; onChange: (t: string) => void; envoi: boolean; onImporter: () => void; boutonLibelle: string; image?: boolean;
}) {
  const { T } = useT();
  return (
    <View style={{ gap: 8 }}>
      <Field label={libelle} placeholder={placeholder} value={valeur} autoCapitalize="none" keyboardType="url" onChangeText={onChange} />
      <Button label={envoi ? T("Importation en cours…") : boutonLibelle} icon={image ? "add-a-photo" : "videocam"} variant="secondary" loading={envoi} onPress={onImporter} />
      {image && valeur ? <Image source={{ uri: valeur }} style={styles.apercu} contentFit="cover" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  stat: { width: 150, gap: 6, padding: 14, borderRadius: 16 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  statLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  carte: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 16, borderWidth: 2, backgroundColor: "rgba(16,18,26,0.85)" },
  vignette: { width: 80, height: 64, borderRadius: 12, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  badgeVideo: { position: "absolute", right: 4, bottom: 4, padding: 2, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.6)" },
  statut: { alignSelf: "flex-start", fontFamily: fonts.interSemiBold, fontSize: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  action: { width: 38, height: 34, borderRadius: 10, borderWidth: 1, borderColor: colors.white15, alignItems: "center", justifyContent: "center" },
  apercu: { width: "100%", height: 140, borderRadius: 12, backgroundColor: colors.white08 },
});
