import { useT } from "@/providers/LangProvider";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Message } from "@/components/ui/States";
import { useClientStays } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { choisirVideo, DUREE_MAX, type VideoChoisie } from "@/lib/choixVideo";

type Video = VideoChoisie;

/** Vidéo déjà choisie depuis le bouton Média de la barre d'onglets (paramètres de route). */
function videoDesParametres(p: { uri?: string; duree?: string; taille?: string; nom?: string; type?: string }): Video | null {
  if (!p.uri) return null;
  return {
    uri: p.uri,
    duree: Number(p.duree) || 0,
    taille: p.taille ? Number(p.taille) || undefined : undefined,
    nom: p.nom || "video.mp4",
    type: p.type || "video/mp4",
  };
}

/** Catégories de web/components/studio/StudioPublishDrawer.tsx (+ hashtag dans la légende). */
const CATEGORIES: { id: string; label: string; icon: IconName; tag: string }[] = [
  { id: "bar", label: "Bar", icon: "local-bar", tag: "#Bar" },
  { id: "restaurant", label: "Restaurant", icon: "restaurant", tag: "#Restaurant" },
  { id: "piscine", label: "Piscine", icon: "pool", tag: "#Piscine" },
  { id: "rooftop", label: "Rooftop", icon: "deck", tag: "#Rooftop" },
  { id: "chambre", label: "Chambre", icon: "bed", tag: "#Chambre" },
  { id: "spa", label: "Spa & Soins", icon: "spa", tag: "#Spa" },
  { id: "plage", label: "Plage / Vue", icon: "beach-access", tag: "#Plage" },
  { id: "soiree", label: "Soirée", icon: "nightlife", tag: "#Soirée" },
];

/**
 * Publier une vidéo — port de web/components/studio/useStudioPublication.ts
 * (voyageur) : vidéo de 20 s maximum, titre, légende, catégorie, hôtel du
 * séjour (facultatif). Envoi direct vers le stockage via une URL signée
 * (/api/feed/upload-url), puis /api/feed/publish.
 */
