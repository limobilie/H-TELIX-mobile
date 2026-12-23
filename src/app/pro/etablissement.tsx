import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  geocoderAdresse,
  useAvisHotel,
  useEnregistrerFiche,
  useFicheHotel,
  useRepondreAvis,
  type AvisHotel,
  type FicheHotel,
} from "@/hooks/pro-etablissement";
import { alerte } from "@/lib/alerte";
import { hrefWeb } from "@/lib/espaces";
import { dateCourte } from "@/lib/format";
import { choisirPhotoHotel } from "@/lib/photoHotel";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/* ── Listes reprises de web/app/admin/mon-etablissement (à garder alignées) ── */

// Libellés stockés tels quels dans hotels.type_etablissement (badge de la fiche publique).
const TYPES = [
  "Hôtel", "Hôtels économiques", "Business", "Luxe", "Boutique Hôtel", "Résidences hôtelières",
  "Appart'hôtel", "Résidence meublée", "Studios", "Appartements", "Maisons", "Villas privées",
  "Maisons de vacances", "Auberges", "Chambres d'hôtes & Gîtes", "Resorts", "Complexe / Resort",
  "Villages de vacances", "Écolodges", "Camping", "Bungalows", "Lodge Safari", "Bateaux", "Péniches",
  "Autres logements atypiques",
];

const PAYS = [
  "Côte d'Ivoire", "Sénégal", "Mali", "Burkina Faso", "Togo", "Bénin",
  "Ghana", "Cameroun", "Nigeria", "Guinée", "Niger", "Gabon",
];

// HOTEL_FEATURE_META de web/lib/hotels-data.ts (icônes Material équivalentes).
const EQUIPEMENTS: { cle: string; libelle: string; icone: IconName }[] = [
  { cle: "spa", libelle: "Spa & Bien-être", icone: "spa" },
  { cle: "pool", libelle: "Piscine", icone: "pool" },
  { cle: "restaurant", libelle: "Restaurant", icone: "restaurant" },
  { cle: "gym", libelle: "Fitness center", icone: "fitness-center" },
  { cle: "conference", libelle: "Salles de conférence", icone: "meeting-room" },
  { cle: "parking", libelle: "Parking privé", icone: "local-parking" },
  { cle: "bar", libelle: "Bar & Lounge", icone: "local-bar" },
  { cle: "airport", libelle: "Navette aéroport", icone: "airport-shuttle" },
  { cle: "kids", libelle: "Club enfants", icone: "child-care" },
  { cle: "laundry", libelle: "Blanchisserie", icone: "local-laundry-service" },
];
// Équipement saisi par l'hôtel : stocké dans `features` avec ce préfixe (CUSTOM_FEATURE_PREFIX).
const PREFIXE_PERSO = "custom:";

// COMPLETION_KEYS du site : même calcul du pourcentage de profil complété.
const COMPLETION: { libelle: string; ok: (f: FicheHotel, nbChambres: number) => boolean }[] = [
  { libelle: "Nom de l'établissement", ok: (f) => !!f.nom },
  { libelle: "Type", ok: (f) => !!f.type_etablissement },
  { libelle: "Classement étoiles", ok: (f) => f.etoiles > 0 },
  { libelle: "Pays", ok: (f) => !!f.pays },
  { libelle: "Ville", ok: (f) => !!f.ville },
  { libelle: "Quartier", ok: (f) => !!f.quartier },
  { libelle: "Adresse", ok: (f) => !!f.adresse },
  { libelle: "Téléphone", ok: (f) => !!f.telephone },
  { libelle: "E-mail", ok: (f) => !!f.email },
  { libelle: "Description courte", ok: (f) => !!f.description },
  { libelle: "Description complète", ok: (f) => f.description_longue.length > 40 },
  { libelle: "Au moins 1 équipement", ok: (f) => f.features.length > 0 },
  { libelle: "Photo principale", ok: (f) => f.gallery.length > 0 || !!f.logo_url || !!f.cover_url },
  { libelle: "Au moins 1 chambre", ok: (_f, n) => n > 0 },
];

type Onglet = "identite" | "localisation" | "equipements" | "medias" | "avis";
const texteErreur = (e: unknown) => (e instanceof Error ? e.message : "Une erreur est survenue.");

