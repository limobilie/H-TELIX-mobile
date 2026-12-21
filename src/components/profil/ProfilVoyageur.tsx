import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SocialListsSheet, type OngletSocial } from "@/components/social/SocialListsSheet";
import { SignalementSheet } from "@/components/support/SignalementSheet";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Stars } from "@/components/ui/Stars";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { VideoPlayerModal } from "@/components/video/VideoPlayerModal";
import { useTravelerProfile } from "@/hooks/queries";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { alerte } from "@/lib/alerte";
import { api, ApiError, apiEnvoyerImage } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { hrefWeb } from "@/lib/espaces";
import { moisAnnee, nombre, nomVoyageur } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { TravelerHiddenVideo, TravelerVideo } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";
import { MenuProfil } from "./MenuProfil";

type Onglet = "videos" | "hotels";
const VERT = "#22c55e";
const PAGE = 8; // ITEMS_PAGE_SIZE du site

/* ───────────── Filtre de la galerie (web/components/client/GalleryDateFilter.tsx) ───────────── */

type Preset = "all" | "7d" | "30d" | "year" | "custom";
type Filtre = { preset: Preset; from: string; to: string; sort: "recent" | "oldest" };
const FILTRE_DEFAUT: Filtre = { preset: "all", from: "", to: "", sort: "recent" };
const DATE_OK = /^\d{4}-\d{2}-\d{2}$/;

function filtrerParDate<T extends { created_at: string }>(items: T[], f: Filtre, now = new Date()): T[] {
  let debut: number | null = null;
  let fin: number | null = null;
  if (f.preset === "7d") debut = now.getTime() - 7 * 86400000;
  else if (f.preset === "30d") debut = now.getTime() - 30 * 86400000;
  else if (f.preset === "year") debut = new Date(now.getFullYear(), 0, 1).getTime();
  else if (f.preset === "custom") {
    // Bornes en heure locale, « au » inclus jusqu'à 23:59:59 (comme le site).
    if (DATE_OK.test(f.from)) debut = new Date(`${f.from}T00:00:00`).getTime();
    if (DATE_OK.test(f.to)) fin = new Date(`${f.to}T23:59:59.999`).getTime();
  }
  return items
    .filter((it) => {
      const t = new Date(it.created_at).getTime();
      if (Number.isNaN(t)) return f.preset === "all";
      if (debut !== null && t < debut) return false;
      if (fin !== null && t > fin) return false;
      return true;
    })
    .sort((a, b) => {
      const d = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return f.sort === "recent" ? d : -d;
    });
}

/* ───────────── Carrousel hôtels & partenaires recommandés ───────────── */

type Reco = { id: string; nom: string; logo_url: string | null; type: string; lien: string; isHotel: boolean };

/** Même source et même ordre que le site : hôtels actifs (Prestige d'abord), puis partenaires actifs. */
function useRecommandations() {
  return useQuery({
    queryKey: ["profil", "recommandations"],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<Reco[]> => {
      const [p, h] = await Promise.all([
        supabase.from("partenaires").select("id, nom, logo_url, lien, is_platform, ordre").eq("actif", true).order("ordre", { ascending: true }),
        supabase.from("hotels").select("id, nom, logo_url, cover_url, plan, type_etablissement, statut").eq("statut", "actif"),
      ]);
      const score = (plan: string | null) => {
        const x = (plan || "").toLowerCase();
        if (x === "prestige" || x.includes("400")) return 3;
        if (x === "privilege" || x === "pro" || x.includes("200")) return 2;
        return 1;
      };
      type H = { id: string; nom: string; logo_url: string | null; cover_url: string | null; plan: string | null; type_etablissement: string | null };
      type P = { id: string; nom: string; logo_url: string | null; lien: string | null; is_platform: boolean | null };
      const hotels = ((h.data ?? []) as H[])
        .sort((a, b) => score(b.plan) - score(a.plan))
        .map((x) => ({ id: x.id, nom: x.nom, logo_url: x.logo_url || x.cover_url, type: x.type_etablissement || "Hôtel", lien: `/hotels/${x.id}`, isHotel: true }));
      const partenaires = ((p.data ?? []) as P[]).map((x) => ({
        id: x.id, nom: x.nom, logo_url: x.logo_url, type: x.is_platform ? "Startup" : "Partenaire", lien: x.lien || `/partenaires/${x.id}`, isHotel: false,
      }));
      return [...hotels, ...partenaires];
    },
  });
}

/** Hôtels et partenaires suivis par le compte (GET /api/feed/favorites?ids=true). */
function useMesFavorisIds(actif: boolean) {
  return useQuery({
    queryKey: ["profil", "favoris-ids"],
    enabled: actif,
    queryFn: async () => {
      const r = await api<{ hotelIds?: string[]; partnerIds?: string[] }>("/api/feed/favorites?ids=true");
      return new Set([...(r.hotelIds ?? []), ...(r.partnerIds ?? [])]);
    },
  });
}

/* ───────────────────────────── Profil ───────────────────────────── */

