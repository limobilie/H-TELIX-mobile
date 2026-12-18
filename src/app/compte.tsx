import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SuppressionCompteSheet } from "@/components/compte/SuppressionCompteSheet";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { useBonus, useClientProfile, useMesAbonnements, useMesAvis, useMesCommentaires } from "@/hooks/queries";
import { api, ApiError, apiEnvoyerImage, qs } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { capitaliser, dateCourte, nombre } from "@/lib/format";
import { LANGS } from "@/lib/i18n";
import { activerPush, desactiverPush, etatPush, type EtatPush } from "@/lib/push";
import type { ClientProfile } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** Modes de voyage du web (components/client/EditProfileModal TRAVEL_MODES). */
const MODES: { id: string; label: string; detail: string; icon: IconName }[] = [
  { id: "vacances", label: "Vacances", detail: "Détente & loisirs", icon: "beach-access" },
  { id: "pro", label: "Pro", detail: "Affaires & calme", icon: "business-center" },
  { id: "famille", label: "Famille", detail: "Confort & espace", icon: "family-restroom" },
  { id: "couple", label: "Couple", detail: "Romantique & spa", icon: "favorite" },
  { id: "solo", label: "Solo", detail: "Liberté & autonomie", icon: "person" },
];

/** Règle du web (lib/username.ts). */
const USERNAME = /^(?![.])(?!.*\.\.)[a-z0-9_.]{3,30}(?<![.])$/;
const USERNAME_REGLE =
  "Le nom d'utilisateur doit comporter 3 à 30 caractères : lettres minuscules, chiffres, « _ » ou « . » (pas de point au début, à la fin, ni deux points de suite).";

type Liste = "avis" | "commentaires" | "abonnements" | null;

/**
 * Paramètres et compte — port de web/app/client/compte : identité, photos,
 * mode de voyage, parrainage, activité (avis, commentaires, abonnements),
 * sécurité et déconnexion. Toutes les données viennent des API du web.
 */
