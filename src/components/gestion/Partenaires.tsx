import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoutonIcone, FONDS_STATS, StatsDefilantes, stylesGestion, type EnveloppeGestion } from "@/components/gestion/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { enregistrerPartenaireGestion, supprimerPartenaireGestion, usePartenairesGestion, type PartenaireGestion } from "@/hooks/gestion";
import { alerte } from "@/lib/alerte";
import { API_URL } from "@/lib/config";
import { partagerCsv } from "@/lib/csv";
import { choisirEtEnvoyerMedia } from "@/lib/stockage";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";

type Formulaire = { nom: string; logo_url: string; cover_url: string; lien: string; description: string; actif: boolean; is_platform: boolean; ordre: number };
const VIDE: Formulaire = { nom: "", logo_url: "", cover_url: "", lien: "", description: "", actif: true, is_platform: false, ordre: 0 };
const VERT = "#10B981";
// Couverture par défaut de Storiz côté web (même repli que PartenairesManager).
const couverture = (p: { nom?: string; cover_url?: string | null }) =>
  p.cover_url || (p.nom?.toLowerCase() === "storiz" ? `${API_URL}/images/storiz-cover.jpg` : null);
const url = (u: string) => (u.startsWith("/") ? `${API_URL}${u}` : u);

/**
 * Gestion des partenaires — portage de web/components/partenaires/PartenairesManager
 * (superadmin et responsable commercial ; seul le superadmin peut supprimer).
 */