/**
 * Mon Établissement (web/app/admin/mon-etablissement) : la fiche publique
 * de l'hôtel. Identité, localisation, équipements, photos, avis et
 * notoriété. Les chambres ont leur propre écran ; les deux vidéos de la
 * fiche se gèrent encore sur le site.
 */
export default function EtablissementScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const fiche = useFicheHotel(hotelId);
  const enregistrer = useEnregistrerFiche(hotelId);
  const params = useLocalSearchParams<{ onglet?: string }>();
  const [onglet, setOnglet] = useState<Onglet>(params.onglet === "avis" ? "avis" : "identite");
  const [brouillon, setBrouillon] = useState<FicheHotel | null>(null);
  const [modifie, setModifie] = useState(false);

  // Brouillon repris de chaque nouvelle fiche reçue, sauf pendant une saisie
  // non enregistrée (synchronisé pendant le rendu, pas dans un effet).
  const recue = fiche.data?.fiche;
  const [source, setSource] = useState<FicheHotel | undefined>(undefined);
  if (recue && recue !== source && !modifie) {
    setSource(recue);
    setBrouillon(recue);
  }

  const upd = (p: Partial<FicheHotel>) => { setBrouillon((b) => (b ? { ...b, ...p } : b)); setModifie(true); };
  const nbChambres = fiche.data?.nbChambres ?? 0;

  const sauver = () => {
    if (!brouillon) return;
    if (!brouillon.nom.trim()) { alerte(Tauto("Indiquez le nom de l'établissement.")); return; }
    enregistrer.mutate(brouillon, {
      onSuccess: () => { setModifie(false); alerte(Tauto("Enregistré !")); },
      onError: (e) => alerte(Tauto("Enregistrement impossible"), Tauto(texteErreur(e))),
    });
  };

  const faits = brouillon ? COMPLETION.filter((k) => k.ok(brouillon, nbChambres)) : [];
  const score = Math.round((faits.length / COMPLETION.length) * 100);
  const manquants = brouillon ? COMPLETION.filter((k) => !k.ok(brouillon, nbChambres)) : [];

  return (
    <EcranHotel
      titre="Mon Établissement"
      chargement={chargement || (Boolean(hotelId) && fiche.isLoading)}
      hotelId={hotelId}
      erreur={fiche.isError}
      onReessayer={() => { fiche.refetch(); }}
    >
      {brouillon ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 110 }} keyboardShouldPersistTaps="handled">
            <Text style={stylesPro.petit}>
              <Tr>{"Ces informations alimentent directement votre fiche publique sur OTELIX. Ce que vous renseignez ici, c'est ce que les clients voient."}</Tr>
            </Text>

            <View style={stylesPro.carte}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.titre}>{Tauto(`Profil complété à ${score}%`)}</Text>
                <Text style={[stylesPro.petit, score === 100 && { color: colors.success }]}>
                  {score === 100 ? Tauto("Complet ✓") : `${faits.length}/${COMPLETION.length}`}
                </Text>
              </View>
              <View style={styles.jauge}>
                <View style={[styles.jaugePleine, { width: `${score}%`, backgroundColor: score === 100 ? colors.success : colors.otelixRed }]} />
              </View>
              {manquants.length ? (
                <Text style={stylesPro.petit}>{manquants.slice(0, 4).map((k) => Tauto(k.libelle)).join(" · ")}{manquants.length > 4 ? ` · +${manquants.length - 4}` : ""}</Text>
              ) : null}
            </View>

            <Puces
              valeur={onglet}
              onChange={setOnglet}
              options={[
                { cle: "identite" as const, libelle: "Identité" },
                { cle: "localisation" as const, libelle: "Localisation" },
                { cle: "equipements" as const, libelle: "Équipements" },
                { cle: "medias" as const, libelle: "Médias" },
                { cle: "avis" as const, libelle: "Avis & Notoriété" },
              ]}
            />

            {onglet === "identite" ? <Identite f={brouillon} upd={upd} /> : null}
            {onglet === "localisation" ? <Localisation f={brouillon} upd={upd} /> : null}
            {onglet === "equipements" ? <Equipements f={brouillon} upd={upd} /> : null}
            {onglet === "medias" ? <Medias f={brouillon} upd={upd} hotelId={hotelId} nbChambres={nbChambres} /> : null}
            {onglet === "avis" ? <Avis /> : null}
          </ScrollView>

          {onglet !== "avis" ? (
            <View style={[styles.barreBas, { paddingBottom: insets.bottom + 12 }]}>
              <Button label={modifie ? "Enregistrer" : "Enregistré"} onPress={sauver} loading={enregistrer.isPending} disabled={!modifie} />
            </View>
          ) : null}
        </KeyboardAvoidingView>
      ) : null}
    </EcranHotel>
  );
}

