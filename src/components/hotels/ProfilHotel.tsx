import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BadgeEtablissement, iconeMaterial } from "@/components/hotels/BadgeEtablissement";
import { CarteLocalisation } from "@/components/hotels/CarteLocalisation";
import { ParametresHotelSheet, SocialHotelSheet, type OngletSocialHotel } from "@/components/hotels/FenetresProprietaire";
import { LecteurVideosHotel } from "@/components/hotels/LecteurVideosHotel";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useClocheHotel } from "@/hooks/cloche-hotel";
import { useInfosPro } from "@/hooks/pro";
import {
  envoyerPhotoProfilHotel,
  useBasculerFavoriCarte,
  useRecommandations,
  useVideosProfilHotel,
  type CarteRecommandation,
} from "@/hooks/profil-hotel";
import { useHotelDetail, useHotelStats } from "@/hooks/queries";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { alerte } from "@/lib/alerte";
import { apresFermeture } from "@/lib/apresFermeture";
import { API_URL } from "@/lib/config";
import { noterConsultation } from "@/lib/historique";
import type { HotelDetail, HotelFeedItem } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts, TAB_BAR_HEIGHT } from "@/theme";

/** HOTEL_FEATURE_META de web/lib/hotels-data.ts (icônes MaterialIcons équivalentes). */
const EQUIPEMENTS: Record<string, { icone: IconName; libelle: string }> = {
  spa: { icone: "spa", libelle: "Spa & Bien-être" },
  pool: { icone: "pool", libelle: "Piscine" },
  restaurant: { icone: "restaurant", libelle: "Restaurant" },
  gym: { icone: "fitness-center", libelle: "Fitness center" },
  conference: { icone: "meeting-room", libelle: "Salles de conférence" },
  parking: { icone: "local-parking", libelle: "Parking privé" },
  bar: { icone: "local-bar", libelle: "Bar & Lounge" },
  airport: { icone: "airport-shuttle", libelle: "Navette aéroport" },
  kids: { icone: "child-care", libelle: "Club enfants" },
  laundry: { icone: "local-laundry-service", libelle: "Blanchisserie" },
};
const PREFIXE_PERSO = "custom:";
const equipement = (cle: string) =>
  EQUIPEMENTS[cle] ?? { icone: "check-circle" as IconName, libelle: cle.startsWith(PREFIXE_PERSO) ? cle.slice(PREFIXE_PERSO.length) : cle };

const ROUGE = "#e50914";
const vuesCourtes = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));

/**
 * Fiche d'un établissement — reproduction de web/app/hotels/[id]/page.tsx :
 * bannière, avatar + nom + étoiles + lieu + type, compteurs (Vidéos, Likes,
 * Abonnements, Fans), boutons visiteur (À PROPOS, RÉSERVEZ, S'ABONNER,
 * partage) ou propriétaire (À PROPOS, MON ESPACE, live, 🔔, ⚙), carrousel
 * partenaires & recommandations, grille des vidéos et lecteur vertical.
 * `dansOnglet` : onglet Profil d'un compte hôtel (pas de retour, bouton ☰
 * vers le menu du compte), comme « Mon profil » d'un hôtel sur le site.
 */