export function GestionPartenaires({ Enveloppe, peutSupprimer = true }: { Enveloppe: EnveloppeGestion; peutSupprimer?: boolean }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = usePartenairesGestion();
  const [edition, setEdition] = useState<PartenaireGestion | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [form, setForm] = useState<Formulaire>(VIDE);
  const [envoi, setEnvoi] = useState(false);
  const [envoiMedia, setEnvoiMedia] = useState<"logo" | "cover" | null>(null);
  const [suppression, setSuppression] = useState<string | null>(null);
  const [maintenant] = useState(() => new Date());

  const items = useMemo(() => q.data ?? [], [q.data]);
  const rafraichir = () => qc.invalidateQueries({ queryKey: ["gestion", "partenaires"] });
  const peutEnregistrer = Boolean(form.nom.trim() && form.logo_url.trim());

  const ouvrir = (p: PartenaireGestion | null) => {
    setEdition(p);
    setForm(
      p
        ? {
            nom: p.nom,
            logo_url: p.logo_url,
            cover_url: p.cover_url ?? (p.nom?.toLowerCase() === "storiz" ? "/images/storiz-cover.jpg" : ""),
            lien: p.lien ?? "",
            description: p.description ?? "",
            actif: p.actif,
            is_platform: p.is_platform,
            ordre: p.ordre,
          }
        : { ...VIDE, ordre: items.length ? Math.max(...items.map((x) => x.ordre)) + 1 : 0 },
    );
    setOuvert(true);
  };

  const enregistrer = async () => {
    if (!peutEnregistrer) return;
    setEnvoi(true);
    try {
      await enregistrerPartenaireGestion(
        {
          nom: form.nom.trim(),
          logo_url: form.logo_url.trim(),
          cover_url: form.cover_url.trim() || null,
          lien: form.lien.trim() || null,
          description: form.description.trim() || null,
          actif: form.actif,
          is_platform: form.is_platform,
          ordre: Number(form.ordre) || 0,
        },
        edition?.id,
      );
      await rafraichir();
      setOuvert(false);
      alerte(edition ? "Partenaire modifié !" : "Partenaire créé !");
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = (p: PartenaireGestion) =>
    alerte("Supprimer ce partenaire ?", undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          setSuppression(p.id);
          try {
            await supprimerPartenaireGestion(p.id);
            await rafraichir();
          } catch (e) {
            alerte("Erreur", e instanceof Error ? e.message : undefined);
          } finally {
            setSuppression(null);
          }
        },
      },
    ]);

  const basculer = async (p: PartenaireGestion) => {
    try {
      await enregistrerPartenaireGestion({ actif: !p.actif }, p.id);
      await rafraichir();
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    }
  };

  const importer = async (genre: "logo" | "cover") => {
    setEnvoiMedia(genre);
    try {
      const u = await choisirEtEnvoyerMedia(genre === "logo" ? "partenaires" : "partenaires/covers", "image", genre === "cover" ? { recadrage: [16, 9] } : {});
      if (u) setForm((f) => (genre === "logo" ? { ...f, logo_url: u } : { ...f, cover_url: u }));
    } catch (e) {
      alerte("Erreur", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoiMedia(null);
    }
  };

  const exporter = async () => {
    try {
      await partagerCsv("OTELIX_Partenaires", [
        ["Nom", "Statut", "Lien", "Ordre", "Couverture"],
        ...items.map((p) => [p.nom, p.actif ? "Actif" : "Inactif", p.lien ?? "—", p.ordre, p.cover_url ? "Oui" : "Non"]),
      ]);
    } catch {
      alerte("Export impossible");
    }
  };

  return (
    <Enveloppe titre="Partenaires" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={q.isRefetching}
        onRefresh={() => { q.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <View>
              <Text style={stylesGestion.h1}><Tr>{"Gestion des Partenaires"}</Tr></Text>
              <Text style={stylesGestion.petit}><Tr>{"Gestion des logos, photos de couverture et profils publics (/partenaires/[id])."}</Tr></Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="CSV" icon="table-view" variant="secondary" onPress={exporter} style={{ flex: 1 }} />
              <Button label={T("Nouveau partenaire")} icon="add" onPress={() => ouvrir(null)} style={{ flex: 2 }} />
            </View>
            <StatsDefilantes
              stats={[
                { libelle: "Total", valeur: items.length, icone: "domain", fond: FONDS_STATS.rouge, sous: "partenaires enregistrés" },
                { libelle: "Actifs", valeur: items.filter((p) => p.actif).length, icone: "visibility", fond: FONDS_STATS.emeraude, sous: "affichés sur le site" },
                { libelle: "Avec couverture", valeur: items.filter((p) => couverture(p)).length, icone: "image", fond: FONDS_STATS.bleu, sous: "fiches avec bannière" },
                {
                  libelle: "Ajoutés ce mois",
                  valeur: items.filter((p) => {
                    const d = new Date(p.created_at);
                    return d.getFullYear() === maintenant.getFullYear() && d.getMonth() === maintenant.getMonth();
                  }).length,
                  icone: "calendar-today",
                  fond: FONDS_STATS.noir,
                  sous: "nouveaux partenaires",
                },
                { libelle: "Sans lien", valeur: items.filter((p) => !p.lien).length, icone: "sell", fond: FONDS_STATS.noir, sous: "aucune redirection configurée" },
              ]}
            />
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 10, paddingVertical: 30 }}>
            <Icon name="domain" size={48} color={colors.white50} />
            <Text style={stylesGestion.titre}><Tr>{"Aucun partenaire"}</Tr></Text>
            <Button label={T("Ajouter un partenaire")} onPress={() => ouvrir(null)} />
          </View>
        }
        renderItem={({ item: p }) => {
          const cover = couverture(p);
          const stats: { libelle: string; valeur: number; icone: IconName }[] = [
            { libelle: "Vidéos", valeur: p.stats?.videos ?? 0, icone: "videocam" },
            { libelle: "Vues", valeur: p.stats?.views ?? 0, icone: "visibility" },
            { libelle: "Likes", valeur: p.stats?.likes ?? 0, icone: "favorite" },
            { libelle: "Commentaires", valeur: p.stats?.comments ?? 0, icone: "chat-bubble" },
            { libelle: "Favoris", valeur: p.stats?.favorites ?? 0, icone: "bookmark" },
          ];
          return (
            <View style={[stylesGestion.carte, { borderColor: p.actif ? "rgba(16,185,129,0.25)" : colors.white10 }, !p.actif && { opacity: 0.75 }]}>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={styles.logo}>
                  {p.logo_url ? <Image source={{ uri: url(p.logo_url) }} style={styles.logoImage} contentFit="contain" /> : <Icon name="image" size={22} color="#999" />}
                </View>
                <View style={styles.cover}>
                  {cover ? (
                    <Image source={{ uri: url(cover) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : (
                    <Text style={stylesGestion.petit}><Tr>{"Sans cover"}</Tr></Text>
                  )}
                </View>
              </View>
              <View style={stylesGestion.rang}>
                <Text style={stylesGestion.titre}>{p.nom}</Text>
                <Text style={[stylesGestion.pastille, { color: p.actif ? VERT : colors.white60, backgroundColor: p.actif ? "rgba(16,185,129,0.12)" : colors.white08 }]}>
                  {p.actif ? T("Actif") : T("Inactif")}
                </Text>
                {cover ? <Text style={[stylesGestion.pastille, { color: "#7aa2f7", backgroundColor: "rgba(59,111,217,0.12)" }]}>{T("Bannière OK")}</Text> : null}
              </View>
              {p.lien ? <Text style={[stylesGestion.petit, { color: colors.otelixRed }]} numberOfLines={1}>{p.lien}</Text> : null}
              <Text style={stylesGestion.petit}>{T("Ordre")} : {p.ordre}</Text>
              <View style={stylesGestion.rang}>
                {stats.map((s) => (
                  <View key={s.libelle} style={stylesGestion.puce}>
                    <Icon name={s.icone} size={12} color={colors.white60} />
                    <Text style={stylesGestion.puceValeur}>{s.valeur}</Text>
                    <Text style={stylesGestion.puceTexte}>{T(s.libelle)}</Text>
                  </View>
                ))}
              </View>
              <View style={stylesGestion.actions}>
                <BoutonIcone icone="open-in-new" libelle="Voir la fiche publique" couleur={colors.white70} onPress={() => router.push(`/partenaires/${p.id}` as never)} />
                <BoutonIcone
                  icone={p.actif ? "visibility" : "visibility-off"}
                  libelle={p.actif ? "Masquer" : "Activer"}
                  couleur={p.actif ? VERT : colors.white60}
                  bordure={p.actif ? "rgba(16,185,129,0.4)" : colors.white15}
                  onPress={() => basculer(p)}
                />
                <BoutonIcone icone="edit" libelle="Modifier" onPress={() => ouvrir(p)} />
                {peutSupprimer ? (
                  <BoutonIcone icone="delete" libelle="Supprimer" couleur={colors.error} bordure="rgba(229,0,10,0.35)" occupe={suppression === p.id} onPress={() => supprimer(p)} />
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <Sheet visible={ouvert} onClose={() => setOuvert(false)} title={edition ? T("Modifier le partenaire") : T("Nouveau partenaire")} icon="domain">
        <View style={{ gap: 12 }}>
          <Field label={`${T("Nom")} *`} value={form.nom} placeholder="Ex. Limobilié" onChangeText={(t) => setForm((f) => ({ ...f, nom: t }))} />
          <View style={{ gap: 8 }}>
            <Field label={`${T("Logo")} *`} value={form.logo_url} placeholder="https://… (.png, .svg)" autoCapitalize="none" keyboardType="url" onChangeText={(t) => setForm((f) => ({ ...f, logo_url: t }))} />
            <Button
              label={envoiMedia === "logo" ? T("Importation en cours…") : T("Importer un logo")}
              icon="add-a-photo"
              variant="secondary"
              loading={envoiMedia === "logo"}
              onPress={() => importer("logo")}
            />
            {form.logo_url ? (
              <View style={styles.apercuLogo}>
                <Image source={{ uri: url(form.logo_url) }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
              </View>
            ) : null}
          </View>
          <View style={{ gap: 8 }}>
            <View style={stylesGestion.entre}>
              <Text style={styles.label}><Tr>{"Photo de couverture (Bannière héro)"}</Tr></Text>
              {form.cover_url ? (
                <Pressable onPress={() => setForm((f) => ({ ...f, cover_url: "" }))}>
                  <Text style={[stylesGestion.petit, { color: colors.error }]}><Tr>{"Supprimer la couverture"}</Tr></Text>
                </Pressable>
              ) : null}
            </View>
            <Field label={T("URL de la couverture")} value={form.cover_url} placeholder="https://… (.jpg, .png) ou /images/…" autoCapitalize="none" keyboardType="url" onChangeText={(t) => setForm((f) => ({ ...f, cover_url: t }))} />
            <Button
              label={envoiMedia === "cover" ? T("Importation en cours…") : T("Importer une photo de couverture")}
              icon="add-a-photo"
              variant="secondary"
              loading={envoiMedia === "cover"}
              onPress={() => importer("cover")}
            />
            {form.cover_url ? (
              <View>
                <Image source={{ uri: url(form.cover_url) }} style={stylesGestion.apercu} contentFit="cover" />
                <Text style={styles.legendeCover}><Tr>{"Aperçu de la bannière sur la fiche"}</Tr></Text>
              </View>
            ) : null}
          </View>
          <Field label={T("Lien externe (optionnel)")} value={form.lien} placeholder="https://…" autoCapitalize="none" keyboardType="url" onChangeText={(t) => setForm((f) => ({ ...f, lien: t }))} />
          <Field
            label={T("Présentation « À propos » (optionnel)")}
            value={form.description}
            multiline
            placeholder={T("Texte affiché dans l'onglet « À propos » de la fiche publique du partenaire...")}
            onChangeText={(t) => setForm((f) => ({ ...f, description: t }))}
          />
          <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
            <View style={{ flex: 1 }}>
              <Field label={T("Ordre d'affichage")} keyboardType="number-pad" value={String(form.ordre)} onChangeText={(t) => setForm((f) => ({ ...f, ordre: Number(t.replace(/\D/g, "")) || 0 }))} />
            </View>
            <View style={[stylesGestion.entre, { flex: 1, paddingBottom: 8 }]}>
              <Text style={stylesGestion.titre}>{form.actif ? T("Actif") : T("Inactif")}</Text>
              <Switch value={form.actif} onValueChange={(v) => setForm((f) => ({ ...f, actif: v }))} trackColor={{ true: VERT, false: colors.white20 }} />
            </View>
          </View>
          <View style={[stylesGestion.entre, { alignItems: "flex-start" }]}>
            <Text style={[stylesGestion.petit, { flex: 1, fontSize: 12, color: colors.white70 }]}>
              {T("Interne à la plateforme (ex. OTELIX) — masqué de la section « Nos partenaires »")}
            </Text>
            <Switch value={form.is_platform} onValueChange={(v) => setForm((f) => ({ ...f, is_platform: v }))} trackColor={{ true: VERT, false: colors.white20 }} />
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
    </Enveloppe>
  );
}

const styles = StyleSheet.create({
  logo: { width: 80, height: 64, borderRadius: 12, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", padding: 6 },
  logoImage: { width: "100%", height: "100%" },
  cover: { flex: 1, height: 64, borderRadius: 12, overflow: "hidden", backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  label: { color: colors.white, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  apercuLogo: { width: "100%", height: 90, borderRadius: 12, backgroundColor: "#fff", padding: 10 },
  legendeCover: { position: "absolute", left: 8, bottom: 8, color: colors.white, fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.6)", overflow: "hidden" },
});