/**
 * Profil voyageur — port de web/app/voyageurs/[id]/page.tsx, vue visiteur ET
 * vue propriétaire (photos modifiables, raccourcis, cadeaux, suppression de
 * vidéos, vidéos masquées, bascule propriétaire / visiteur).
 * `dansOnglet` : affiché par l'onglet Profil (pas de retour, bouton Menu).
 */
export function ProfilVoyageur({ idOuPseudo, dansOnglet = false }: { idOuPseudo: string; dansOnglet?: boolean }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { Tauto } = useT();
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const profil = useTravelerProfile(idOuPseudo, userId);
  const t = profil.data;
  const abonnement = useFeedSubscription({ travelerId: t?.id ?? null });

  const estVraiProprietaire = Boolean(userId && t && userId === t.id);
  const [forcerVue, setForcerVue] = useState<boolean | null>(null);
  const proprietaire = forcerVue ?? estVraiProprietaire;

  const cadeaux = useNouveauxCadeaux();
  const recos = useRecommandations();
  const favoris = useMesFavorisIds(Boolean(userId));
  const [masques, setMasques] = useState<string[]>([]);

  const [onglet, setOnglet] = useState<Onglet>("videos");
  const [filtre, setFiltre] = useState<Filtre>(FILTRE_DEFAUT);
  const [visibles, setVisibles] = useState(PAGE);
  const [lecture, setLecture] = useState<TravelerVideo | null>(null);
  const [aPropos, setAPropos] = useState(false);
  const [signalement, setSignalement] = useState(false);
  const [menu, setMenu] = useState(false);
  const [social, setSocial] = useState<OngletSocial | null>(null);
  const [videosSupprimees, setVideosSupprimees] = useState<string[]>([]);

  const rafraichir = () => {
    queryClient.invalidateQueries({ queryKey: ["traveler"] });
    queryClient.invalidateQueries({ queryKey: ["client", "profile"] });
  };

  // Photos de profil et de couverture : même route que le site (/api/client/upload).
  const photo = useMutation({
    mutationFn: async (type: "avatar" | "cover") => {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new ApiError("Autorisez l'accès à vos photos pour changer d'image.", 0);
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true, // recadrage, comme CoverCropModal du site
        aspect: type === "avatar" ? [1, 1] : [16, 9],
        quality: 0.8,
      });
      if (r.canceled || !r.assets[0]) return null;
      const a = r.assets[0];
      if (a.fileSize && a.fileSize > 10 * 1024 * 1024) throw new ApiError("Image trop volumineuse (10 Mo maximum).", 0);
      await apiEnvoyerImage("/api/client/upload", a, { type });
      return type;
    },
    onSuccess: (type) => {
      if (!type) return;
      rafraichir();
      queryClient.invalidateQueries({ queryKey: ["feed"] });
      alerte(Tauto(type === "avatar" ? "Photo de profil mise à jour !" : "Photo de couverture mise à jour !"));
    },
    onError: (e) => alerte(Tauto("Photo non modifiée"), e instanceof ApiError ? e.message : Tauto("Réessayez dans un instant.")),
  });

  const supprimer = useMutation({
    mutationFn: (videoId: string) => api(`/api/client/videos?videoId=${encodeURIComponent(videoId)}`, { method: "DELETE" }),
    onSuccess: (_r, videoId) => {
      setVideosSupprimees((l) => [...l, videoId]);
      rafraichir();
      alerte(Tauto("Vidéo supprimée avec succès."));
    },
    onError: () => alerte(Tauto("Erreur lors de la suppression de la vidéo.")),
  });

  const republier = useMutation({
    mutationFn: (videoId: string) => api("/api/client/videos", { method: "PATCH", body: { videoId, action: "restore" } }),
    onSuccess: rafraichir,
    onError: (e) => alerte(Tauto("La republication a échoué"), e instanceof ApiError ? e.message : undefined),
  });

  const suivre = useMutation({
    mutationFn: (r: Reco) => api("/api/feed/favorites", { method: "POST", body: r.isHotel ? { hotelId: r.id, action: "toggle" } : { partnerId: r.id, action: "toggle" } }),
    onMutate: (r) => {
      // Mise à jour immédiate du bouton, comme le site.
      queryClient.setQueryData<Set<string>>(["profil", "favoris-ids"], (s) => {
        const n = new Set(s ?? []);
        if (n.has(r.id)) n.delete(r.id);
        else n.add(r.id);
        return n;
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["profil", "favoris-ids"] });
      queryClient.invalidateQueries({ queryKey: ["client", "abonnements"] });
    },
  });

  const videos = useMemo(() => (t?.videos ?? []).filter((v) => !videosSupprimees.includes(v.id)), [t, videosSupprimees]);
  const galerie = useMemo(() => filtrerParDate(videos, filtre), [videos, filtre]);

  if (profil.isLoading) return <Loading />;
  if (!t) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <BarreHaut dansOnglet={dansOnglet} />
        <Message
          icon="person-off"
          title="Voyageur introuvable"
          text="Ce profil de voyageur n’existe pas ou n’est plus public sur la communauté OTELIX."
          actionLabel="Explorer le flux OTELIX"
          onAction={() => router.replace("/")}
        />
      </View>
    );
  }

  const nom = nomVoyageur(t.prenom, t.nom) !== "Voyageur" ? nomVoyageur(t.prenom, t.nom) : nomVoyageur(t.fullName);
  const lieu = [t.ville, t.pays].filter(Boolean).join(", ");
  const cote = (width - 32 - 8) / 3;
  const recommandations = (recos.data ?? []).filter((r) => !masques.includes(r.id));
  const caches = t.hiddenVideos ?? [];
  const partager = () =>
    Share.share({ message: `${Tauto("Découvrez le profil de")} ${nom} ${Tauto("sur OTELIX")}\n${API_URL}/voyageurs/${t.id}` }).catch(() => {});

  const ouvrirReco = (r: Reco) => {
    const l = r.lien;
    if (/^https?:\/\//.test(l)) Linking.openURL(l).catch(() => {});
    else if (/^\/(hotels|partenaires)\//.test(l)) router.push(l as never);
    else if (l.startsWith("/")) router.push(hrefWeb(l, r.nom) as never);
    else Linking.openURL(`https://${l}`).catch(() => {});
  };
  const ouvrirVideo = (v: TravelerVideo) => {
    setLecture(v);
    // Vue comptée comme sur le site (POST /api/feed/views).
    api("/api/feed/views", { method: "POST", body: { videoUrl: v.video_url, hotelId: v.hotel_id || undefined } }).catch(() => {});
  };
  const confirmerSuppression = (v: TravelerVideo) =>
    alerte(Tauto("Supprimer cette vidéo"), Tauto("Voulez-vous vraiment supprimer cette vidéo de votre profil ?"), [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Supprimer"), style: "destructive", onPress: () => supprimer.mutate(v.id) },
    ]);

  const entete = (
    <View>
      {/* 1. Couverture */}
      <View style={styles.cover}>
        {t.coverUrl ? <Image source={{ uri: t.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} />
        {proprietaire ? (
          <Pressable onPress={() => photo.mutate("cover")} disabled={photo.isPending} style={styles.boutonCouverture} accessibilityLabel={Tauto("Modifier la photo de couverture")}>
            {photo.isPending && photo.variables === "cover" ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="photo-camera" size={16} color={colors.white} />}
            <Text style={styles.boutonCouvertureTxt}><Tr>{"Couverture"}</Tr></Text>
          </Pressable>
        ) : null}
      </View>

      {/* 2. Identité */}
      <View style={styles.head}>
        <View>
          {/* Avatar : avatar_url uniquement, jamais la couverture (invariant web). */}
          <View style={styles.avatar}>
            {t.avatarUrl ? (
              <Image source={{ uri: t.avatarUrl }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            ) : (
              <Text style={styles.avatarText}>{(t.prenom || nom || "V").charAt(0).toUpperCase()}</Text>
            )}
          </View>
          {proprietaire ? (
            <Pressable onPress={() => photo.mutate("avatar")} disabled={photo.isPending} style={styles.boutonAvatar} accessibilityLabel={Tauto("Modifier la photo de profil")}>
              {photo.isPending && photo.variables === "avatar" ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="photo-camera" size={15} color={colors.white} />}
            </Pressable>
          ) : null}
          {/* Badge certifié sous la photo, alimenté par la base (is_certified). */}
          {t.isCertified ? (
            <View style={styles.certifie} accessibilityLabel={Tauto("Profil certifié voyageur OTELIX")}>
              <Icon name="verified" size={24} color={VERT} />
            </View>
          ) : null}
        </View>
        <Text style={styles.nom}>{nom}</Text>
        {t.missWe?.titre ? <Text style={styles.titreMiss}>{t.missWe.titre}</Text> : null}
        {t.estCreateur ? <Text style={styles.titreMiss}><Tr>{"Créateur"}</Tr></Text> : null}
        <View style={styles.badges}>
          <View style={styles.badgeMode}>
            <Icon name="luggage" size={12} color={colors.otelixRed} />
            <Text style={styles.badgeModeTxt}>{t.modeVoyage || "Vacances"}</Text>
          </View>
        </View>
        {lieu || t.memberSince ? (
          <Text style={styles.muted}>
            {lieu}
            {lieu && t.memberSince ? " · " : ""}
            {t.memberSince ? `${Tauto("Membre depuis")} ${moisAnnee(t.memberSince)}` : ""}
          </Text>
        ) : null}
      </View>

      {/* Compteurs : Séjours · Vidéos · Likes · Abonnements · Fans (ordre du site) */}
      <View style={styles.stats}>
        <Stat valeur={nombre(t.nbSejours)} label="Séjours" />
        <Stat valeur={nombre(videos.length)} label="Vidéos" />
        <Stat valeur={nombre(t.totalLikes)} label="Likes" />
        <Stat valeur={nombre(t.followingCount ?? 0)} label="Abonnements" onPress={proprietaire ? () => setSocial("abonnements") : undefined} />
        <Stat valeur={nombre(abonnement.totalSubscribers || t.followersCount)} label="Fans" onPress={proprietaire ? () => setSocial("fans") : undefined} />
      </View>

      {/* Boutons d'action */}
      {proprietaire ? (
        <View style={styles.boutons}>
          <BoutonCarre label="À PROPOS" onPress={() => setAPropos(true)} />
          {t.missWe ? <BoutonCarre label="STATISTIQUES" icone="leaderboard" couleur={colors.hospitalityGold} onPress={() => router.push("/miss-statistiques")} /> : null}
          {t.estCreateur ? <BoutonCarre label="MON ESPACE" icone="space-dashboard" couleur="#FF4D55" onPress={() => router.push("/createur")} /> : null}
          <Pressable onPress={() => router.push("/compte")} style={({ pressed }) => [styles.engrenage, pressed && styles.appui]} accessibilityLabel={Tauto("Paramètres et modification du profil")}>
            <Icon name="settings" size={20} color={colors.white} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.boutons}>
          <BoutonCarre label="À PROPOS" onPress={() => setAPropos(true)} />
          {userId && userId !== t.id ? (
            <Button
              label={abonnement.isSubscribed ? "ABONNÉ" : "S’ABONNER"}
              icon={abonnement.isSubscribed ? "check" : "person-add"}
              variant={abonnement.isSubscribed ? "secondary" : "primary"}
              loading={abonnement.isPending}
              onPress={abonnement.toggle}
              style={{ flex: 1 }}
            />
          ) : null}
          <Button label="PARTAGER" icon="share" onPress={partager} style={{ flex: 1 }} />
        </View>
      )}

      {/* 3. Actions rapides du propriétaire (Taxi et Majordome masqués sur le site : SHOW_TAXI_MAJORDOME = false) */}
      {proprietaire ? (
        <View style={styles.actions}>
          <View style={styles.grille}>
            <Action icone="calendar-month" couleur="#E5000A" label="Réserver" onPress={() => router.push("/hotels")} />
            <Action icone="payments" couleur="#34d399" label="Dépenses" onPress={() => router.push("/depenses")} />
            <Action icone="hotel-class" couleur="#f59e0b" label="Mes Séjours" onPress={() => router.push("/carnet")} />
            <Action icone="storefront" couleur="#f43f5e" label="Storiz" onPress={() => Linking.openURL("https://www.storiz.ci/").catch(() => {})} />
            <Action icone="card-giftcard" couleur="#10b981" label="Cadeaux" pastille={cadeaux.total} onPress={() => router.push("/cadeaux")} />
            <Action image={require("../../../assets/images/misswe-logo.jpg")} label="Miss Wê" brut onPress={() => Linking.openURL("https://www.misswe.ci/").catch(() => {})} />
          </View>
          {cadeaux.total > 0 ? (
            <Pressable onPress={() => router.push("/cadeaux")} style={styles.bandeau}>
              <View style={styles.bandeauIcone}><Icon name="redeem" size={20} color={colors.white} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.bandeauTitre}>
                  {cadeaux.total > 1 ? `${cadeaux.total} ${Tauto("nouveaux cadeaux pour vous !")}` : Tauto("Un nouveau cadeau pour vous !")}
                </Text>
                <Text style={styles.bandeauTexte}>
                  {Tauto(cadeaux.pointRouge ? "Grattez pour recevoir votre cadeau" : "Touchez pour utiliser votre cadeau")}
                </Text>
              </View>
              <Icon name="chevron-right" size={22} color="#E5000A" />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* 4. Hôtels & partenaires recommandés */}
      {recommandations.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recos}>
          {recommandations.map((r) => {
            const suivi = favoris.data?.has(r.id) ?? false;
            return (
              <Pressable key={r.id} onPress={() => ouvrirReco(r)} style={styles.reco}>
                <Pressable onPress={() => setMasques((m) => [...m, r.id])} hitSlop={8} style={styles.recoFermer} accessibilityLabel={Tauto("Masquer")}>
                  <Icon name="close" size={14} color={colors.white50} />
                </Pressable>
                <View>
                  <View style={styles.recoLogo}>
                    {r.logo_url ? (
                      <Image source={{ uri: r.logo_url }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
                    ) : (
                      <Text style={styles.recoInitiale}>{r.nom.charAt(0)}</Text>
                    )}
                  </View>
                  <View style={styles.recoCertifie}><Icon name="verified" size={16} color={VERT} /></View>
                </View>
                <Text style={styles.recoNom} numberOfLines={2}>{r.nom}</Text>
                <Text style={styles.recoType} numberOfLines={1}>{Tauto(r.type)}</Text>
                <Pressable
                  onPress={() => (userId ? suivre.mutate(r) : router.push("/connexion"))}
                  style={[styles.recoBouton, suivi && styles.recoBoutonSuivi]}
                >
                  <Text style={[styles.recoBoutonTxt, suivi && { color: colors.white85 }]}>{Tauto(suivi ? "ABONNÉ" : "S'ABONNER")}</Text>
                </Pressable>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Onglets (l'onglet Séjours est propre à l'appli et conservé) */}
      <View style={styles.onglets}>
        <OngletBtn actif={onglet === "videos"} label={`${Tauto("Vidéos")} (${videos.length})`} onPress={() => setOnglet("videos")} />
        <OngletBtn actif={onglet === "hotels"} label={`${Tauto("Séjours")} (${t.visitedHotels.length})`} onPress={() => setOnglet("hotels")} />
      </View>

      {/* 5. Filtre par période + tri (GalleryDateFilter du site) */}
      {onglet === "videos" && videos.length > 0 ? (
        <FiltreGalerie
          valeur={filtre}
          total={videos.length}
          affiches={galerie.length}
          onChange={(f) => {
            setFiltre(f);
            setVisibles(PAGE);
          }}
        />
      ) : null}
    </View>
  );

  const pied =
    onglet === "videos" ? (
      <View style={{ gap: 12, paddingHorizontal: 16, marginTop: 8 }}>
        {visibles < galerie.length ? (
          <Button label={`${Tauto("Voir plus de vidéos")} (${galerie.length - visibles})`} variant="secondary" onPress={() => setVisibles((n) => n + PAGE)} />
        ) : null}
        {proprietaire && caches.length > 0 ? (
          <VideosMasquees videos={caches} onRepublier={(id) => republier.mutate(id)} enCours={republier.isPending ? republier.variables : null} />
        ) : null}
      </View>
    ) : null;

  const basListe = (dansOnglet ? TAB_BAR_HEIGHT : 0) + insets.bottom + 32;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {onglet === "videos" ? (
        <FlatList
          key="videos"
          data={galerie.slice(0, visibles)}
          numColumns={3}
          keyExtractor={(v) => v.id}
          ListHeaderComponent={entete}
          ListFooterComponent={pied ?? undefined}
          columnWrapperStyle={{ gap: 4, paddingHorizontal: 16 }}
          contentContainerStyle={{ gap: 4, paddingBottom: basListe }}
          refreshControl={<RefreshControl refreshing={profil.isRefetching} onRefresh={() => { profil.refetch(); recos.refetch(); }} tintColor={colors.white} />}
          ListEmptyComponent={
            videos.length > 0 ? (
              <View style={styles.videVue}>
                <Icon name="event-busy" size={36} color={colors.white20} />
                <Text style={styles.muted}><Tr>{"Aucune vidéo sur cette période."}</Tr></Text>
                <Button label="Voir toutes les vidéos" variant="secondary" onPress={() => setFiltre(FILTRE_DEFAUT)} />
              </View>
            ) : (
              <Text style={[styles.muted, styles.vide]}>
                <Tr>{"Aucune vidéo publiée pour le moment. Les vidéos partagées par ce voyageur apparaîtront ici."}</Tr>
              </Text>
            )
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => ouvrirVideo(item)} style={[styles.tuile, { width: cote, height: cote * 1.6 }]} accessibilityLabel={item.caption || Tauto("Vidéo")}>
              {item.hotel_cover ? <Image source={{ uri: item.hotel_cover }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              <View style={styles.tuileVoile} />
              <Icon name="play-arrow" size={30} color={colors.white85} />
              {item.hotel_nom ? (
                <Pressable
                  style={styles.tuileHotel}
                  disabled={!item.hotel_id}
                  onPress={() => item.hotel_id && router.push(`/hotels/${item.hotel_id}`)}
                >
                  <Icon name="hotel" size={10} color={colors.hospitalityGold} />
                  <Text numberOfLines={1} style={styles.tuileHotelTxt}>{item.hotel_nom}</Text>
                </Pressable>
              ) : null}
              {proprietaire ? (
                <Pressable
                  onPress={() => confirmerSuppression(item)}
                  disabled={supprimer.isPending}
                  style={styles.tuileSupprimer}
                  accessibilityLabel={Tauto("Supprimer cette vidéo")}
                  hitSlop={6}
                >
                  {supprimer.isPending && supprimer.variables === item.id ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="delete" size={15} color={colors.white} />}
                </Pressable>
              ) : null}
              <View style={styles.tuileBas}>
                {item.caption ? <Text numberOfLines={2} style={styles.tuileLegende}>{item.caption}</Text> : null}
                <View style={styles.tuileCompteurs}>
                  <View style={styles.compteur}>
                    <Icon name="favorite" size={11} color={colors.otelixRed} />
                    <Text style={styles.tuileTxt}>{nombre(item.likes ?? 0)}</Text>
                  </View>
                  <View style={styles.compteur}>
                    <Icon name="play-arrow" size={13} color={colors.hospitalityGold} />
                    <Text style={styles.tuileTxt}>{(item.views ?? 0) >= 1000 ? `${((item.views ?? 0) / 1000).toFixed(1)}k` : item.views ?? 0}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          key="hotels"
          data={t.visitedHotels}
          keyExtractor={(h) => h.id}
          ListHeaderComponent={entete}
          contentContainerStyle={{ gap: 10, paddingBottom: basListe }}
          ListEmptyComponent={<Text style={[styles.muted, styles.vide]}><Tr>{"Aucun séjour public pour le moment."}</Tr></Text>}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(`/hotels/${item.id}`)} style={styles.hotel}>
              <View style={styles.hotelImg}>
                {item.cover_url ? <Image source={{ uri: item.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={26} color={colors.white20} />}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.hotelNom} numberOfLines={1}>{item.nom}</Text>
                <Text style={styles.muted} numberOfLines={1}>{[item.ville, item.pays].filter(Boolean).join(", ")}</Text>
                {item.etoiles ? <Stars count={item.etoiles} /> : null}
              </View>
              <Icon name="chevron-right" size={22} color={colors.white50} />
            </Pressable>
          )}
        />
      )}

      <BarreHaut
        dansOnglet={dansOnglet}
        bascule={estVraiProprietaire ? { proprietaire, onPress: () => setForcerVue(!proprietaire) } : undefined}
        onPartager={partager}
        onMenu={dansOnglet && estVraiProprietaire ? () => setMenu(true) : undefined}
      />

      <VideoPlayerModal uri={lecture?.video_url ?? null} caption={lecture?.caption} onClose={() => setLecture(null)} />

      {/* À propos du voyageur (modale du site) */}
      <Sheet visible={aPropos} onClose={() => setAPropos(false)} title={Tauto("À propos du voyageur")} icon="badge">
        <Ligne libelle="Mode de voyage favori" valeur={t.modeVoyage || "Vacances"} />
        <Ligne libelle="Séjours effectués" valeur={`${t.nbSejours} ${Tauto("séjour(s)")}`} couleur={colors.hospitalityGold} />
        {t.memberSince ? <Ligne libelle="Membre depuis" valeur={moisAnnee(t.memberSince)} /> : null}
        {t.bio ? (
          <View style={styles.ligne}>
            <Text style={styles.ligneLibelle}><Tr>{"Biographie"}</Tr></Text>
            <Text style={styles.bio}>{t.bio}</Text>
          </View>
        ) : null}
        <Button
          label="Signaler"
          icon="flag"
          variant="secondary"
          onPress={() => {
            setAPropos(false);
            setSignalement(true);
          }}
        />
        <Button label="Fermer" variant="ghost" onPress={() => setAPropos(false)} />
      </Sheet>

      {estVraiProprietaire ? (
        <SocialListsSheet visible={social !== null} onglet={social ?? "fans"} onOnglet={setSocial} onClose={() => setSocial(null)} />
      ) : null}
      <SignalementSheet visible={signalement} onClose={() => setSignalement(false)} profileId={t.id} />
      {dansOnglet ? <MenuProfil visible={menu} onClose={() => setMenu(false)} /> : null}
    </View>
  );
}

/* ───────────────────────────── Éléments ───────────────────────────── */

function BarreHaut({
  dansOnglet,
  bascule,
  onPartager,
  onMenu,
}: {
  dansOnglet: boolean;
  bascule?: { proprietaire: boolean; onPress: () => void };
  onPartager?: () => void;
  onMenu?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  return (
    <View style={[styles.barre, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
      {dansOnglet ? (
        <View />
      ) : (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={styles.rond} accessibilityLabel={Tauto("Retour")}>
          <Icon name="arrow-back" size={20} color={colors.white} />
        </Pressable>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {bascule ? (
          <Pressable
            onPress={bascule.onPress}
            style={[styles.bascule, bascule.proprietaire && styles.basculeActive]}
            accessibilityLabel={Tauto("Basculer entre la vue propriétaire et la vue visiteur")}
          >
            <Icon name={bascule.proprietaire ? "manage-accounts" : "visibility"} size={14} color={colors.white} />
            <Text style={styles.basculeTxt}>{Tauto(bascule.proprietaire ? "Vue Propriétaire" : "Vue Visiteur")}</Text>
          </Pressable>
        ) : null}
        {onPartager ? (
          <Pressable onPress={onPartager} style={styles.rond} accessibilityLabel={Tauto("Partager ce profil")}>
            <Icon name="share" size={18} color={colors.white} />
          </Pressable>
        ) : null}
        {onMenu ? (
          <Pressable onPress={onMenu} style={styles.rond} accessibilityLabel={Tauto("Menu")}>
            <Icon name="menu" size={20} color={colors.white} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Stat({ valeur, label, onPress }: { valeur: string; label: string; onPress?: () => void }) {
  return (
    <Pressable style={styles.stat} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={[styles.statLabel, onPress && { textDecorationLine: "underline" }]} numberOfLines={1} adjustsFontSizeToFit><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

function BoutonCarre({ label, icone, couleur, onPress }: { label: string; icone?: IconName; couleur?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.carre, couleur ? { borderColor: `${couleur}66`, backgroundColor: `${couleur}10` } : null, pressed && styles.appui]}>
      {icone ? <Icon name={icone} size={16} color={couleur ?? colors.white} /> : null}
      <Text style={styles.carreTxt} numberOfLines={1} adjustsFontSizeToFit><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

function Action({
  icone,
  image,
  couleur,
  label,
  pastille = 0,
  brut = false,
  onPress,
}: {
  icone?: IconName;
  image?: number;
  couleur?: string;
  label: string;
  pastille?: number;
  brut?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.action}>
      <View style={[styles.actionRond, image ? { overflow: "hidden" } : null]}>
        {image ? <Image source={image} style={{ width: "100%", height: "100%", transform: [{ scale: 1.1 }] }} contentFit="cover" /> : null}
        {icone ? <Icon name={icone} size={22} color={couleur ?? colors.white} /> : null}
        {pastille > 0 ? (
          <View style={styles.actionPastille}>
            <Text style={styles.actionPastilleTxt}>{pastille > 9 ? "9+" : pastille}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.actionTxt} numberOfLines={1}>{brut ? label : <Tr>{label}</Tr>}</Text>
    </Pressable>
  );
}

function OngletBtn({ actif, label, onPress }: { actif: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.onglet, actif && styles.ongletActif]} accessibilityRole="tab" accessibilityState={{ selected: actif }}>
      <Text style={[styles.ongletTxt, actif && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

function Ligne({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={[styles.ligne, { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}>
      <Text style={styles.ligneLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.ligneValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

function FiltreGalerie({ valeur, total, affiches, onChange }: { valeur: Filtre; total: number; affiches: number; onChange: (f: Filtre) => void }) {
  const { Tauto } = useT();
  const presets: { cle: Preset; libelle: string }[] = [
    { cle: "all", libelle: "Toutes" },
    { cle: "7d", libelle: "7 jours" },
    { cle: "30d", libelle: "30 jours" },
    { cle: "year", libelle: "Cette année" },
    { cle: "custom", libelle: "Période" },
  ];
  const filtre = valeur.preset !== "all";
  return (
    <View style={styles.filtre}>
      <View style={styles.filtreHaut}>
        <Text style={styles.muted}>
          {filtre
            ? `${affiches} ${Tauto("sur")} ${total} ${Tauto("vidéos")}`
            : `${total} ${Tauto(total > 1 ? "vidéos publiées" : "vidéo publiée")}`}
        </Text>
        <Pressable onPress={() => onChange({ ...valeur, sort: valeur.sort === "recent" ? "oldest" : "recent" })} style={styles.tri}>
          <Icon name="swap-vert" size={16} color={colors.white70} />
          <Text style={styles.triTxt}>{Tauto(valeur.sort === "recent" ? "Plus récentes" : "Plus anciennes")}</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {presets.map((p) => (
          <Pressable key={p.cle} onPress={() => onChange({ ...valeur, preset: p.cle })} style={[styles.puce, valeur.preset === p.cle && styles.puceActive]}>
            <Text style={[styles.puceTxt, valeur.preset === p.cle && { color: colors.white }]}>{Tauto(p.libelle)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {valeur.preset === "custom" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field label={Tauto("Du")} value={valeur.from} onChangeText={(v) => onChange({ ...valeur, from: v.trim() })} placeholder="AAAA-MM-JJ" keyboardType="numbers-and-punctuation" maxLength={10} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={Tauto("Au")} value={valeur.to} onChangeText={(v) => onChange({ ...valeur, to: v.trim() })} placeholder="AAAA-MM-JJ" keyboardType="numbers-and-punctuation" maxLength={10} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const RAISONS: Record<string, string> = {
  auteur: "Retirée par vous",
  signalements: "Masquée après plusieurs signalements",
  moderation: "Masquée par la modération",
  hotel: "Retirée par l'hôtel",
  partenaire: "Retirée par le partenaire",
};

/** Vidéos masquées, visibles par le propriétaire seul (HiddenVideosSection du site). */
function VideosMasquees({ videos, onRepublier, enCours }: { videos: TravelerHiddenVideo[]; onRepublier: (id: string) => void; enCours: string | null | undefined }) {
  const { Tauto } = useT();
  const [ouvert, setOuvert] = useState(false);
  return (
    <View style={styles.masquees}>
      <Pressable onPress={() => setOuvert((o) => !o)} style={styles.masqueesHaut}>
        <Icon name="visibility-off" size={18} color={colors.white70} />
        <Text style={[styles.ligneLibelle, { flex: 1 }]}>{Tauto("Vidéos masquées")} ({videos.length})</Text>
        <Icon name={ouvert ? "expand-less" : "expand-more"} size={22} color={colors.white50} />
      </Pressable>
      {ouvert
        ? videos.map((v) => {
            const raison = RAISONS[v.status_reason ?? ""] ?? (v.canRestore ? "Masquée" : "Masquée à la suite d'un signalement");
            return (
              <View key={v.id} style={styles.masquee}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.ligneValeur} numberOfLines={2}>{v.caption || v.hotel_nom || Tauto("Vidéo")}</Text>
                  <Text style={styles.muted}>{Tauto(raison)}</Text>
                </View>
                {v.canRestore ? (
                  <Button label="Republier" icon="restore" variant="secondary" loading={enCours === v.id} onPress={() => onRepublier(v.id)} />
                ) : null}
              </View>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingBottom: 6 },
  rond: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.7)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  bascule: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 40, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.7)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  basculeActive: { backgroundColor: "rgba(255,255,255,0.2)", borderColor: "rgba(255,255,255,0.4)" },
  basculeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  cover: { height: 220, backgroundColor: colors.card },
  boutonCouverture: { position: "absolute", right: 16, bottom: 14, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.8)", borderWidth: 1, borderColor: "rgba(255,255,255,0.3)" },
  boutonCouvertureTxt: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  head: { alignItems: "center", marginTop: -50, gap: 6, paddingHorizontal: 20 },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: colors.background, backgroundColor: "#161824", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 36 },
  boutonAvatar: { position: "absolute", right: 0, bottom: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.85)", borderWidth: 1, borderColor: "rgba(255,255,255,0.4)", alignItems: "center", justifyContent: "center" },
  certifie: { position: "absolute", bottom: -10, alignSelf: "center", backgroundColor: colors.black, borderRadius: 999, padding: 1 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, textAlign: "center", textTransform: "uppercase", marginTop: 10 },
  titreMiss: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, textAlign: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center", alignItems: "center" },
  badgeMode: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  badgeModeTxt: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 11, textTransform: "capitalize" },
  badge: { fontFamily: fonts.interBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden", textTransform: "uppercase" },
  bio: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  muted: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
  stats: { flexDirection: "row", marginHorizontal: 16, marginTop: 18, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white10 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 12, paddingHorizontal: 2 },
  statValue: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  statLabel: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.4 },
  boutons: { flexDirection: "row", gap: 8, paddingHorizontal: 16, marginTop: 14, alignItems: "center" },
  carre: { flex: 1, height: 42, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8 },
  appui: { backgroundColor: "rgba(255,255,255,0.08)", transform: [{ scale: 0.97 }] },
  carreTxt: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textTransform: "uppercase" },
  engrenage: { width: 42, height: 42, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  actions: { marginHorizontal: 16, marginTop: 18, padding: 12, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.025)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", gap: 12 },
  grille: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  action: { width: "25%", alignItems: "center", gap: 6 },
  actionRond: { width: 50, height: 50, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", alignItems: "center", justifyContent: "center" },
  actionPastille: { position: "absolute", top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: "#E5000A", borderWidth: 2, borderColor: colors.background, alignItems: "center", justifyContent: "center" },
  actionPastilleTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  actionTxt: { color: colors.white85, fontFamily: fonts.syneBold, fontSize: 11 },
  bandeau: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.white },
  bandeauIcone: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#E5000A", alignItems: "center", justifyContent: "center" },
  bandeauTitre: { color: "#12131D", fontFamily: fonts.syneBold, fontSize: 14 },
  bandeauTexte: { color: "#E5000A", fontFamily: fonts.interBold, fontSize: 12 },
  recos: { gap: 12, paddingHorizontal: 16, paddingVertical: 16 },
  reco: { width: 150, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", alignItems: "center", gap: 4 },
  recoFermer: { position: "absolute", top: 6, right: 6, zIndex: 2 },
  recoLogo: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.white, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", overflow: "hidden", alignItems: "center", justifyContent: "center", padding: 4, marginTop: 4 },
  recoInitiale: { color: "#11131E", fontFamily: fonts.syneBold, fontSize: 18 },
  recoCertifie: { position: "absolute", bottom: -6, alignSelf: "center", backgroundColor: colors.black, borderRadius: 999 },
  recoNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textAlign: "center", textTransform: "uppercase", minHeight: 30, marginTop: 8 },
  recoType: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  recoBouton: { alignSelf: "stretch", marginTop: 6, paddingVertical: 7, borderRadius: 8, backgroundColor: "#E5000A", borderWidth: 1, borderColor: "#E5000A", alignItems: "center" },
  recoBoutonSuivi: { backgroundColor: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.15)" },
  recoBoutonTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5 },
  onglets: { flexDirection: "row", marginTop: 8, marginBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  onglet: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent" },
  ongletActif: { borderBottomColor: colors.otelixRed },
  ongletTxt: { color: colors.white50, fontFamily: fonts.syneBold, fontSize: 14 },
  filtre: { paddingHorizontal: 16, gap: 10, marginBottom: 12 },
  filtreHaut: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tri: { flexDirection: "row", alignItems: "center", gap: 4 },
  triTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  puce: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  vide: { textAlign: "center", paddingHorizontal: 32, marginTop: 24 },
  videVue: { alignItems: "center", gap: 10, paddingHorizontal: 32, marginTop: 16 },
  tuile: { borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  tuileVoile: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.3)" },
  tuileHotel: { position: "absolute", top: 6, left: 6, right: 30, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: "rgba(0,0,0,0.75)" },
  tuileHotelTxt: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 9, flexShrink: 1 },
  tuileSupprimer: { position: "absolute", top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.8)", alignItems: "center", justifyContent: "center" },
  tuileBas: { position: "absolute", left: 6, right: 6, bottom: 6, gap: 3 },
  tuileLegende: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 10 },
  tuileCompteurs: { flexDirection: "row", justifyContent: "space-between" },
  compteur: { flexDirection: "row", alignItems: "center", gap: 2 },
  tuileTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  hotel: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 16, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  hotelImg: { width: 64, height: 64, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  hotelNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  ligne: { padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white10, gap: 4 },
  ligneLibelle: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 12 },
  ligneValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, textTransform: "capitalize" },
  masquees: { borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(255,255,255,0.02)", padding: 12, gap: 10 },
  masqueesHaut: { flexDirection: "row", alignItems: "center", gap: 8 },
  masquee: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.white08 },
});