type PropsOnglet = { f: FicheHotel; upd: (p: Partial<FicheHotel>) => void };

function Identite({ f, upd }: PropsOnglet) {
  const { Tauto } = useT();
  const [choixType, setChoixType] = useState(false);
  return (
    <View style={[stylesPro.carte, { gap: 12 }]}>
      <Field label="Nom de l'établissement" value={f.nom} onChangeText={(v) => upd({ nom: v })} />
      <View style={{ gap: 6 }}>
        <Text style={styles.libelle}><Tr>Type</Tr></Text>
        <Pressable accessibilityRole="button" onPress={() => setChoixType(true)} style={styles.selecteur}>
          <Text style={styles.selecteurTexte}>{Tauto(f.type_etablissement || "Hôtel")}</Text>
          <Icon name="expand-more" size={20} color={colors.white50} />
        </Pressable>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.libelle}><Tr>Classement étoiles</Tr></Text>
        <View style={styles.etoiles}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n}`} hitSlop={6} onPress={() => upd({ etoiles: n })}>
              <Icon name={n <= f.etoiles ? "star" : "star-border"} size={32} color="#D4AF37" />
            </Pressable>
          ))}
        </View>
      </View>
      <Field label="Téléphone" keyboardType="phone-pad" value={f.telephone} onChangeText={(v) => upd({ telephone: v })} />
      <Field label="E-mail" keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={(v) => upd({ email: v })} />
      <Field label="Description courte" maxLength={160} value={f.description} onChangeText={(v) => upd({ description: v })} />
      <Text style={[stylesPro.petit, { textAlign: "right", marginTop: -6 }]}>{f.description.length}/160</Text>
      <Field
        label="Description complète"
        multiline
        textAlignVertical="top"
        style={{ minHeight: 140 }}
        value={f.description_longue}
        onChangeText={(v) => upd({ description_longue: v })}
      />

      <Sheet visible={choixType} onClose={() => setChoixType(false)} title={Tauto("Type")}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
          {TYPES.map((t) => (
            <Choice key={t} label={t} selected={f.type_etablissement === t} onPress={() => { upd({ type_etablissement: t }); setChoixType(false); }} />
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

function Localisation({ f, upd }: PropsOnglet) {
  const { Tauto } = useT();
  const [recherche, setRecherche] = useState(false);
  const localiser = async () => {
    const parties = [f.adresse, f.quartier, f.ville, f.pays].filter(Boolean);
    if (!parties.length) { alerte(Tauto("Renseignez d'abord la ville ou l'adresse.")); return; }
    setRecherche(true);
    try {
      const r = await geocoderAdresse(parties.join(", "));
      if (r) upd({ latitude: r.lat, longitude: r.lng });
      else alerte(Tauto("Adresse introuvable sur la carte. Précisez la ville ou le quartier."));
    } catch (e) {
      alerte(Tauto(texteErreur(e)));
    } finally {
      setRecherche(false);
    }
  };
  return (
    <View style={[stylesPro.carte, { gap: 12 }]}>
      <Text style={styles.libelle}><Tr>Pays</Tr></Text>
      <View style={styles.grillePays}>
        {PAYS.map((p) => (
          <Pressable key={p} accessibilityRole="radio" accessibilityState={{ selected: f.pays === p }} onPress={() => upd({ pays: p })}
            style={[styles.pays, f.pays === p && styles.paysActif]}>
            <Text style={[styles.paysTexte, f.pays === p && { color: colors.white }]}>{p}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Ville" value={f.ville} onChangeText={(v) => upd({ ville: v })} />
      <Field label="Quartier" value={f.quartier} onChangeText={(v) => upd({ quartier: v })} />
      <Field label="Adresse complète" value={f.adresse} onChangeText={(v) => upd({ adresse: v })} />
      <View style={styles.position}>
        <Icon name={f.latitude != null ? "location-on" : "location-off"} size={20} color={f.latitude != null ? colors.success : colors.white50} />
        <Text style={[stylesPro.detail, { flex: 1 }]}>
          {f.latitude != null && f.longitude != null
            ? `${Tauto("Position sur la carte")} : ${f.latitude.toFixed(5)}, ${f.longitude.toFixed(5)}`
            : Tauto("Position sur la carte non définie")}
        </Text>
      </View>
      <Button label="Placer sur la carte depuis l'adresse" variant="secondary" onPress={localiser} loading={recherche} />
    </View>
  );
}

function Equipements({ f, upd }: PropsOnglet) {
  const { Tauto } = useT();
  const [perso, setPerso] = useState("");
  const basculer = (cle: string) => upd({ features: f.features.includes(cle) ? f.features.filter((x) => x !== cle) : [...f.features, cle] });
  const ajouter = () => {
    const libelle = perso.trim();
    if (!libelle) return;
    const cle = `${PREFIXE_PERSO}${libelle}`;
    if (!f.features.includes(cle)) upd({ features: [...f.features, cle] });
    setPerso("");
  };
  const persos = f.features.filter((k) => k.startsWith(PREFIXE_PERSO));
  return (
    <View style={[stylesPro.carte, { gap: 8 }]}>
      {EQUIPEMENTS.map((e) => (
        <Choice
          key={e.cle}
          icon={e.icone}
          label={e.libelle}
          selected={f.features.includes(e.cle)}
          onPress={() => basculer(e.cle)}
        />
      ))}
      {persos.map((k) => (
        <Choice key={k} icon="check-circle" label={k.slice(PREFIXE_PERSO.length)} brut selected onPress={() => basculer(k)} />
      ))}
      <Field label="Autre équipement" value={perso} onChangeText={setPerso} onSubmitEditing={ajouter} returnKeyType="done" />
      <Button label="Ajouter" variant="secondary" onPress={ajouter} disabled={!perso.trim()} />
      <Text style={stylesPro.petit}>{Tauto("Touchez un équipement pour l'activer ou le retirer.")}</Text>
    </View>
  );
}

function Medias({ f, upd, hotelId, nbChambres }: PropsOnglet & { hotelId: string | null; nbChambres: number }) {
  const { Tauto } = useT();
  const [envoi, setEnvoi] = useState<string | null>(null);
  const envoyer = async (cle: string, chemin: string, appliquer: (url: string) => void) => {
    setEnvoi(cle);
    try {
      const url = await choisirPhotoHotel(hotelId, chemin);
      if (url) appliquer(url);
    } catch (e) {
      alerte(Tauto(texteErreur(e)));
    } finally {
      setEnvoi(null);
    }
  };
  const principale = f.gallery[0] ?? null;
  const autres = f.gallery.slice(1);
  return (
    <View style={{ gap: 14 }}>
      <View style={[stylesPro.carte, { gap: 12 }]}>
        <Text style={stylesPro.titre}><Tr>Logo et couverture</Tr></Text>
        <Vignette libelle="Logo" url={f.logo_url} carree chargement={envoi === "logo"}
          onChoisir={() => envoyer("logo", "logo", (u) => upd({ logo_url: u }))}
          onRetirer={f.logo_url ? () => upd({ logo_url: null }) : undefined} />
        <Vignette libelle="Photo de couverture" url={f.cover_url} chargement={envoi === "cover"}
          onChoisir={() => envoyer("cover", "cover", (u) => upd({ cover_url: u }))}
          onRetirer={f.cover_url ? () => upd({ cover_url: null }) : undefined} />
      </View>

      <View style={[stylesPro.carte, { gap: 12 }]}>
        <Text style={stylesPro.titre}><Tr>Photos de la fiche</Tr></Text>
        <Vignette libelle="Photo principale" url={principale} chargement={envoi === "principale"}
          onChoisir={() => envoyer("principale", "gallery", (u) => upd({ gallery: [u, ...autres] }))}
          onRetirer={principale ? () => upd({ gallery: autres }) : undefined} />
        {autres.map((u, i) => (
          <Vignette key={`${u}-${i}`} libelle={`${Tauto("Photo")} ${i + 2}`} brut url={u} chargement={false}
            onChoisir={() => envoyer(`autre-${i}`, "gallery", (n) => upd({ gallery: f.gallery.map((x, j) => (j === i + 1 ? n : x)) }))}
            onRetirer={() => upd({ gallery: f.gallery.filter((_, j) => j !== i + 1) })} />
        ))}
        <Button
          label="Ajouter une photo"
          variant="secondary"
          loading={envoi === "ajout"}
          disabled={!principale}
          onPress={() => envoyer("ajout", "gallery", (u) => upd({ gallery: [...f.gallery, u] }))}
        />
      </View>

      <View style={[stylesPro.carte, { gap: 8 }]}>
        <Text style={stylesPro.titre}>{Tauto("Chambres")} · {nbChambres}</Text>
        <Text style={stylesPro.petit}><Tr>Statuts, tarifs et fiches des chambres se gèrent dans le module Chambres.</Tr></Text>
        <Button label="Ouvrir les chambres" variant="secondary" onPress={() => router.push("/pro/chambres" as never)} />
      </View>

      <View style={[stylesPro.carte, { gap: 8 }]}>
        <Text style={stylesPro.titre}><Tr>Vidéos de la fiche</Tr></Text>
        <Text style={stylesPro.petit}><Tr>{"Les deux vidéos de présentation, leurs légendes et leur boost se gèrent sur la page web de l'établissement."}</Tr></Text>
        <Button label="Gérer les vidéos" variant="secondary" onPress={() => router.push(hrefWeb("/admin/mon-etablissement", "Mon Établissement") as never)} />
      </View>
    </View>
  );
}

function Vignette({
  libelle, url, carree = false, brut = false, chargement, onChoisir, onRetirer,
}: {
  libelle: string; url: string | null; carree?: boolean; brut?: boolean; chargement: boolean; onChoisir: () => void; onRetirer?: () => void;
}) {
  const { Tauto } = useT();
  return (
    <View style={styles.vignette}>
      <View style={[styles.apercu, carree && { width: 72 }]}>
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="image" size={24} color={colors.white50} />}
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={stylesPro.detail}>{brut ? libelle : Tauto(libelle)}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label={url ? "Remplacer" : "Choisir"} variant="secondary" onPress={onChoisir} loading={chargement} />
          {onRetirer ? <Button label="Retirer" variant="ghost" onPress={onRetirer} /> : null}
        </View>
      </View>
    </View>
  );
}

function Avis() {
  const { Tauto } = useT();
  const avis = useAvisHotel();
  const repondre = useRepondreAvis();
  const [cible, setCible] = useState<AvisHotel | null>(null);
  const [texte, setTexte] = useState("");

  if (avis.isLoading) return <Text style={stylesPro.vide}><Tr>Chargement…</Tr></Text>;
  if (avis.isError || !avis.data) {
    return <Button label="Réessayer" variant="secondary" onPress={() => { avis.refetch(); }} />;
  }
  const { stats, engagement } = avis.data;

  const envoyer = () => {
    if (!cible || !texte.trim()) return;
    repondre.mutate(
      { review_id: cible.id, reponse_hotel: texte.trim() },
      {
        onSuccess: () => { setCible(null); setTexte(""); },
        onError: (e) => alerte(Tauto(texteErreur(e))),
      },
    );
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.kpis}>
        <Kpi libelle="Note Moyenne" valeur={stats.totalReviews ? stats.averageRating.toFixed(1) : "—"} detail={`${stats.totalReviews} ${Tauto("avis certifiés")}`} />
        <Kpi libelle="Ajouts Favoris" valeur={String(engagement.favoritesCount)} detail={Tauto("Voyageurs intéressés")} />
      </View>
      <View style={styles.kpis}>
        <Kpi libelle="Vues Vidéos" valeur={String(engagement.viewsCount)} detail={Tauto("Lectures qualifiées")} />
        <Kpi libelle="Commentaires" valeur={String(engagement.commentsCount)} />
      </View>

      <Text style={stylesPro.section}><Tr>Avis des voyageurs</Tr></Text>
      {avis.data.avis.length === 0 ? <Text style={stylesPro.vide}><Tr>Aucun avis pour le moment.</Tr></Text> : null}
      {avis.data.avis.map((r) => (
        <View key={r.id} style={stylesPro.carte}>
          <View style={stylesPro.ligne}>
            <Text style={stylesPro.titre}>{r.client_nom?.replace(/^@/, "") || Tauto("Client vérifié")}</Text>
            <View style={styles.note}>
              <Icon name="star" size={14} color="#D4AF37" />
              <Text style={styles.noteTexte}>{r.rating_global != null ? Number(r.rating_global).toFixed(1) : "—"}</Text>
            </View>
          </View>
          <Text style={stylesPro.petit}>{dateCourte(r.created_at)}</Text>
          <Text style={stylesPro.detail}>{r.commentaire?.trim() || Tauto("Aucun commentaire écrit.")}</Text>
          <Text style={stylesPro.petit}>
            {[
              ["Propreté", r.rating_proprete], ["Confort", r.rating_confort], ["Service", r.rating_service], ["Qualité/prix", r.rating_qualite_prix],
            ].filter(([, n]) => n != null).map(([l, n]) => `${Tauto(String(l))} ${n}`).join(" · ")}
          </Text>
          {r.reponse_hotel ? (
            <View style={styles.reponse}>
              <Text style={[stylesPro.petit, { color: colors.success }]}><Tr>{"Réponse officielle de l'établissement"}</Tr></Text>
              <Text style={stylesPro.detail}>{r.reponse_hotel}</Text>
            </View>
          ) : null}
          <View style={stylesPro.actions}>
            <Button
              label={r.reponse_hotel ? "Modifier la réponse" : "Répondre"}
              variant="secondary"
              onPress={() => { setCible(r); setTexte(r.reponse_hotel ?? ""); }}
            />
          </View>
        </View>
      ))}

      {engagement.comments.length ? (
        <>
          <Text style={stylesPro.section}><Tr>Commentaires sur vos vidéos</Tr></Text>
          {engagement.comments.map((c) => (
            <View key={c.id} style={stylesPro.carte}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.titre}>{c.author}</Text>
                <Text style={stylesPro.petit}>{c.createdAt}</Text>
              </View>
              <Text style={stylesPro.detail}>{c.content}</Text>
            </View>
          ))}
        </>
      ) : null}

      <Sheet visible={Boolean(cible)} onClose={() => setCible(null)} title={Tauto("Rédiger votre réponse officielle")}>
        <View style={{ gap: 12 }}>
          <Field label="Réponse" multiline textAlignVertical="top" style={{ minHeight: 120 }} value={texte} onChangeText={setTexte} />
          <Button label="Publier la réponse" onPress={envoyer} loading={repondre.isPending} disabled={!texte.trim()} />
        </View>
      </Sheet>
    </View>
  );
}

function Kpi({ libelle, valeur, detail }: { libelle: string; valeur: string; detail?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
      <Text style={styles.kpiValeur} numberOfLines={1}>{valeur}</Text>
      {detail ? <Text style={stylesPro.petit} numberOfLines={1}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  jauge: { height: 8, borderRadius: 4, backgroundColor: colors.card, overflow: "hidden", marginVertical: 4 },
  jaugePleine: { height: "100%", borderRadius: 4 },
  libelle: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  selecteur: { minHeight: 50, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selecteurTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  etoiles: { flexDirection: "row", gap: 6 },
  grillePays: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pays: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  paysActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  paysTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  position: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.card },
  vignette: { flexDirection: "row", alignItems: "center", gap: 12 },
  apercu: { width: 110, height: 72, borderRadius: 12, backgroundColor: colors.card, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  barreBas: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.background, borderTopWidth: 1, borderTopColor: colors.white10 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 20 },
  note: { flexDirection: "row", alignItems: "center", gap: 4 },
  noteTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  reponse: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: "rgba(16,185,129,0.08)", borderLeftWidth: 2, borderLeftColor: colors.success },
});