export function ProfilHotel({ id, dansOnglet = false }: { id: string; dansOnglet?: boolean }) {
  const { T, Tauto } = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const { userId, role } = useAuth();
  const infos = useInfosPro();
  const { data: hotel, isLoading, isError, refetch } = useHotelDetail(id);
  const hotelId = hotel?.id;
  const { data: stats } = useHotelStats(hotelId);
  const videosQ = useVideosProfilHotel(hotel);
  const abonnement = useFeedSubscription({ hotelId });

  // Mode propriétaire : l'hôtel du compte connecté, ou un superadmin (comme le site).
  const roleReel = infos.data?.role ?? role;
  const estProprietaire = Boolean(userId && hotelId && (roleReel === "superadmin" || roleReel === "super_admin" || infos.data?.hotelId === hotelId));
  const [vueForcee, setVueForcee] = useState<boolean | null>(null);
  const proprietaire = vueForcee ?? estProprietaire;

  const reco = useRecommandations(hotelId);
  const basculerCarte = useBasculerFavoriCarte(hotelId);
  const [masquees, setMasquees] = useState<string[]>([]);
  // Les notifications de l'hôtel sont regroupées dans la cloche des onglets.
  const cloche = useClocheHotel();

  const [aPropos, setAPropos] = useState(false);
  const [parametres, setParametres] = useState(false);
  const [social, setSocial] = useState<OngletSocialHotel | null>(null);
  const [lecture, setLecture] = useState<number | null>(null);
  const [couverture, setCouverture] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState<"cover" | "logo" | null>(null);

  // Historique local des établissements consultés (onglet Historique des favoris).
  useEffect(() => {
    if (!hotel?.id) return;
    const tarifs = (hotel.chambres ?? []).map((c) => c.tarif_nuit ?? 0).filter((t) => t > 0);
    noterConsultation({
      hotelId: hotel.id,
      nom: hotel.nom,
      ville: hotel.ville,
      pays: hotel.pays,
      coverUrl: hotel.cover_url ?? hotel.gallery?.[0] ?? null,
      etoiles: hotel.etoiles,
      minTarif: tarifs.length > 0 ? Math.min(...tarifs) : null,
    });
  }, [hotel]);

  const videos = useMemo(() => videosQ.data?.videos ?? [], [videosQ.data]);
  const itemsLecteur: HotelFeedItem[] = useMemo(() => {
    if (!hotel) return [];
    const tarifs = (hotel.chambres ?? []).map((c) => c.tarif_nuit || 0).filter((p) => p > 0);
    return videos.map((v, idx) => ({
      id: v.id,
      videoId: v.id.startsWith("vid_") ? null : v.id,
      hotelId: hotel.id,
      nom: hotel.nom,
      ville: hotel.ville,
      pays: hotel.pays,
      logoUrl: logo || hotel.logo_url,
      coverUrl: couverture || hotel.cover_url,
      description: v.caption || hotel.description || null,
      etoiles: hotel.etoiles,
      features: hotel.features || [],
      chambres: (hotel.chambres ?? []).map((c) => ({ id: c.id, type: c.type, tarifNuit: c.tarif_nuit || 0, capacite: c.capacite || 2, photoUrl: c.photo_url })),
      videoUrl: v.url,
      minTarif: tarifs.length ? Math.min(...tarifs) : null,
      videoIndex: idx,
      authorType: "hotel",
      authorId: hotel.id,
      authorLink: `/hotels/${hotel.id}`,
      authorHandle: hotel.nom.toLowerCase().replace(/\s+/g, ""),
      authorAvatarUrl: logo || hotel.logo_url,
      partnerId: null,
      partnerLien: null,
    }));
  }, [hotel, videos, logo, couverture]);

  if (isLoading) return <Loading />;
  if (isError || !hotel) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader />
        <Message icon="hotel" title="Établissement introuvable" actionLabel="Réessayer" onAction={() => refetch()} />
      </View>
    );
  }

  const banniere = couverture || hotel.cover_url || hotel.chambres?.[0]?.photo_url || null;
  const image = logo || hotel.logo_url;
  const etoiles = hotel.etoiles || 3;
  const peutFaireLive = hotel.statut === "actif" && ["privilege", "prestige"].includes(hotel.plan ?? "");
  // Visiteur : hôtels d'abord ; propriétaire : partenaires d'abord (comme le site).
  const cartes = (proprietaire ? [...(reco.data?.partenaires ?? []), ...(reco.data?.hotels ?? [])] : [...(reco.data?.hotels ?? []), ...(reco.data?.partenaires ?? [])])
    .filter((c) => !masquees.includes(c.id));
  const tuile = (width - 32 - 12) / 3;

  const partager = () => Share.share({ message: `Découvrez ${hotel.nom} sur OTELIX\n${API_URL}/hotels/${hotel.id}` }).catch(() => {});

  const actionsHaut = (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {estProprietaire ? (
              <Pressable onPress={() => setVueForcee(!proprietaire)} style={[styles.vue, proprietaire && styles.vueActive]} accessibilityLabel={T("Basculer entre la vue propriétaire et la vue visiteur")}>
                <Icon name={proprietaire ? "manage-accounts" : "visibility"} size={14} color={proprietaire ? colors.white : colors.white70} />
                <Text style={[styles.vueTexte, !proprietaire && { color: colors.white70 }]}>{T(proprietaire ? "Vue Propriétaire" : "Vue Visiteur")}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={partager} style={styles.carreHaut} accessibilityLabel={T("Partager")}>
              <Icon name="share" size={20} />
            </Pressable>
            {/* Menu (☰) du compte hôtel : « Paramètres et compte » (contenu du
                menu ⚙ du site, HotelSettingsModal) — seul accès aux paramètres,
                dans l'onglet Profil comme sur la fiche ouverte depuis la liste. */}
            {estProprietaire ? (
              <Pressable onPress={() => setParametres(true)} style={styles.carreHaut} accessibilityLabel={T("Menu")}>
                <Icon name="menu" size={20} />
              </Pressable>
            ) : null}
          </View>
  );

  const changerPhoto = async (type: "cover" | "logo") => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { alerte("Autorisez l'accès à vos photos."); return; }
      // Couverture recadrée en bandeau (CoverCropModal du site), logo carré.
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: true, aspect: type === "cover" ? [16, 9] : [1, 1] });
      if (r.canceled || !r.assets[0]) return;
      const a = r.assets[0];
      if (type === "cover") setCouverture(a.uri); else setLogo(a.uri);
      setEnvoi(type);
      const url = await envoyerPhotoProfilHotel(hotel.id, type, a);
      if (type === "cover") setCouverture(url); else setLogo(url);
      qc.invalidateQueries({ queryKey: ["hotels", "detail", id] });
    } catch (e) {
      if (type === "cover") setCouverture(null); else setLogo(null);
      alerte("Envoi de la photo impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoi(null);
    }
  };

  const ouvrirCarte = (c: CarteRecommandation) => {
    if (!c.lien) return;
    if (/^https?:\/\//.test(c.lien)) Linking.openURL(c.lien).catch(() => {});
    else if (c.lien.startsWith("/hotels/") || c.lien.startsWith("/partenaires/")) router.push(c.lien as never);
    else if (c.lien.startsWith("/")) Linking.openURL(`${API_URL}${c.lien}`).catch(() => {});
    else Linking.openURL(`https://${c.lien}`).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#090a0f" }}>
      {dansOnglet ? null : <ScreenHeader transparent right={actionsHaut} />}
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 + (dansOnglet ? TAB_BAR_HEIGHT : 0) }}>

        {/* 1. Bannière */}
        <View style={styles.banniere}>
          {banniere ? <Image source={{ uri: banniere }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <LinearGradient colors={["rgba(0,0,0,0.5)", "rgba(0,0,0,0.25)", "#090a0f"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
          {proprietaire ? (
            <Pressable onPress={() => changerPhoto("cover")} disabled={envoi === "cover"} style={styles.cameraCouverture} accessibilityLabel={T("Modifier la photo de couverture")}>
              {envoi === "cover" ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="photo-camera" size={18} />}
            </Pressable>
          ) : null}
        </View>

        <View style={styles.contenu}>
          {/* 2. En-tête : avatar + nom + étoiles + lieu + type */}
          <View style={styles.entete}>
            <View>
              <View style={styles.avatar}>
                {image ? (
                  <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
                ) : (
                  <View style={styles.avatarVide}><Text style={styles.avatarLettre}>{hotel.nom.charAt(0).toUpperCase()}</Text></View>
                )}
              </View>
              {proprietaire ? (
                <Pressable onPress={() => changerPhoto("logo")} disabled={envoi === "logo"} style={styles.cameraLogo} accessibilityLabel={T("Modifier le logo / photo de profil")}>
                  {envoi === "logo" ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="photo-camera" size={14} />}
                </Pressable>
              ) : null}
              <View style={styles.certifie}>
                <Icon name="verified" size={24} color="#22c55e" />
              </View>
            </View>
            <View style={{ flex: 1, paddingBottom: 8, gap: 2 }}>
              <View style={styles.nomLigne}>
                <Text style={styles.nom}>{hotel.nom}</Text>
                <Text style={styles.etoiles}>{"★".repeat(etoiles)}</Text>
              </View>
              <View style={styles.lieu}>
                <Icon name="location-on" size={13} color={colors.otelixRed} />
                <Text style={styles.lieuTexte} numberOfLines={1}>{hotel.ville}, {hotel.pays}</Text>
              </View>
              <View style={{ marginTop: 4 }}>
                <BadgeEtablissement type={hotel.type_etablissement} categorie={(hotel as HotelDetail & { categorie?: string | null }).categorie} />
              </View>
            </View>
          </View>

          {/* Compteurs */}
          <View style={styles.compteurs}>
            <Compteur valeur={videos.length} libelle="Vidéos" />
            <View style={styles.separateur} />
            <Compteur valeur={videosQ.data?.totalLikes ?? 0} libelle="Likes" />
            <View style={styles.separateur} />
            <Compteur valeur={stats?.abonnements ?? 0} libelle="Abonnements" onPress={proprietaire ? () => setSocial("abonnements") : undefined} />
            <View style={styles.separateur} />
            <Compteur valeur={abonnement.totalSubscribers} libelle="Fans" onPress={proprietaire ? () => setSocial("fans") : undefined} />
          </View>

          {/* Boutons d'action */}
          {proprietaire ? (
            <View style={[styles.actions, { gap: 10, alignItems: "center" }]}>
              {/* Paramètres : dans le menu ☰ en haut (même contenu, plus de bouton ⚙). */}
              <BoutonPro libelle="À propos" icone="info-outline" onPress={() => setAPropos(true)} />
              <BoutonPro libelle="Mon espace" icone="space-dashboard" onPress={() => router.push("/pro/hotel")} principal />
              {peutFaireLive ? <BoutonCarre icone="videocam" couleur="#FF4D55" onPress={() => router.push("/lives/diffuser")} libelle={T("Lancer un live")} grand /> : null}
            </View>
          ) : (
            <View style={styles.actions}>
              <BoutonTexte libelle="À PROPOS" onPress={() => setAPropos(true)} />
              <BoutonTexte libelle="RESERVEZ" onPress={() => router.push({ pathname: "/reservation", params: { hotel: hotel.id } })} />
              <BoutonTexte
                libelle={abonnement.isSubscribed ? "ABONNÉ" : "S'ABONNER"}
                onPress={abonnement.toggle}
                fond={abonnement.isSubscribed ? "rgba(255,255,255,0.2)" : undefined}
                bordure={abonnement.isSubscribed ? "rgba(255,255,255,0.3)" : undefined}
              />
              <BoutonCarre icone="share" fond={ROUGE} onPress={partager} libelle={T("PARTAGER")} />
            </View>
          )}
        </View>

        {/* 5. Partenaires & recommandations */}
        {cartes.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carrousel}>
            {cartes.map((c) => {
              const suivi = Boolean(reco.data?.favoris[c.id]);
              return (
                <Pressable key={c.id} onPress={() => ouvrirCarte(c)} style={styles.carte}>
                  <Pressable onPress={() => setMasquees((m) => [...m, c.id])} hitSlop={8} style={styles.carteFermer} accessibilityLabel={T("Masquer")}>
                    <Text style={styles.carteFermerTexte}>✕</Text>
                  </Pressable>
                  <View style={{ marginTop: 4, marginBottom: 8 }}>
                    <View style={styles.carteLogo}>
                      {c.logo_url ? (
                        <Image source={{ uri: c.logo_url }} style={{ width: "100%", height: "100%" }} contentFit="contain" />
                      ) : (
                        <View style={styles.carteLogoVide}><Text style={styles.carteLettre}>{c.nom.charAt(0)}</Text></View>
                      )}
                    </View>
                    <View style={styles.carteCertifie}><Icon name="verified" size={16} color="#22c55e" /></View>
                  </View>
                  <Text style={styles.carteNom} numberOfLines={2}>{c.nom}</Text>
                  <Text style={styles.carteType} numberOfLines={1}>{Tauto(c.type || "Partenaire")}</Text>
                  <Pressable onPress={() => basculerCarte.mutate(c)} style={styles.carteBouton}>
                    <Text style={styles.carteBoutonTexte}>{T(suivi ? "ABONNÉ" : "S'ABONNER")}</Text>
                  </Pressable>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* 6. Grille des vidéos */}
        <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
          {videos.length ? (
            <View style={styles.grille}>
              {videos.map((v, i) => (
                <Pressable key={v.id || i} onPress={() => setLecture(i)} style={[styles.tuile, { width: tuile, height: (tuile * 4) / 3 }]}>
                  {v.cover ? (
                    <Image source={{ uri: v.cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : (
                    <View style={styles.tuileVide}><Icon name="play-circle-outline" size={30} color="rgba(255,255,255,0.3)" /></View>
                  )}
                  <LinearGradient colors={["transparent", "transparent", "rgba(0,0,0,0.85)"]} style={StyleSheet.absoluteFill} />
                  <View style={styles.vues}>
                    <Icon name="play-arrow" size={13} />
                    <Text style={styles.vuesTexte}>{vuesCourtes(v.views)}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : videosQ.isLoading ? (
            <ActivityIndicator color={colors.white} style={{ marginTop: 24 }} />
          ) : (
            <View style={styles.aucune}>
              <Icon name="videocam-off" size={34} color="rgba(255,255,255,0.4)" />
              <Text style={styles.aucuneTexte}><Tr>{"Aucune vidéo publiée pour cet établissement."}</Tr></Text>
            </View>
          )}
        </View>
      </ScrollView>

      {dansOnglet ? <View style={[styles.barreOnglet, { top: insets.top + 6 }]} pointerEvents="box-none">{actionsHaut}</View> : null}
      <AProposSheet visible={aPropos} onClose={() => setAPropos(false)} hotel={hotel} />
      <LecteurVideosHotel items={itemsLecteur} depart={lecture} nom={hotel.nom} onClose={() => setLecture(null)} />
      {/* Accessible aussi en « Vue Visiteur » depuis le menu ☰ de l'onglet. */}
      {estProprietaire ? <ParametresHotelSheet visible={parametres} onClose={() => setParametres(false)} nonLues={cloche.nonLues} peutFaireLive={peutFaireLive} onNotifications={() => router.push("/notifications")} /> : null}
      {proprietaire ? (
        <>
          <SocialHotelSheet hotelId={hotel.id} onglet={social} onOnglet={setSocial} onClose={() => setSocial(null)} nbAbonnements={stats?.abonnements ?? 0} nbFans={abonnement.totalSubscribers} />
        </>
      ) : null}
    </View>
  );
}

function Compteur({ valeur, libelle, onPress }: { valeur: number; libelle: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ alignItems: "center", flex: 1 }}>
      <Text style={styles.compteurValeur}>{valeur.toLocaleString("fr-FR")}</Text>
      <Text style={styles.compteurLibelle} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function BoutonTexte({ libelle, icone, onPress, fond, bordure }: { libelle: string; icone?: IconName; onPress: () => void; fond?: string; bordure?: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.bouton, { flex: 1 }, fond ? { backgroundColor: fond } : null, bordure ? { borderColor: bordure } : null]}>
      {icone ? <Icon name={icone} size={15} color="#FF4D55" /> : null}
      <Text style={styles.boutonTexte} numberOfLines={1} adjustsFontSizeToFit><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

/** Bouton d'action du propriétaire (À propos, Mon espace) : grand, arrondi, icône + libellé. */
function BoutonPro({ libelle, icone, onPress, principal }: { libelle: string; icone: IconName; onPress: () => void; principal?: boolean }) {
  const contenu = (
    <>
      <Icon name={icone} size={18} color={colors.white} />
      <Text style={styles.proTexte} numberOfLines={1} adjustsFontSizeToFit><Tr>{libelle}</Tr></Text>
      {principal ? <Icon name="arrow-forward" size={16} color="rgba(255,255,255,0.85)" /> : null}
    </>
  );
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      {principal ? (
        <LinearGradient colors={["#FF1E27", "#B80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.pro, styles.proPrincipal]}>
          {contenu}
        </LinearGradient>
      ) : (
        <View style={[styles.pro, styles.proSecondaire]}>{contenu}</View>
      )}
    </Pressable>
  );
}

function BoutonCarre({ icone, onPress, libelle, couleur, fond, badge, grand }: { icone: IconName; onPress: () => void; libelle: string; couleur?: string; fond?: string; badge?: number; grand?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={libelle} style={[styles.bouton, styles.boutonCarre, grand && styles.carreGrand, fond ? { backgroundColor: fond, borderColor: fond } : null]}>
      <Icon name={icone} size={18} color={couleur ?? colors.white} />
      {badge ? <Text style={styles.pastille}>{badge}</Text> : null}
    </Pressable>
  );
}

/* ───────────────────────── À propos ───────────────────────── */

function AProposSheet({ visible, onClose, hotel }: { visible: boolean; onClose: () => void; hotel: HotelDetail }) {
  const { T, Tauto } = useT();
  const lat = hotel.latitude == null || hotel.latitude === "" ? NaN : Number(hotel.latitude);
  const lng = hotel.longitude == null || hotel.longitude === "" ? NaN : Number(hotel.longitude);
  const gps = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
  const sousTitre = [hotel.type_etablissement || T("Hôtel"), hotel.etoiles ? "★".repeat(hotel.etoiles) : ""].filter(Boolean).join("  ");

  return (
    <Sheet visible={visible} onClose={onClose} title={hotel.nom.toUpperCase()} subtitle={sousTitre} icon="info">
      {/* Résumé rapide */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Resume icone="apartment" titre="Catégorie" valeur={hotel.type_etablissement || T("Hôtel")} />
        <Resume icone="star" titre="Standing" valeur={hotel.etoiles ? `${hotel.etoiles} ${T("Étoiles")}` : T("Certifié")} />
        <Resume icone="place" titre="Ville" valeur={hotel.ville} />
      </View>

      <Section icone="description" titre="Présentation de l'établissement">
        <Text style={[styles.texte, styles.bloc]}>
          {hotel.description || T("Bienvenue à {nom}, établissement d'exception situé à {ville}.", { nom: hotel.nom, ville: hotel.ville })}
        </Text>
      </Section>

      {hotel.telephone || hotel.email ? (
        <Section icone="call" titre="Contacts & Réception" couleur={colors.white70}>
          <View style={{ gap: 8 }}>
            {hotel.telephone ? (
              <Contact icone="phone-in-talk" titre="Téléphone Direct" valeur={hotel.telephone} action="Appeler" onPress={() => Linking.openURL(`tel:${hotel.telephone}`)} />
            ) : null}
            {hotel.email ? (
              <Contact icone="mail" titre="Email Officiel" valeur={hotel.email} action="Écrire" rouge onPress={() => Linking.openURL(`mailto:${hotel.email}`)} />
            ) : null}
          </View>
        </Section>
      ) : null}

      {hotel.features?.length ? (
        <Section icone="room-service" titre="Équipements & Prestations">
          <View style={styles.equipements}>
            {hotel.features.map((f) => {
              const m = equipement(f);
              return (
                <View key={f} style={styles.equipement}>
                  <View style={styles.equipementIcone}><Icon name={m.icone} size={15} color={colors.white85} /></View>
                  <Text style={styles.equipementTexte} numberOfLines={1}>{Tauto(m.libelle)}</Text>
                </View>
              );
            })}
          </View>
        </Section>
      ) : null}

      <Section
        icone="location-on"
        titre="Localisation & Accès"
        droite={gps ? (
          <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`).catch(() => {})} style={styles.itineraire}>
            <Icon name="directions" size={13} color={colors.otelixRed} />
            <Text style={styles.itineraireTexte}><Tr>{"Itinéraire GPS"}</Tr></Text>
          </Pressable>
        ) : undefined}
      >
        <Text style={[styles.texte, styles.bloc, { fontFamily: fonts.interMedium, fontSize: 12 }]}>
          {[hotel.adresse, hotel.quartier, hotel.ville, hotel.pays].filter(Boolean).join(", ")}
        </Text>
        {gps ? <View style={styles.carteCadre}><CarteLocalisation lat={lat} lng={lng} hauteur={180} /></View> : null}
      </Section>

      <Pressable onPress={() => { onClose(); apresFermeture(() => router.push({ pathname: "/reservation", params: { hotel: hotel.id } })); }} style={styles.reserver}>
        <LinearGradient colors={["#FF1E27", "#B80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.reserverFond}>
          <Icon name="king-bed" size={18} />
          <Text style={styles.reserverTexte}><Tr>{"Voir les chambres & réserver"}</Tr></Text>
          <Icon name="arrow-forward" size={16} />
        </LinearGradient>
      </Pressable>
    </Sheet>
  );
}

function Resume({ icone, titre, valeur }: { icone: IconName; titre: string; valeur: string }) {
  return (
    <View style={styles.resume}>
      <View style={styles.resumeIcone}><Icon name={icone} size={16} color={colors.otelixRed} /></View>
      <Text style={styles.resumeTitre}><Tr>{titre}</Tr></Text>
      <Text style={styles.resumeValeur} numberOfLines={1}>{valeur}</Text>
    </View>
  );
}

function Section({ icone, titre, couleur, droite, children }: { icone: IconName; titre: string; couleur?: string; droite?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View>
      <View style={styles.sectionEntete}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          <View style={styles.sectionPuce}><Icon name={iconeMaterial(icone, "info")} size={14} color={couleur ?? colors.otelixRed} /></View>
          <Text style={styles.sectionTitre} numberOfLines={1}><Tr>{titre}</Tr></Text>
        </View>
        {droite}
      </View>
      {children}
    </View>
  );
}

function Contact({ icone, titre, valeur, action, rouge = false, onPress }: { icone: IconName; titre: string; valeur: string; action: string; rouge?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.contact}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
        <View style={[styles.contactIcone, rouge && { backgroundColor: "rgba(229,0,10,0.2)" }]}>
          <Icon name={icone} size={16} color={rouge ? colors.otelixRed : colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.contactTitre}><Tr>{titre}</Tr></Text>
          <Text style={styles.contactValeur} numberOfLines={1}>{valeur}</Text>
        </View>
      </View>
      <View style={[styles.contactAction, rouge && styles.contactActionRouge]}>
        <Text style={styles.contactActionTexte}><Tr>{action}</Tr></Text>
        <Icon name="chevron-right" size={14} color={colors.white} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  barreOnglet: { position: "absolute", right: 12 },
  vue: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 38, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.7)", borderWidth: 1, borderColor: colors.white20 },
  vueActive: { backgroundColor: "rgba(255,255,255,0.2)", borderColor: "rgba(255,255,255,0.4)" },
  vueTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  carreHaut: { width: 40, height: 40, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.7)", borderWidth: 1, borderColor: colors.white20, alignItems: "center", justifyContent: "center" },
  banniere: { height: 224, backgroundColor: "#171717" },
  cameraCouverture: { position: "absolute", right: 12, bottom: 12, width: 34, height: 34, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.75)", borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", alignItems: "center", justifyContent: "center" },
  contenu: { paddingHorizontal: 16, marginTop: -88, gap: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.white10 },
  entete: { flexDirection: "row", alignItems: "flex-end", gap: 14 },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 4, borderColor: colors.black, overflow: "hidden", backgroundColor: colors.white },
  avatarVide: { flex: 1, backgroundColor: "#0f172a", alignItems: "center", justifyContent: "center" },
  avatarLettre: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 28 },
  cameraLogo: { position: "absolute", right: 0, bottom: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.85)", borderWidth: 1, borderColor: "rgba(255,255,255,0.4)", alignItems: "center", justifyContent: "center" },
  certifie: { position: "absolute", bottom: -10, alignSelf: "center", backgroundColor: colors.black, borderRadius: 14, padding: 1 },
  nomLigne: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  nom: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 15, textTransform: "uppercase", textShadowColor: "rgba(0,0,0,0.95)", textShadowRadius: 8 },
  etoiles: { color: colors.white, fontSize: 12 },
  lieu: { flexDirection: "row", alignItems: "center", gap: 5 },
  lieuTexte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12, flexShrink: 1 },
  compteurs: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.03)", borderWidth: 1, borderColor: colors.white10 },
  separateur: { width: 1, height: 32, backgroundColor: colors.white10 },
  compteurValeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 16 },
  compteurLibelle: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  actions: { flexDirection: "row", gap: 6 },
  bouton: { height: 36, paddingHorizontal: 10, borderRadius: 3, backgroundColor: "#1a1b24", borderWidth: 1, borderColor: colors.white20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  boutonCarre: { width: 36, paddingHorizontal: 0 },
  carreGrand: { width: 46, height: 46, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.06)", borderColor: "rgba(255,77,85,0.45)" },
  pro: { height: 46, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14 },
  proPrincipal: { shadowColor: "#E5000A", shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  proSecondaire: { backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: colors.white20 },
  proTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13, letterSpacing: 0.3 },
  boutonTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 11, textTransform: "uppercase" },
  pastille: { position: "absolute", top: -5, right: -5, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: ROUGE, color: colors.white, fontFamily: fonts.interBold, fontSize: 10, textAlign: "center", lineHeight: 16, overflow: "hidden" },
  carrousel: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  carte: { width: 152, padding: 12, borderRadius: 4, backgroundColor: "rgba(20,21,31,0.85)", borderWidth: 1, borderColor: colors.white10, alignItems: "center" },
  carteFermer: { position: "absolute", top: 6, right: 6, width: 20, height: 20, alignItems: "center", justifyContent: "center", zIndex: 1 },
  carteFermerTexte: { color: "rgba(255,255,255,0.4)", fontSize: 12 },
  carteLogo: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: colors.white20, backgroundColor: colors.white, overflow: "hidden", padding: 4 },
  carteLogoVide: { flex: 1, backgroundColor: "#11131E", alignItems: "center", justifyContent: "center", borderRadius: 22 },
  carteLettre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  carteCertifie: { position: "absolute", bottom: -6, alignSelf: "center", backgroundColor: colors.black, borderRadius: 10 },
  carteNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textTransform: "uppercase", textAlign: "center", minHeight: 32, textAlignVertical: "center" },
  carteType: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, marginBottom: 10 },
  carteBouton: { alignSelf: "stretch", paddingVertical: 7, borderRadius: 3, backgroundColor: ROUGE, alignItems: "center" },
  carteBoutonTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase" },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tuile: { borderRadius: 2, overflow: "hidden", backgroundColor: "#11131E", borderWidth: 1, borderColor: colors.white10 },
  tuileVide: { flex: 1, alignItems: "center", justifyContent: "center" },
  vues: { position: "absolute", right: 6, bottom: 6, flexDirection: "row", alignItems: "center", gap: 2 },
  vuesTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textShadowColor: "rgba(0,0,0,0.95)", textShadowRadius: 4 },
  aucune: { alignItems: "center", gap: 8, paddingVertical: 56, paddingHorizontal: 16, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  aucuneTexte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, textAlign: "center" },
  // À propos
  resume: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, gap: 4, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", alignItems: "center" },
  resumeTitre: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.8 },
  resumeValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13 },
  sectionEntete: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white15 },
  sectionTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8, flexShrink: 1 },
  texte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13.5, lineHeight: 21 },
  bloc: { padding: 16, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  contact: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  contactIcone: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  contactTitre: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.8 },
  contactValeur: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, marginTop: 1 },
  contactAction: { flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 12, paddingRight: 8, height: 30, borderRadius: 15, backgroundColor: colors.white15 },
  equipements: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  equipement: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 10, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: 12 },
  equipementTexte: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 12, flexShrink: 1 },
  itineraire: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: "rgba(229,0,10,0.12)", borderWidth: 1, borderColor: "rgba(229,0,10,0.35)" },
  itineraireTexte: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 11 },
  reserverFond: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, paddingHorizontal: 16 },
  resumeIcone: { width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(229,0,10,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 2 },
  sectionPuce: { width: 26, height: 26, borderRadius: 8, backgroundColor: "rgba(229,0,10,0.12)", alignItems: "center", justifyContent: "center" },
  contactActionRouge: { backgroundColor: ROUGE },
  contactActionTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  equipementIcone: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  carteCadre: { marginTop: 12, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" },
  reserver: { borderRadius: 14, overflow: "hidden", shadowColor: "#E5000A", shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  reserverTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
});
