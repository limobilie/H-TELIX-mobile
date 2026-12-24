import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SectionConnexion } from "@/components/compte/SectionConnexion";
import { AProposVoyageurSheet } from "@/components/profil/AProposVoyageurSheet";
import { SuppressionCompteSheet } from "@/components/compte/SuppressionCompteSheet";
import { Choice } from "@/components/ui/Choice";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useClientProfile, useCoupsDeCoeur, useMesAbonnements, useMesAvis, useMesCommentaires, useTravelerProfile } from "@/hooks/queries";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { alerte } from "@/lib/alerte";
import { api, ApiError, qs } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { accueilPro } from "@/lib/espaces";
import { capitaliser, dateCourte } from "@/lib/format";
import { lireHistorique } from "@/lib/historique";
import { LANGS } from "@/lib/i18n";
import { activerPush, desactiverPush, etatPush, type EtatPush } from "@/lib/push";
import type { ClientProfile } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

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

const ROUGE = "#E5000A";
const ROSE = "#FF4D55";

type Liste = "avis" | "commentaires" | "abonnements" | null;

// Rôles qui ont un espace professionnel (écran /pro, voir lib/espaces.ts).
const ROLES_PRO = ["hotel_admin", "hotel_staff", "superadmin", "super_admin", "comptable", "commercial", "responsable_commercial", "partenaire"];

/**
 * Menu du profil (bouton ☰) : raccourcis de l'ancien tiroir Menu (espace pro,
 * À propos, séjour, compte) puis tout le contenu « Paramètres et compte ».
 *
 * Paramètres et compte — même contenu et même ordre que la fenêtre
 * « Paramètres et compte » du site (web/components/client/EditProfileModal,
 * ouverte par l'engrenage du profil) :
 *  1. Informations du compte (nom d'utilisateur, prénom, nom, téléphone,
 *     ambiance de voyage, mot de passe et sécurité) puis Enregistrer ;
 *  2. Compte & fiche voyageur · Fidélité & récompenses · Activité & contenus ·
 *     Portails & assistance ;
 *  3. Informations légales, puis Connexion (changer de compte, se déconnecter, version).
 * Propres à l'appli : notifications du téléphone (dans Portails & assistance),
 * informations légales et suppression du compte (exigées par les stores).
 */