export default function PublierScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const sejours = useClientStays();
  const params = useLocalSearchParams<{ uri?: string; duree?: string; taille?: string; nom?: string; type?: string; source?: string }>();
  // Depuis les catalogues Storiz / OTELIX du back-office : publication au nom
  // du partenaire (même choix que useStudioPublication du site ; le serveur
  // n'accepte partnerId que d'un compte staff).
  const source = params.source === "storiz" || params.source === "otelix" ? params.source : null;
  const partenaire = useQuery({
    queryKey: ["publier", "partenaire", source],
    enabled: Boolean(source),
    queryFn: async () => {
      const { data, error } = await supabase.from("partenaires").select("id, nom").eq("actif", true).order("ordre", { ascending: true });
      if (error) throw error;
      const liste = (data ?? []) as { id: string; nom: string }[];
      return (source === "storiz" ? liste.find((p) => p.nom.toLowerCase().includes("storiz")) : liste.find((p) => p.nom.toLowerCase() === "otelix")) ?? liste[0] ?? null;
    },
  });
  const [video, setVideo] = useState<Video | null>(() => videoDesParametres(params));
  const [titre, setTitre] = useState("");
  const [legende, setLegende] = useState("");
  const [categorie, setCategorie] = useState("");
  const [hotelId, setHotelId] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Publier" />
        <Message icon="videocam" title="Publier une vidéo" text="Connectez-vous pour partager vos moments de séjour." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }

  const hotels = Array.from(
    new Map((sejours.data?.sejours ?? []).filter((s) => s.hotelId).map((s) => [s.hotelId!, s.hotelNom])).entries(),
  );

  const choisir = async (source: "galerie" | "camera") => {
    setErreur(null);
    const r = await choisirVideo(source);
    if (!r) return;
    if ("erreur" in r) setErreur(r.erreur);
    else setVideo(r.video);
  };

  const basculerCategorie = (c: (typeof CATEGORIES)[number]) => {
    if (categorie === c.id) {
      setCategorie("");
      setLegende((l) => l.split(c.tag).join("").replace(/\s{2,}/g, " ").trim());
      return;
    }
    setCategorie(c.id);
    if (!legende.includes(c.tag)) {
      const suite = legende.trim() ? `${legende.trim()} ${c.tag}` : c.tag;
      if (suite.length <= 240) setLegende(suite);
    }
  };

  const publier = async () => {
    if (!video) return setErreur("Veuillez d’abord enregistrer ou choisir une vidéo depuis votre galerie.");
    setErreur(null);
    try {
      setEnvoi("Préparation…");
      const signe = await api<{ path: string; token: string; publicUrl: string }>("/api/feed/upload-url", {
        method: "POST",
        body: { folder: "feed", fileName: video.nom, size: video.taille ?? 0 },
      });
      setEnvoi("Envoi de la vidéo…");
      const contenu = await (await fetch(video.uri)).arrayBuffer();
      const { error } = await supabase.storage
        .from("hotel-images")
        .uploadToSignedUrl(signe.path, signe.token, contenu, { contentType: video.type });
      if (error) {
        const brut = (error.message || "").toLowerCase();
        throw new Error(
          brut.includes("too large") || brut.includes("maximum allowed size")
            ? "Vidéo trop lourde pour être envoyée. Choisissez une vidéo plus courte."
            : brut.includes("network") || brut.includes("fetch")
              ? "La connexion a été interrompue pendant l’envoi. Vérifiez votre réseau puis réessayez."
              : `Échec du téléversement : ${error.message}`,
        );
      }
      setEnvoi("Publication…");
      // Au-delà de 20 s : seules les 20 premières secondes sont lues (comme le web).
      const url = video.duree > DUREE_MAX ? `${signe.publicUrl}#t=0.0,20.0` : signe.publicUrl;
      await api("/api/feed/publish", {
        method: "POST",
        body: {
          hotelId: hotelId ?? "",
          partnerId: partenaire.data?.id,
          videoUrl: url,
          caption: legende.trim(),
          title: titre.trim() || undefined,
          durationSeconds: Math.min(DUREE_MAX, video.duree || DUREE_MAX),
          category: categorie,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      queryClient.invalidateQueries({ queryKey: ["traveler"] });
      alerte("Vidéo publiée", "Votre vidéo est en ligne sur le flux OTELIX.");
      router.back();
    } catch (e) {
      setErreur(e instanceof ApiError || e instanceof Error ? e.message : "Une erreur est survenue lors de la publication.");
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <View style={styles.page}>
      <ScreenHeader title="Publier une vidéo" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
          {video ? (
            <View>
              <Apercu uri={video.uri} />
              <Pressable onPress={() => setVideo(null)} style={styles.retirer} accessibilityLabel={T("Changer de vidéo")}>
                <Icon name="close" size={20} />
              </Pressable>
              {video.duree > DUREE_MAX ? <Text style={styles.note}><Tr>Seules les 20 premières secondes seront diffusées.</Tr></Text> : null}
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Source icon="videocam" label="Filmer" onPress={() => choisir("camera")} />
              <Source icon="video-library" label="Galerie" onPress={() => choisir("galerie")} />
            </View>
          )}
          <Text style={styles.note}><Tr>20 secondes maximum · 50 Mo maximum</Tr></Text>

          <TextInput value={titre} onChangeText={setTitre} maxLength={80} placeholder={T("Titre (facultatif)")} placeholderTextColor={colors.white50} style={styles.input} />
          <TextInput
            value={legende}
            onChangeText={setLegende}
            maxLength={240}
            multiline
            placeholder={T("Décrivez votre moment…")}
            placeholderTextColor={colors.white50}
            style={[styles.input, { minHeight: 90, textAlignVertical: "top", paddingTop: 12 }]}
          />

          <Text style={styles.label}><Tr>{"CATÉGORIE"}</Tr></Text>
          <View style={styles.wrap}>
            {CATEGORIES.map((c) => {
              const actif = categorie === c.id;
              return (
                <Pressable key={c.id} onPress={() => basculerCategorie(c)} style={[styles.chip, actif && styles.chipActif]}>
                  <Icon name={c.icon} size={16} color={actif ? colors.white : colors.white70} />
                  <Text style={[styles.chipTxt, actif && { color: colors.white }]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {partenaire.data ? (
            <View style={styles.partenaire}>
              <Icon name="storefront" size={18} color={colors.hospitalityGold} />
              <Text style={styles.partenaireTexte}><Tr>Publié au nom de</Tr> {partenaire.data.nom}</Text>
            </View>
          ) : null}
          {!partenaire.data && hotels.length > 0 ? (
            <>
              <Text style={styles.label}><Tr>{"ÉTABLISSEMENT (FACULTATIF)"}</Tr></Text>
              <View style={styles.wrap}>
                {hotels.map(([id, nom]) => {
                  const actif = hotelId === id;
                  return (
                    <Pressable key={id} onPress={() => setHotelId(actif ? null : id)} style={[styles.chip, actif && styles.chipActif]}>
                      <Icon name="hotel" size={16} color={actif ? colors.white : colors.white70} />
                      <Text style={[styles.chipTxt, actif && { color: colors.white }]}>{nom}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
          <Button label={envoi ?? "Publier"} icon="send" onPress={publier} loading={Boolean(envoi)} disabled={!video} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Apercu({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={styles.apercu} contentFit="cover" nativeControls={false} />;
}

function Source({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.source} accessibilityRole="button">
      <Icon name={icon} size={34} color={colors.mediaRed} />
      <Text style={styles.sourceTxt}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  partenaire: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "rgba(201,148,58,0.35)", backgroundColor: "rgba(201,148,58,0.08)" },
  partenaireTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  page: { flex: 1, backgroundColor: colors.background },
  source: { flex: 1, height: 150, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.white20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: 8 },
  sourceTxt: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  apercu: { width: "100%", aspectRatio: 9 / 16, maxHeight: 420, borderRadius: 18, backgroundColor: colors.black },
  retirer: { position: "absolute", top: 10, right: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  note: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: 6 },
  input: { minHeight: 48, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  label: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 1 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.white15 },
  chipActif: { backgroundColor: colors.mediaRed, borderColor: colors.mediaRed },
  chipTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
});