export default function CompteScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const queryClient = useQueryClient();
  const profil = useClientProfile();
  const bonus = useBonus();
  const [edition, setEdition] = useState(false);
  const [parrainage, setParrainage] = useState(false);
  const [liste, setListe] = useState<Liste>(null);
  const [choixLangue, setChoixLangue] = useState(false);
  const { lang, setLang } = useT();
  const [suppression, setSuppression] = useState(false);
  const avis = useMesAvis();

  // Pages légales du site, dans le navigateur intégré.
  const ouvrirPage = (chemin: string) => {
    WebBrowser.openBrowserAsync(`${API_URL}${chemin}`).catch(() => {});
  };
  const commentaires = useMesCommentaires();
  const abonnements = useMesAbonnements();

  const photo = useMutation({
    mutationFn: async (type: "avatar" | "cover") => {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new ApiError("Autorisez l'accès à vos photos pour changer d'image.", 0);
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: type === "avatar" ? [1, 1] : [16, 9],
        quality: 0.8,
      });
      if (r.canceled || !r.assets[0]) return null;
      const a = r.assets[0];
      if (a.fileSize && a.fileSize > 10 * 1024 * 1024) throw new ApiError("Image trop volumineuse (10 Mo maximum).", 0);
      return apiEnvoyerImage("/api/client/upload", a, { type });
    },
    onSuccess: (r) => {
      if (!r) return;
      queryClient.invalidateQueries({ queryKey: ["client", "profile"] });
      queryClient.invalidateQueries({ queryKey: ["traveler"] });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
    onError: (e) => alerte("Photo non modifiée", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Paramètres et compte" />
        <Message icon="person" title="Mon compte" text="Connectez-vous pour gérer votre compte." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (profil.isLoading) return <Loading />;
  const p = profil.data;
  if (!p) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Paramètres et compte" />
        <Message icon="error-outline" title="Profil indisponible" actionLabel="Réessayer" onAction={() => profil.refetch()} />
      </View>
    );
  }

  const nomComplet = `${p.prenom} ${p.nom}`.trim() || p.email;
  const tier = (p.tier || "standard").toLowerCase();
  const niveau = tier === "platinum" || tier === "vip" ? "VIP Platinum" : tier === "gold" ? "Gold" : "Membre";
  const mode = MODES.find((m) => m.id === (p.modeVoyage || "vacances").toLowerCase()) ?? MODES[0];

  const deconnexion = () =>
    alerte("Se déconnecter ?", undefined, [
      { text: "Annuler", style: "cancel" },
      { text: "Se déconnecter", style: "destructive", onPress: () => signOut().then(() => router.replace("/")) },
    ]);

  return (
    <View style={styles.page}>
      <ScreenHeader title="Paramètres et compte" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={profil.isRefetching}
            onRefresh={() => { profil.refetch(); bonus.refetch(); avis.refetch(); commentaires.refetch(); abonnements.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        {/* Identité : photo de profil = avatar_url uniquement (jamais la couverture). */}
        <View style={styles.hero}>
          <View style={styles.cover}>
            {p.coverUrl ? <Image source={{ uri: p.coverUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <Pressable onPress={() => photo.mutate("cover")} disabled={photo.isPending} style={styles.coverBtn} accessibilityLabel="Changer la photo de couverture">
              <Icon name="photo-camera" size={16} />
              <Text style={styles.coverBtnText}><Tr>{"Couverture"}</Tr></Text>
            </Pressable>
          </View>
          <View style={styles.heroBas}>
            <Pressable onPress={() => photo.mutate("avatar")} disabled={photo.isPending} style={styles.avatar} accessibilityLabel="Changer la photo de profil">
              {p.avatarUrl ? (
                <Image source={{ uri: p.avatarUrl }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              ) : (
                <Icon name="person" size={34} color={colors.white70} />
              )}
              <View style={styles.avatarEdit}>
                {photo.isPending ? <ActivityIndicator size="small" color={colors.white} /> : <Icon name="photo-camera" size={14} />}
              </View>
            </Pressable>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.nom} numberOfLines={1}>{nomComplet}</Text>
              <Text style={styles.niveau}>{niveau}</Text>
              <Text style={styles.email} numberOfLines={1}>{p.email}</Text>
            </View>
          </View>
        </View>

        <Groupe titre="Compte">
          <Ligne icon="badge" titre="Informations du compte" detail="Nom, prénom, téléphone, nom d'utilisateur" onPress={() => setEdition(true)} />
          <Ligne icon="tune" titre="Ambiance de voyage" detail="Vacances, Pro, Famille, Couple, Solo" valeur={mode.label} onPress={() => setEdition(true)} />
          <Ligne icon="public" titre="Voir mon profil public" onPress={() => router.push(`/voyageurs/${p.id}`)} />
        </Groupe>

        <Groupe titre="Fidélité & récompenses">
          <Ligne icon="redeem" titre="Cadeaux & points" valeur={`${nombre(bonus.data?.currentPoints ?? p.bonusPoints)} pts`} onPress={() => router.push("/cadeaux")} />
          <Ligne icon="group-add" titre="Parrainage voyageur" detail="Invitez vos proches et gagnez des points" valeur={p.referralCode} onPress={() => setParrainage(true)} />
          <Ligne icon="insights" titre="Statistiques de voyage" detail="Dépenses, nuits, villes visitées" onPress={() => router.push("/depenses")} />
        </Groupe>

        <Groupe titre="Activité & contenus">
          <Ligne icon="hotel-class" titre="Mes évaluations hôtelières" valeur={avis.data ? String(avis.data.length) : undefined} onPress={() => setListe("avis")} />
          <Ligne icon="chat" titre="Mes commentaires vidéo" valeur={commentaires.data ? String(commentaires.data.length) : undefined} onPress={() => setListe("commentaires")} />
          <Ligne icon="groups" titre="Mes abonnements" detail="Établissements suivis" valeur={abonnements.data ? String(abonnements.data.length) : undefined} onPress={() => setListe("abonnements")} />
        </Groupe>

        <Groupe titre="Préférences">
          <LignePush />
          <Ligne icon="translate" titre="Langue" valeur={LANGS.find((l) => l.id === lang)?.label} onPress={() => setChoixLangue(true)} />
        </Groupe>

        <Groupe titre="Sécurité">
          <Ligne
            icon="lock-reset"
            titre="Changer mon mot de passe"
            detail="Un code de vérification vous sera envoyé par email"
            onPress={() => router.push({ pathname: "/mot-de-passe-oublie", params: { email: p.email } })}
          />
        </Groupe>

        <Groupe titre="Informations légales">
          <Ligne icon="gavel" titre="Conditions générales d'utilisation" onPress={() => ouvrirPage("/contrat-client")} />
          <Ligne icon="privacy-tip" titre="Politique de confidentialité" onPress={() => ouvrirPage("/confidentialite")} />
          <Ligne icon="article" titre="Mentions légales" onPress={() => ouvrirPage("/mentions-legales")} />
          <Ligne icon="info-outline" titre="À propos d'OTELIX" detail="Hôteliers, crédits, version de l'appli" onPress={() => router.push("/a-propos")} />
        </Groupe>

        <Groupe>
          <Ligne icon="logout" titre="Se déconnecter" danger onPress={deconnexion} />
          <Ligne icon="delete-forever" titre="Supprimer mon compte" danger onPress={() => setSuppression(true)} />
        </Groupe>
      </ScrollView>

      <SuppressionCompteSheet visible={suppression} onClose={() => setSuppression(false)} />
      <Sheet visible={choixLangue} onClose={() => setChoixLangue(false)} title="Langue de l'application" icon="translate">
        <View style={{ gap: 10 }}>
          {LANGS.map((l) => (
            <Choice
              key={l.id}
              label={l.label}
              brut
              selected={lang === l.id}
              onPress={() => {
                setLang(l.id);
                setChoixLangue(false);
              }}
            />
          ))}
        </View>
      </Sheet>

      {edition ? <EditionSheet profil={p} onClose={() => setEdition(false)} /> : null}

      <Sheet visible={parrainage} onClose={() => setParrainage(false)} title="Parrainage voyageur" subtitle="+50 points par premier séjour de filleul" icon="group-add">
        <Text style={styles.texte}>
          <Tr>{"Partagez votre lien. Dès qu’un proche effectue sa réservation, vous recevez automatiquement vos points bonus."}</Tr></Text>
        <View style={styles.code}>
          <Text style={styles.codeLabel}><Tr>{"Votre code"}</Tr></Text>
          <Text style={styles.codeValeur} selectable>{p.referralCode}</Text>
        </View>
        <Button
          label="Partager mon lien"
          icon="share"
          onPress={() =>
            Share.share({
              message: `Rejoins-moi sur OTELIX et découvre les plus beaux hôtels et résidences ! Utilise mon code ${p.referralCode} ou inscris-toi ici : ${API_URL}/r/${encodeURIComponent(p.referralCode)}`,
            }).catch(() => {})
          }
        />
      </Sheet>

      <Sheet visible={liste === "avis"} onClose={() => setListe(null)} title="Mes évaluations hôtelières" icon="hotel-class">
        {avis.isLoading ? <ActivityIndicator color={colors.white} /> : (avis.data ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Aucun avis déposé pour le moment."}</Tr></Text>
        ) : (
          avis.data!.map((a) => (
            <View key={a.id} style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitre} numberOfLines={1}>{a.hotels?.nom ?? "Établissement"}</Text>
                <View style={styles.note}>
                  <Icon name="star" size={14} color={colors.amber} />
                  <Text style={styles.noteText}>{a.rating_global}/5</Text>
                </View>
              </View>
              {a.titre ? <Text style={styles.itemTexteFort}>{a.titre}</Text> : null}
              {a.commentaire ? <Text style={styles.itemTexte}>« {a.commentaire} »</Text> : null}
              {a.reponse_hotel ? (
                <View style={styles.reponse}>
                  <Text style={styles.reponseTitre}><Tr>{"Réponse de la direction"}</Tr></Text>
                  <Text style={styles.itemTexte}>« {a.reponse_hotel} »</Text>
                </View>
              ) : null}
              <Text style={styles.itemDate}>{dateCourte(a.created_at)}</Text>
            </View>
          ))
        )}
      </Sheet>

      <Sheet visible={liste === "commentaires"} onClose={() => setListe(null)} title="Mes commentaires vidéo" icon="chat">
        {commentaires.isLoading ? <ActivityIndicator color={colors.white} /> : (commentaires.data ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Aucun commentaire posté pour le moment."}</Tr></Text>
        ) : (
          commentaires.data!.map((c) => (
            <Pressable
              key={c.id}
              style={styles.item}
              onPress={() => { setListe(null); router.push(`/hotels/${c.hotelId}`); }}
            >
              <View style={styles.itemHead}>
                <Text style={[styles.itemTitre, { color: colors.otelixRed }]} numberOfLines={1}>{c.hotelNom}</Text>
                <Text style={styles.itemDate}>{c.createdAt}</Text>
              </View>
              <Text style={styles.itemTexte}>« {c.content} »</Text>
            </Pressable>
          ))
        )}
      </Sheet>

      <Sheet visible={liste === "abonnements"} onClose={() => setListe(null)} title="Mes abonnements" icon="groups">
        {abonnements.isLoading ? <ActivityIndicator color={colors.white} /> : (abonnements.data ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Vous ne suivez aucun établissement pour le moment."}</Tr></Text>
        ) : (
          abonnements.data!.map((h) => (
            <Pressable
              key={h.id}
              style={[styles.item, styles.abo]}
              onPress={() => {
                setListe(null);
                router.push(h.partnerId ? `/partenaires/${h.partnerId}` : `/hotels/${h.hotelId}`);
              }}
            >
              <View style={styles.aboLogo}>
                {h.logoUrl || h.coverUrl ? (
                  <Image source={{ uri: (h.logoUrl || h.coverUrl)! }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Icon name="hotel" size={20} color={colors.white50} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitre} numberOfLines={1}>{h.nom}</Text>
                <Text style={styles.itemDate} numberOfLines={1}>{[capitaliser(h.ville), h.pays].filter(Boolean).join(", ")}</Text>
              </View>
              <Icon name="chevron-right" size={18} color={colors.white50} />
            </Pressable>
          ))
        )}
      </Sheet>
    </View>
  );
}

function EditionSheet({ profil, onClose }: { profil: ClientProfile; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [prenom, setPrenom] = useState(profil.prenom);
  const [nom, setNom] = useState(profil.nom);
  const [telephone, setTelephone] = useState(profil.telephone);
  const [username, setUsername] = useState(profil.username);
  const [mode, setMode] = useState((profil.modeVoyage || "vacances").toLowerCase());
  const [erreur, setErreur] = useState<string | null>(null);

  const enregistrer = useMutation({
    mutationFn: async () => {
      const u = username.trim().toLowerCase().replace(/^@/, "");
      if (u && !USERNAME.test(u)) throw new ApiError(USERNAME_REGLE, 400);
      if (u && u !== profil.username.toLowerCase()) {
        const dispo = await api<{ available: boolean; error?: string }>(`/api/client/profile/check-username${qs({ username: u })}`);
        if (!dispo.available) throw new ApiError(dispo.error || "Ce nom d'utilisateur est déjà pris.", 409);
      }
      return api("/api/client/profile", {
        method: "PATCH",
        body: { prenom: prenom.trim(), nom: nom.trim(), telephone: telephone.trim(), username: u, modeVoyage: mode },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client", "profile"] });
      queryClient.invalidateQueries({ queryKey: ["traveler"] });
      onClose();
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : "Erreur lors de la sauvegarde du profil."),
  });

  return (
    <Sheet visible onClose={onClose} title="Informations du compte" icon="badge">
      <Field label="Prénom" value={prenom} onChangeText={setPrenom} autoComplete="given-name" textContentType="givenName" />
      <Field label="Nom" value={nom} onChangeText={setNom} autoComplete="family-name" textContentType="familyName" />
      <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field
        label="Nom d'utilisateur"
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 30))}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={styles.sousTitre}><Tr>{"Ambiance de voyage"}</Tr></Text>
      {MODES.map((m) => (
        <Choice key={m.id} label={m.label} detail={m.detail} icon={m.icon} selected={mode === m.id} onPress={() => setMode(m.id)} />
      ))}
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <Button label="Enregistrer" onPress={() => { setErreur(null); enregistrer.mutate(); }} loading={enregistrer.isPending} />
    </Sheet>
  );
}

function Groupe({ titre, children }: { titre?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {titre ? <Text style={styles.groupeTitre}><Tr>{titre}</Tr></Text> : null}
      <View style={styles.groupe}>{children}</View>
    </View>
  );
}

/** Notifications push de cet appareil (lives, j'aime, commentaires, abonnés…). */
function LignePush() {
  const [etat, setEtat] = useState<EtatPush | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    etatPush().then(setEtat).catch(() => setEtat("indisponible"));
  }, []);

  const libelle: Record<EtatPush, string> = {
    actif: "Activées",
    inactif: "Désactivées",
    refuse: "Bloquées",
    indisponible: "Indisponibles",
  };

  const basculer = async () => {
    if (!etat || occupe) return;
    if (etat === "indisponible") {
      alerte("Notifications indisponibles", "Les notifications ne fonctionnent que sur un téléphone, avec l'appli installée.");
      return;
    }
    if (etat === "refuse") {
      alerte("Notifications bloquées", "Autorisez les notifications d'OTELIX dans les réglages du téléphone.", [
        { text: "Annuler", style: "cancel" },
        { text: "Ouvrir les réglages", onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    setOccupe(true);
    try {
      if (etat === "actif") {
        await desactiverPush();
        setEtat("inactif");
      } else {
        setEtat(await activerPush(true));
      }
    } catch (e) {
      alerte("Notifications", e instanceof ApiError ? e.message : "Réessayez dans un instant.");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <Ligne
      icon="notifications-active"
      titre="Notifications sur le téléphone"
      detail="Lives, j'aime, commentaires, nouveaux abonnés"
      valeur={occupe ? "…" : etat ? libelle[etat] : undefined}
      onPress={basculer}
    />
  );
}

function Ligne({
  icon,
  titre,
  detail,
  valeur,
  danger = false,
  onPress,
}: {
  icon: IconName;
  titre: string;
  detail?: string;
  valeur?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.ligne, pressed && { backgroundColor: colors.white08 }]} accessibilityRole="button">
      <View style={[styles.ligneIcon, danger && { backgroundColor: "rgba(239,68,68,0.12)", borderColor: "rgba(239,68,68,0.3)" }]}>
        <Icon name={icon} size={19} color={danger ? "#f87171" : colors.white85} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.ligneTitre, danger && { color: "#f87171" }]} numberOfLines={1}><Tr>{titre}</Tr></Text>
        {detail ? <Text style={styles.ligneDetail} numberOfLines={1}><Tr>{detail}</Tr></Text> : null}
      </View>
      {valeur ? <Text style={styles.ligneValeur} numberOfLines={1}>{valeur}</Text> : null}
      {!danger ? <Icon name="chevron-right" size={18} color={colors.white50} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  hero: { borderRadius: 20, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  cover: { height: 110, backgroundColor: colors.card },
  coverBtn: {
    position: "absolute",
    right: 10,
    top: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  coverBtnText: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  heroBas: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14 },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    marginTop: -40,
    borderWidth: 3,
    borderColor: colors.surface,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarEdit: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 22,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  niveau: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 12 },
  email: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  groupeTitre: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8, paddingHorizontal: 4 },
  groupe: { borderRadius: 18, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white08 },
  ligneIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  ligneTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  ligneDetail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 1 },
  ligneValeur: { color: colors.white60, fontFamily: fonts.interMedium, fontSize: 13, maxWidth: 120 },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  code: { padding: 14, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.4)", borderWidth: 1, borderColor: colors.white10 },
  codeLabel: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  codeValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20, marginTop: 2 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", paddingVertical: 24 },
  item: { padding: 14, gap: 6, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.35)", borderWidth: 1, borderColor: colors.white10 },
  itemHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  itemTitre: { flex: 1, color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  itemTexteFort: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  itemTexte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  itemDate: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  note: { flexDirection: "row", alignItems: "center", gap: 3 },
  noteText: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 12 },
  reponse: { padding: 10, gap: 4, borderRadius: 10, backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1, borderColor: "rgba(245,158,11,0.3)" },
  reponseTitre: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 11 },
  abo: { flexDirection: "row", alignItems: "center", gap: 12 },
  aboLogo: { width: 42, height: 42, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  sousTitre: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13, marginTop: 4 },
  erreur: { color: "#fca5a5", fontFamily: fonts.interMedium, fontSize: 13 },
});
