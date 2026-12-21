import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import * as Sharing from "expo-sharing";
import { useMemo, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { enregistrerSectionCmsSA, useContenuSiteSA, type ChampCmsSA, type SectionCmsSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { API_URL } from "@/lib/config";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const icone = (nom: string) => nom.replace(/_/g, "-") as IconName;

/**
 * Contenu du site (CMS) — portage de web/app/superadmin/contenu : sections
 * par page, édition des champs, enregistrement par section (traduction
 * anglaise générée côté serveur), export/import JSON.
 */
export default function SuperadminContenu() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useContenuSiteSA();
  // Modifications locales non encore enregistrées : sectionId → (clé → valeur).
  const [brouillons, setBrouillons] = useState<Record<string, Record<string, string>>>({});
  const [importees, setImportees] = useState<SectionCmsSA[] | null>(null);
  const [page, setPage] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [enregistree, setEnregistree] = useState<string | null>(null);

  const sections = useMemo(() => {
    const base = importees ?? q.data ?? [];
    return base.map((s) => ({ ...s, fields: s.fields.map((f) => ({ ...f, value: brouillons[s.id]?.[f.key] ?? f.value })) }));
  }, [q.data, importees, brouillons]);
  const pages = useMemo(() => Array.from(new Set(sections.map((s) => s.page))), [sections]);
  const pageActive = page ?? pages[0] ?? "";
  const duPage = useMemo(() => sections.filter((s) => s.page === pageActive), [sections, pageActive]);
  const courante = sections.find((s) => s.id === sectionId) ?? duPage[0];

  const changer = (sid: string, cle: string, valeur: string) => setBrouillons((b) => ({ ...b, [sid]: { ...b[sid], [cle]: valeur } }));

  const enregistrer = async (s: SectionCmsSA) => {
    setEnvoi(true);
    try {
      await enregistrerSectionCmsSA(s.id, Object.fromEntries(s.fields.map((f) => [f.key, f.value])));
      setEnregistree(s.id);
      setTimeout(() => setEnregistree((x) => (x === s.id ? null : x)), 3000);
    } catch (e) {
      alerte("Erreur inconnue", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  const exporter = async () => {
    try {
      const f = new File(Paths.cache, "otelix-content.json");
      if (f.exists) f.delete();
      f.create();
      f.write(JSON.stringify(sections, null, 2));
      await Sharing.shareAsync(f.uri, { mimeType: "application/json", UTI: "public.json" });
    } catch {
      alerte("Export impossible");
    }
  };

  // Pas de sélecteur de fichiers dans l'app : l'import lit le JSON copié dans le presse-papiers.
  const importer = async () => {
    try {
      const brut = await Clipboard.getStringAsync();
      const lu = JSON.parse(brut) as SectionCmsSA[];
      if (!Array.isArray(lu) || !lu.every((s) => s.id && Array.isArray(s.fields))) throw new Error("Format invalide");
      setImportees(lu);
      setBrouillons({});
      setPage(lu[0]?.page ?? null);
      setSectionId(lu[0]?.id ?? null);
      alerte("Import réussi", T("Import réussi — rien n'est encore publié. Cliquez sur « Enregistrer » sur chaque section que vous voulez appliquer au site."));
    } catch {
      alerte(T("Fichier JSON invalide — import annulé."), T("Copiez le contenu d'un fichier otelix-content.json puis réessayez."));
    }
  };

  const reinitialiser = () =>
    alerte("Réinitialiser ?", T("Les modifications non enregistrées seront perdues."), [
      { text: "Annuler", style: "cancel" },
      { text: "Réinitialiser", style: "destructive", onPress: () => { setBrouillons({}); setImportees(null); q.refetch(); } },
    ]);

  return (
    <EcranSuperadmin titre="Contenu du site" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Contenu du site"}</Tr></Text>
          <Text style={styles.petit}><Tr>{"Modifications appliquées immédiatement sur le site."}</Tr></Text>
        </View>
        {importees ? (
          <View style={styles.avis}>
            <Icon name="info-outline" size={16} color={colors.hospitalityGold} />
            <Text style={[styles.petit, { flex: 1, color: colors.hospitalityGold }]}>
              {T("Import réussi — rien n'est encore publié. Cliquez sur « Enregistrer » sur chaque section que vous voulez appliquer au site.")}
            </Text>
          </View>
        ) : null}

        <Text style={styles.section}>{T("Pages du site")} · {sections.length} {T("sections")}</Text>
        <Puces
          valeur={pageActive}
          onChange={(p) => { setPage(p); setSectionId(null); }}
          options={pages.map((p) => ({ cle: p, libelle: p, nombre: sections.filter((s) => s.page === p).length }))}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {duPage.map((s) => {
            const sel = courante?.id === s.id;
            return (
              <Pressable key={s.id} onPress={() => setSectionId(s.id)} style={[styles.onglet, sel && styles.ongletActif]}>
                <Icon name={icone(s.icon)} size={14} color={sel ? colors.otelixRed : colors.white60} />
                <Text style={[styles.ongletTexte, sel && { color: colors.white }]}>{s.section}</Text>
                {enregistree === s.id ? <Icon name="check-circle" size={14} color={COULEURS_SA.emeraude} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>

        {courante ? (
          <View style={styles.carte}>
            <Text style={styles.petit}>{courante.page} › {courante.section}</Text>
            <View style={styles.entre}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                <Icon name={icone(courante.icon)} size={20} color={colors.otelixRed} />
                <Text style={styles.titre}>{courante.section}</Text>
              </View>
              <Pressable onPress={() => Linking.openURL(`${API_URL}${courante.pageSlug}`)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Icon name="open-in-new" size={15} color={colors.white60} />
                <Text style={styles.petit}><Tr>{"Aperçu"}</Tr></Text>
              </Pressable>
            </View>
            {courante.fields.map((f) => (
              <EditeurChamp key={f.key} champ={f} onChange={(v) => changer(courante.id, f.key, v)} />
            ))}
            <Text style={styles.petit}>{courante.fields.length} {T("champ(s)")}</Text>
            <Button
              label={envoi ? T("Sauvegarde…") : enregistree === courante.id ? T("Enregistré !") : T("Enregistrer les modifications")}
              icon={enregistree === courante.id ? "check-circle" : "save"}
              loading={envoi}
              onPress={() => enregistrer(courante)}
            />
          </View>
        ) : (
          <Text style={[styles.petit, { textAlign: "center", paddingVertical: 30 }]}><Tr>{"Sélectionnez une section"}</Tr></Text>
        )}

        <View style={styles.carte}>
          <Text style={styles.titre}><Tr>{"Actions globales"}</Tr></Text>
          <Button label={T("Exporter JSON")} icon="file-download" variant="secondary" onPress={exporter} />
          <Button label={T("Importer JSON (presse-papiers)")} icon="content-paste" variant="secondary" onPress={importer} />
          <Button label={T("Réinitialiser")} icon="restore" variant="ghost" onPress={reinitialiser} />
        </View>
      </ScrollView>
    </EcranSuperadmin>
  );
}

function EditeurChamp({ champ, onChange }: { champ: ChampCmsSA; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.entre}>
        <Text style={styles.label}>{champ.label}</Text>
        {champ.hint ? <Text style={styles.petit}>{champ.hint}</Text> : null}
      </View>
      <TextInput
        value={champ.value}
        onChangeText={onChange}
        multiline={champ.type === "textarea"}
        maxLength={champ.type === "image" ? undefined : champ.maxLength}
        keyboardType={champ.type === "number" ? "numeric" : champ.type === "image" || champ.type === "url" ? "url" : "default"}
        autoCapitalize={champ.type === "image" || champ.type === "url" ? "none" : "sentences"}
        placeholder={champ.type === "image" ? "https://images.unsplash.com/…" : undefined}
        placeholderTextColor={colors.white50}
        style={[styles.saisie, champ.type === "textarea" && { minHeight: 84, textAlignVertical: "top", paddingTop: 10 }]}
      />
      {champ.type === "image" && champ.value ? (
        <Image source={{ uri: champ.value }} style={styles.apercu} contentFit="cover" />
      ) : null}
      {champ.maxLength && champ.type !== "image" ? (
        <Text style={[styles.petit, { textAlign: "right" }]}>{champ.value.length}/{champ.maxLength}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, flexShrink: 1 },
  section: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  label: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, flexShrink: 1 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  avis: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "rgba(201,148,58,0.3)", backgroundColor: "rgba(201,148,58,0.08)" },
  onglet: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.white10 },
  ongletActif: { borderColor: colors.otelixRed, backgroundColor: "rgba(229,0,10,0.08)" },
  ongletTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  carte: { gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  saisie: { minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  apercu: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: colors.white08 },
});