export default function CompteScreen() {
  const insets = useSafeAreaInsets();
  const { session, userId, role } = useAuth();
  const cadeaux = useNouveauxCadeaux();
  const voyageur = useTravelerProfile(userId ?? undefined, userId);
  const [aPropos, setAPropos] = useState(false);
  const estPro = role ? ROLES_PRO.includes(role) : false;
  const { Tauto, lang, setLang } = useT();
  const profil = useClientProfile();
  const avis = useMesAvis();
  const commentaires = useMesCommentaires();
  const abonnements = useMesAbonnements();
  const coups = useCoupsDeCoeur();
  const [nbHistorique, setNbHistorique] = useState(0);
  const [liste, setListe] = useState<Liste>(null);
  const [parrainage, setParrainage] = useState(false);
  const [choixLangue, setChoixLangue] = useState(false);
  const [suppression, setSuppression] = useState(false);

  // Historique récent : sur l'appareil, comme sur le site (relu à chaque retour).
  useFocusEffect(
    useCallback(() => {
      lireHistorique().then((h) => setNbHistorique(h.length));
    }, []),
  );

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Menu" />
        <Message icon="person" title="Mon compte" text="Connectez-vous pour gérer votre compte." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (profil.isLoading) return <Loading />;
  const p = profil.data;
  if (!p) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Menu" />
        <Message icon="error-outline" title="Profil indisponible" actionLabel="Réessayer" onAction={() => profil.refetch()} />
      </View>
    );
  }

  const nomPartage = p.prenom || Tauto("Voyageur");
  const partagerProfil = () =>
    Share.share({ message: `${Tauto("Découvrez le profil de {nom} sur OTELIX").replace("{nom}", nomPartage)}\n${API_URL}/voyageurs/${p.id}` }).catch(() => {});

  return (
    <View style={styles.page}>
      <ScreenHeader title="Menu" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 20, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={profil.isRefetching}
            onRefresh={() => { profil.refetch(); avis.refetch(); commentaires.refetch(); abonnements.refetch(); coups.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <Text style={styles.intro}><Tr>{"Vos raccourcis, votre identité voyageur, la sécurité et toutes vos options."}</Tr></Text>

        {/* Raccourcis (ancien tiroir Menu) */}
        {estPro ? (
          <Groupe>
            <Ligne icon="work-outline" titre="Mon espace professionnel" onPress={() => router.push((accueilPro(role) ?? "/pro") as never)} dernier />
          </Groupe>
        ) : null}

        <Groupe titre="Mon profil">
          <Ligne icon="badge" titre="À propos" detail="Mode de voyage, séjours, biographie" onPress={() => setAPropos(true)} />
          <Ligne icon="share" titre="Partager le profil" detail="Lien direct vers votre fiche voyageur" onPress={partagerProfil} dernier />
        </Groupe>

        <Groupe titre="Mon séjour">
          <Ligne icon="key" titre="Pass séjour" onPress={() => router.push("/sejour")} />
          <Ligne icon="menu-book" titre="Ouvrir mon carnet de voyage" onPress={() => router.push("/carnet")} />
          <Ligne icon="room-service" titre="Room service" onPress={() => router.push("/room-service")} />
          {TAXI_ACTIF ? <Ligne icon="local-taxi" titre="Réserver un taxi" onPress={() => router.push("/taxi")} /> : null}
          <Ligne icon="sensors" titre="Lives" onPress={() => router.push("/lives")} />
          <Ligne icon="qr-code-scanner" titre="Scanner un QR code de l’hôtel" onPress={() => router.push("/scanner")} dernier />
        </Groupe>

        <Groupe titre="Mon compte">
          <Ligne icon="redeem" titre="Cadeaux" valeur={cadeaux.total > 0 ? String(cadeaux.total) : undefined} onPress={() => router.push("/cadeaux")} />
          <Ligne icon="insights" titre="Statistiques" onPress={() => router.push("/depenses")} />
          <Ligne icon="support-agent" titre="Majordome IA" onPress={() => router.push("/majordome")} />
          <Ligne icon="video-library" titre="Espace créateur" onPress={() => router.push("/createur")} />
          <Ligne icon="video-library" titre="Mes publications" onPress={() => router.push("/mes-videos")} dernier />
        </Groupe>

        {/* 1. Informations du compte */}
        <FormulaireCompte key={p.id} profil={p} />

        {/* 2. Réglages du compte */}
        <Groupe titre="Fidélité & Récompenses">
          <Ligne icon="group-add" titre="Parrainage Voyageur (+50 pts)" detail="Invitez vos proches et gagnez des points bonus" badge={p.referralCode} onPress={() => setParrainage(true)} dernier />
        </Groupe>

        <Groupe titre="Activité & Contenus">
          <Ligne icon="hotel-class" titre="Mes évaluations hôtelières" detail="Avis séjours vérifiés et réponses de la direction" valeur={avis.data ? `${avis.data.length} avis` : undefined} onPress={() => setListe("avis")} />
          <Ligne icon="chat" titre="Mes commentaires vidéo" detail="Vos avis postés sur les vidéos d'hôtels du feed" valeur={commentaires.data ? String(commentaires.data.length) : undefined} onPress={() => setListe("commentaires")} />
          <Ligne icon="groups" titre="Mes Abonnements" detail="Établissements et hébergements suivis" valeur={abonnements.data ? String(abonnements.data.length) : undefined} onPress={() => setListe("abonnements")} />
          <Ligne icon="favorite" couleur="#fb7185" fond="rgba(244,63,94,0.15)" titre="Coups de Cœur Hôtels" detail="Établissements et résidences que vous aimez" valeur={coups.data ? String(coups.data.length) : undefined} onPress={() => router.push("/favoris")} />
          <Ligne icon="history" couleur="#60a5fa" fond="rgba(59,130,246,0.15)" titre="Historique récent" detail="Derniers établissements et séjours consultés" valeur={String(nbHistorique)} onPress={() => router.push({ pathname: "/favoris", params: { onglet: "recent" } })} dernier />
        </Groupe>

        <Groupe titre="Portails & Assistance">
          <Ligne icon="apartment" titre="Passer en Espace Hôtelier / Partenaire" detail="Gérer votre établissement ou catalogue partenaires" badge={Tauto("Accès Pro")} onPress={() => router.push("/connexion")} />
          <Ligne icon="storefront" titre="Boutique Storiz" detail="Prêt-à-porter, mode et collections partenaires" onPress={() => router.push("/boutique")} />
          <Ligne icon="language" titre="Langue" detail="Langue d'affichage de l'application" valeur={LANGS.find((l) => l.id === lang)?.label} onPress={() => setChoixLangue(true)} />
          <LignePush />
        </Groupe>

        {/* Pages légales (exigées dans l'appli par les stores) */}
        <Groupe titre="Informations légales">
          <Ligne icon="gavel" titre="Conditions générales d'utilisation" onPress={() => router.push({ pathname: "/legal/[page]", params: { page: "contrat-client" } })} />
          <Ligne icon="privacy-tip" titre="Politique de confidentialité" onPress={() => router.push({ pathname: "/legal/[page]", params: { page: "confidentialite" } })} />
          <Ligne icon="info-outline" titre="À propos d'OTELIX" detail="Hôteliers, informations légales, version de l'appli" onPress={() => router.push("/a-propos")} dernier />
        </Groupe>

        {/* 3. Connexion : changer de compte, se déconnecter, version */}
        <SectionConnexion />

        <Groupe>
          <Ligne icon="delete-forever" titre="Supprimer mon compte" danger onPress={() => setSuppression(true)} dernier />
        </Groupe>
      </ScrollView>

      <SuppressionCompteSheet visible={suppression} onClose={() => setSuppression(false)} />

      <AProposVoyageurSheet visible={aPropos} onClose={() => setAPropos(false)} voyageur={voyageur.data} />

      <Sheet visible={choixLangue} onClose={() => setChoixLangue(false)} title="Langue d'affichage" subtitle="Choisissez votre langue préférée" icon="language">
        <View style={{ gap: 10 }}>
          {LANGS.map((l) => (
            <Choice
              key={l.id}
              label={`${l.id === "fr" ? "🇫🇷" : "🇬🇧"}  ${l.label}`}
              detail={l.id === "fr" ? "French (Par défaut)" : "English (International)"}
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

      <ParrainageSheet visible={parrainage} code={p.referralCode} onClose={() => setParrainage(false)} />

      <Sheet visible={liste === "avis"} onClose={() => setListe(null)} title="Mes Évaluations Hôtelières" subtitle={`${avis.data?.length ?? 0} avis certifiés déposés`} icon="hotel-class">
        {avis.isLoading ? <ActivityIndicator color={colors.white} /> : (avis.data ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Aucun avis séjour déposé pour le moment."}</Tr></Text>
        ) : (
          avis.data!.map((a) => (
            <View key={a.id} style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitre} numberOfLines={1}>{a.hotels?.nom ?? Tauto("Hôtel Partenaire")}</Text>
                <View style={styles.note}>
                  <Icon name="star" size={14} color={colors.amber} />
                  <Text style={styles.noteText}>{a.rating_global}/5</Text>
                </View>
              </View>
              {a.titre ? <Text style={styles.itemTexteFort}>{a.titre}</Text> : null}
              {a.commentaire ? <Text style={styles.itemTexte}>« {a.commentaire} »</Text> : null}
              {a.reponse_hotel ? (
                <View style={styles.reponse}>
                  <Text style={styles.reponseTitre}><Tr>{"Réponse de la direction :"}</Tr></Text>
                  <Text style={styles.itemTexte}>« {a.reponse_hotel} »</Text>
                </View>
              ) : null}
              <Text style={styles.itemDate}>{dateCourte(a.created_at)}</Text>
            </View>
          ))
        )}
      </Sheet>

      <Sheet visible={liste === "commentaires"} onClose={() => setListe(null)} title="Mes Commentaires Vidéo" subtitle={`${commentaires.data?.length ?? 0} commentaires sur le Feed`} icon="chat">
        {commentaires.isLoading ? <ActivityIndicator color={colors.white} /> : (commentaires.data ?? []).length === 0 ? (
          <Text style={styles.vide}><Tr>{"Aucun commentaire posté pour le moment."}</Tr></Text>
        ) : (
          commentaires.data!.map((c) => (
            <Pressable key={c.id} style={styles.item} onPress={() => { setListe(null); router.push(`/hotels/${c.hotelId}`); }}>
              <View style={styles.itemHead}>
                <Text style={[styles.itemTitre, { color: ROSE }]} numberOfLines={1}>{c.hotelNom}</Text>
                <Text style={styles.itemDate}>{c.createdAt}</Text>
              </View>
              <Text style={styles.itemTexte}>« {c.content} »</Text>
            </Pressable>
          ))
        )}
      </Sheet>

      <Sheet visible={liste === "abonnements"} onClose={() => setListe(null)} title="Mes Abonnements" icon="groups">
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

/** Section « Informations du compte » de la fenêtre web, enregistrée par PATCH /api/client/profile. */
function FormulaireCompte({ profil }: { profil: ClientProfile }) {
  const { T, Tauto } = useT();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(profil.username.replace(/^@/, ""));
  const [prenom, setPrenom] = useState(profil.prenom);
  const [nom, setNom] = useState(profil.nom);
  const [telephone, setTelephone] = useState(profil.telephone);
  const [mode, setMode] = useState((profil.modeVoyage || "vacances").toLowerCase());
  const [erreur, setErreur] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  // Réinitialisation du mot de passe : code à 6 chiffres par email (60 s entre deux envois).
  const [envoiCode, setEnvoiCode] = useState(false);
  const [codeEnvoye, setCodeEnvoye] = useState(false);
  const [erreurCode, setErreurCode] = useState<string | null>(null);
  const [attente, setAttente] = useState(0);
  useEffect(() => {
    if (attente <= 0) return;
    const t = setInterval(() => setAttente((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [attente]);

  const modeActuel = MODES.find((m) => m.id === mode) ?? MODES[0];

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
      setEnregistre(true);
      queryClient.invalidateQueries({ queryKey: ["client", "profile"] });
      queryClient.invalidateQueries({ queryKey: ["traveler"] });
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : "Erreur lors de la sauvegarde du profil."),
  });

  const reinitialiser = async () => {
    if (!profil.email) {
      setErreurCode(Tauto("Aucune adresse email associée à ce compte."));
      return;
    }
    if (attente > 0) return;
    setEnvoiCode(true);
    setErreurCode(null);
    setCodeEnvoye(false);
    try {
      await api("/api/auth/mot-de-passe-oublie/envoyer-code", { method: "POST", body: { email: profil.email } });
      setCodeEnvoye(true);
      setAttente(60);
    } catch (e) {
      setErreurCode(e instanceof ApiError && e.status > 0 ? e.message : Tauto("Impossible de contacter le service de sécurité."));
    } finally {
      setEnvoiCode(false);
    }
  };

  // « Annuler » : les champs reprennent les valeurs enregistrées.
  const annuler = () => {
    setUsername(profil.username.replace(/^@/, ""));
    setPrenom(profil.prenom);
    setNom(profil.nom);
    setTelephone(profil.telephone);
    setMode((profil.modeVoyage || "vacances").toLowerCase());
    setErreur(null);
    setEnregistre(false);
  };

  const modifie = (f: (v: string) => void) => (v: string) => {
    setEnregistre(false);
    f(v);
  };

  return (
    <View style={styles.formulaire}>
      <View style={styles.formTitre}>
        <Icon name="badge" size={15} color={ROUGE} />
        <Text style={styles.formTitreTxt}><Tr>{"Informations du compte"}</Tr></Text>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={styles.label}><Tr>{"Nom d'utilisateur unique (@username)"}</Tr></Text>
        <View style={styles.champ}>
          <Text style={styles.arobase}>@</Text>
          <TextInput
            value={username}
            onChangeText={modifie((v) => setUsername(v.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 30)))}
            placeholder={T("ex: angeelie")}
            placeholderTextColor="rgba(255,255,255,0.4)"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.saisie}
          />
        </View>
        <Text style={styles.aide}><Tr>{"Permet à vos proches de vous identifier sur OTELIX."}</Tr></Text>
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.label}><Tr>{"Prénom"}</Tr></Text>
          <TextInput value={prenom} onChangeText={modifie(setPrenom)} autoComplete="given-name" textContentType="givenName" style={[styles.champ, styles.saisie]} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.label}><Tr>{"Nom"}</Tr></Text>
          <TextInput value={nom} onChangeText={modifie(setNom)} autoComplete="family-name" textContentType="familyName" style={[styles.champ, styles.saisie]} />
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={styles.label}><Tr>{"Téléphone"}</Tr></Text>
        <TextInput
          value={telephone}
          onChangeText={modifie(setTelephone)}
          placeholder="+225 07..."
          placeholderTextColor="rgba(255,255,255,0.4)"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          style={[styles.champ, styles.saisie]}
        />
      </View>

      {/* Ambiance de voyage */}
      <View style={styles.bloc}>
        <View style={styles.blocTete}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}><Tr>{"Ambiance de voyage"}</Tr></Text>
            <Text style={styles.aide}><Tr>{"Adapte vos recommandations de séjours et vidéos selon votre style."}</Tr></Text>
          </View>
          <View style={styles.pastilleMode}>
            <Icon name={modeActuel.icon} size={12} color={ROSE} />
            <Text style={styles.pastilleModeTxt}><Tr>{modeActuel.label}</Tr></Text>
          </View>
        </View>
        <View style={styles.modes}>
          {MODES.map((m, i) => {
            const actif = mode === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => { setEnregistre(false); setMode(m.id); }}
                style={[styles.mode, i === 4 && { width: "100%" }, actif && styles.modeActif]}
                accessibilityState={{ selected: actif }}
              >
                <View style={[styles.modeIcone, actif && { backgroundColor: ROUGE }]}>
                  <Icon name={m.icon} size={16} color={actif ? colors.white : colors.white70} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.modeLabel} numberOfLines={1}><Tr>{m.label}</Tr></Text>
                  <Text style={styles.modeDetail} numberOfLines={1}><Tr>{m.detail}</Tr></Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Mot de passe et sécurité */}
      <View style={styles.bloc}>
        <View>
          <Text style={styles.label}><Tr>{"Mot de passe et sécurité"}</Tr></Text>
          <Text style={styles.aide} numberOfLines={1}>
            {profil.email ? `${Tauto("Compte lié à")} ${profil.email}` : Tauto("Gérez l'accès et le mot de passe de votre compte")}
          </Text>
        </View>
        <View style={styles.securite}>
          <View style={styles.securiteIcone}><Icon name="lock-reset" size={16} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.securiteTitre} numberOfLines={1}><Tr>{"Réinitialiser le mot de passe"}</Tr></Text>
            <Text style={styles.aide} numberOfLines={1}><Tr>{"Recevoir un lien sécurisé par email"}</Tr></Text>
          </View>
          <Pressable onPress={reinitialiser} disabled={envoiCode || attente > 0} style={[styles.petitBouton, (envoiCode || attente > 0) && { opacity: 0.5 }]}>
            <Text style={styles.petitBoutonTxt}>{envoiCode ? Tauto("Envoi...") : attente > 0 ? `${attente}s` : Tauto("Réinitialiser")}</Text>
          </Pressable>
        </View>
        {codeEnvoye ? (
          <View style={styles.succes}>
            <View style={styles.ligneIconeTexte}>
              <Icon name="check-circle" size={15} color="#6ee7b7" />
              <Text style={styles.succesTitre}><Tr>{"Email de réinitialisation officiel OTELIX envoyé !"}</Tr></Text>
            </View>
            <Text style={styles.succesTexte}><Tr>{"Vérifiez votre boîte mail pour obtenir votre code de sécurité à 6 chiffres."}</Tr></Text>
            <Pressable onPress={() => router.push({ pathname: "/mot-de-passe-oublie", params: { email: profil.email, etape: "code" } })} style={styles.ligneIconeTexte}>
              <Text style={styles.succesLien}><Tr>{"Saisir mon code de vérification"}</Tr></Text>
              <Icon name="arrow-forward" size={13} />
            </Pressable>
          </View>
        ) : null}
        {erreurCode ? <Erreur texte={erreurCode} /> : null}
      </View>

      {erreur ? <Erreur texte={erreur} /> : null}
      {enregistre ? (
        <View style={styles.ligneIconeTexte}>
          <Icon name="check-circle" size={15} color="#6ee7b7" />
          <Text style={styles.succesTitre}><Tr>{"Profil enregistré."}</Tr></Text>
        </View>
      ) : null}

      <View style={styles.actionsForm}>
        <Pressable onPress={annuler} style={styles.annuler}>
          <Text style={styles.annulerTxt}><Tr>{"Annuler"}</Tr></Text>
        </Pressable>
        <Pressable onPress={() => { setErreur(null); setEnregistre(false); enregistrer.mutate(); }} disabled={enregistrer.isPending}>
          <LinearGradient colors={[ROUGE, "#EF101B", "#B80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.enregistrer, enregistrer.isPending && { opacity: 0.5 }]}>
            <Text style={styles.enregistrerTxt}>{enregistrer.isPending ? Tauto("Enregistrement…") : Tauto("Enregistrer")}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

/** Parrainage voyageur : code, copie du lien et partage WhatsApp (comme le site). */
function ParrainageSheet({ visible, code, onClose }: { visible: boolean; code: string; onClose: () => void }) {
  const { Tauto } = useT();
  const [copie, setCopie] = useState(false);
  const lien = `${API_URL}/r/${encodeURIComponent(code)}`;
  const texte = `Rejoins-moi sur OTELIX et découvre les plus beaux hôtels et résidences ! Utilise mon code ${code} ou inscris-toi ici : ${lien}`;

  const copier = async () => {
    await Clipboard.setStringAsync(lien).catch(() => {});
    setCopie(true);
    setTimeout(() => setCopie(false), 3000);
  };

  const whatsapp = () => {
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texte)}`).catch(() => {
      Share.share({ message: texte }).catch(() => {});
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Parrainage Voyageur" subtitle="+50 points par premier séjour de filleul" icon="group-add">
      <Text style={styles.texte}>
        <Tr>{"Partagez votre lien exclusif. Dès qu'un proche effectue sa réservation, vous recevez automatiquement vos points bonus."}</Tr>
      </Text>
      <View style={styles.code}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.codeLabel}><Tr>{"Votre Code"}</Tr></Text>
          <Text style={styles.codeValeur} selectable numberOfLines={1}>{code}</Text>
        </View>
        <Pressable onPress={copier} style={styles.copier}>
          <Text style={styles.copierTxt}>{copie ? Tauto("Copié !") : Tauto("Copier")}</Text>
        </Pressable>
      </View>
      <Pressable onPress={whatsapp} style={styles.whatsapp}>
        <Icon name="share" size={18} color={colors.black} />
        <Text style={styles.whatsappTxt}><Tr>{"Partager sur WhatsApp"}</Tr></Text>
      </Pressable>
    </Sheet>
  );
}

function Erreur({ texte }: { texte: string }) {
  return (
    <View style={styles.erreurBloc}>
      <Icon name="error" size={15} color="#fca5a5" />
      <Text style={styles.erreurTxt}>{texte}</Text>
    </View>
  );
}

function Groupe({ titre, children }: { titre?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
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
      dernier
    />
  );
}

function Ligne({
  icon,
  titre,
  detail,
  valeur,
  badge,
  couleur,
  fond,
  danger = false,
  dernier = false,
  onPress,
}: {
  icon: IconName;
  titre: string;
  detail?: string;
  valeur?: string;
  badge?: string;
  couleur?: string;
  fond?: string;
  danger?: boolean;
  dernier?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.ligne, dernier && { borderBottomWidth: 0 }, pressed && { backgroundColor: "rgba(255,255,255,0.03)" }]} accessibilityRole="button">
      <View
        style={[
          styles.ligneIcon,
          fond ? { backgroundColor: fond, borderColor: fond } : null,
          danger && { backgroundColor: "rgba(239,68,68,0.1)", borderColor: "rgba(239,68,68,0.2)" },
        ]}
      >
        <Icon name={icon} size={17} color={danger ? "#f87171" : couleur ?? colors.white85} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.ligneTitre, danger && { color: "#f87171" }]} numberOfLines={1}><Tr>{titre}</Tr></Text>
        {detail ? <Text style={styles.ligneDetail} numberOfLines={1}><Tr>{detail}</Tr></Text> : null}
      </View>
      {badge ? <Text style={styles.badge} numberOfLines={1}>{badge}</Text> : null}
      {valeur ? <Text style={styles.ligneValeur} numberOfLines={1}>{valeur}</Text> : null}
      <Icon name="chevron-right" size={17} color="rgba(255,255,255,0.3)" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#12131D" },
  intro: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, marginTop: -8 },
  formulaire: { gap: 14 },
  formTitre: { flexDirection: "row", alignItems: "center", gap: 6 },
  formTitreTxt: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.8 },
  label: { color: colors.white85, fontFamily: fonts.interSemiBold, fontSize: 12 },
  aide: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 10, marginTop: 1 },
  champ: { flexDirection: "row", alignItems: "center", borderRadius: 12, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", paddingHorizontal: 12 },
  arobase: { color: ROSE, fontFamily: fonts.interBold, fontSize: 14, marginRight: 4 },
  saisie: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 13, paddingVertical: 10 },
  bloc: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.white10 },
  blocTete: { flexDirection: "row", alignItems: "center", gap: 10 },
  pastilleMode: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(229,0,10,0.15)", borderWidth: 1, borderColor: "rgba(229,0,10,0.3)" },
  pastilleModeTxt: { color: ROSE, fontFamily: fonts.interBold, fontSize: 11 },
  modes: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 },
  mode: { width: "48.5%", flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10 },
  modeActif: { backgroundColor: "rgba(229,0,10,0.2)", borderColor: ROUGE },
  modeIcone: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  modeLabel: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  modeDetail: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 10, marginTop: 1 },
  securite: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10 },
  securiteIcone: { width: 32, height: 32, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: colors.white10, alignItems: "center", justifyContent: "center" },
  securiteTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  petitBouton: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.15)" },
  petitBoutonTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  succes: { gap: 6, padding: 12, borderRadius: 16, backgroundColor: "rgba(16,185,129,0.15)", borderWidth: 1, borderColor: "rgba(16,185,129,0.3)" },
  ligneIconeTexte: { flexDirection: "row", alignItems: "center", gap: 6 },
  succesTitre: { flex: 1, color: "#6ee7b7", fontFamily: fonts.interSemiBold, fontSize: 12 },
  succesTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11, lineHeight: 16 },
  succesLien: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11, textDecorationLine: "underline" },
  erreurBloc: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: "rgba(239,68,68,0.15)", borderWidth: 1, borderColor: "rgba(239,68,68,0.3)" },
  erreurTxt: { flex: 1, color: "#fca5a5", fontFamily: fonts.inter, fontSize: 12 },
  actionsForm: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.white10 },
  annuler: { paddingHorizontal: 16, paddingVertical: 10 },
  annulerTxt: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12 },
  enregistrer: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12 },
  enregistrerTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  groupeTitre: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8, paddingHorizontal: 8 },
  groupe: { borderRadius: 16, overflow: "hidden", backgroundColor: "#0c0d14", borderWidth: 1, borderColor: colors.white08 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.06)" },
  ligneIcon: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  ligneTitre: { color: "rgba(255,255,255,0.9)", fontFamily: fonts.interSemiBold, fontSize: 12 },
  ligneDetail: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 10, marginTop: 1 },
  ligneValeur: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, maxWidth: 110 },
  badge: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden", backgroundColor: colors.white10, borderWidth: 1, borderColor: colors.white20, maxWidth: 110 },
  texte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18, textAlign: "center" },
  code: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.5)", borderWidth: 1, borderColor: colors.white10 },
  codeLabel: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
  codeValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, marginTop: 2 },
  copier: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 12, backgroundColor: colors.white10 },
  copierTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  whatsapp: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, borderRadius: 16, backgroundColor: "#25D366" },
  whatsappTxt: { color: colors.black, fontFamily: fonts.interBold, fontSize: 12 },
  vide: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 24 },
  item: { padding: 14, gap: 6, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.4)", borderWidth: 1, borderColor: colors.white10 },
  itemHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  itemTitre: { flex: 1, color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  itemTexteFort: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  itemTexte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  itemDate: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 10 },
  note: { flexDirection: "row", alignItems: "center", gap: 3 },
  noteText: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 12 },
  reponse: { padding: 10, gap: 4, borderRadius: 12, backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1, borderColor: "rgba(245,158,11,0.3)" },
  reponseTitre: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 11 },
  abo: { flexDirection: "row", alignItems: "center", gap: 12 },
  aboLogo: { width: 42, height: 42, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
});
