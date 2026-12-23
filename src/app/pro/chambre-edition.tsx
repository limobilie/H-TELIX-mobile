import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { iconeMaterial } from "@/components/hotels/BadgeEtablissement";
import { EcranHotel, ORDRE_CHAMBRE, STATUTS_CHAMBRE } from "@/components/pro/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { envoyerPhotoChambre, FORM_VIDE, useEnregistrerChambre, useFicheChambre, useSupprimerChambre, type FormChambre } from "@/hooks/pro-chambres";
import { useParametresVersement } from "@/hooks/pro-etablissement";
import { alerte } from "@/lib/alerte";
import { EQUIPEMENTS_CHAMBRE } from "@/lib/equipements-chambre";
import { fcfa } from "@/lib/format";
import { prixClientReservation } from "@/lib/pricing";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Ajout / modification d'une chambre en natif — port du formulaire de
 * web/app/admin/chambres (ChambreModal) : identification, tarification avec
 * répartition (prix client, commission OTELIX, net hôtel), présentation,
 * équipements, photos, statut, suppression. Paramètre `id` : modification.
 */
export default function EditionChambreScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { chargement, hotelId } = useHotelPro();
  const fiche = useFicheChambre(id);

  // Formulaire repris de la fiche reçue (synchronisé pendant le rendu).
  const [form, setForm] = useState<FormChambre | null>(id ? null : FORM_VIDE);
  if (id && !form && fiche.data) setForm(fiche.data);

  return (
    <EcranHotel
      titre={id ? "Modifier la chambre" : "Ajouter une chambre"}
      chargement={chargement || (Boolean(id) && fiche.isLoading)}
      hotelId={hotelId}
      erreur={Boolean(id) && fiche.isError}
      onReessayer={() => { fiche.refetch(); }}
    >
      {form && hotelId ? <Formulaire id={id} hotelId={hotelId} form={form} setForm={setForm} /> : null}
    </EcranHotel>
  );
}

function Formulaire({ id, hotelId, form, setForm }: { id?: string; hotelId: string; form: FormChambre; setForm: (f: FormChambre) => void }) {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const enregistrer = useEnregistrerChambre(hotelId);
  const supprimer = useSupprimerChambre(hotelId);
  const versement = useParametresVersement();
  const [autre, setAutre] = useState("");
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [apercu, setApercu] = useState<"nuit" | "mensuel" | "heure">("nuit");

  const upd = (p: Partial<FormChambre>) => setForm({ ...form, ...p });
  const basculer = (cle: string) =>
    upd({ features: form.features.includes(cle) ? form.features.filter((f) => f !== cle) : [...form.features, cle] });
  const ajouterAutre = () => {
    const v = autre.trim();
    if (!v || form.features.includes(v)) return;
    upd({ features: [...form.features, v] });
    setAutre("");
  };

  const choisirPhoto = async (cible: "couverture" | "galerie") => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { alerte(Tauto("Autorisez l'accès à vos photos.")); return; }
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: true, aspect: [4, 3] });
      if (r.canceled || !r.assets[0]) return;
      setEnvoi(cible);
      const url = await envoyerPhotoChambre(hotelId, form.numero, cible === "couverture" ? "cover" : `g${form.gallery.length}`, r.assets[0]);
      setForm(cible === "couverture" ? { ...form, photo_url: url } : { ...form, gallery: [...form.gallery, url] });
    } catch (e) {
      alerte(Tauto("Envoi de la photo impossible"), e instanceof Error ? Tauto(e.message) : undefined);
    } finally {
      setEnvoi(null);
    }
  };

  const valider = () => {
    if (!form.numero.trim()) return setErreur(T("Le numéro de chambre est obligatoire."));
    if (!form.type.trim()) return setErreur(T("Le type de chambre est obligatoire."));
    if (form.tarif_nuit < 0) return setErreur(T("Le tarif par nuit ne peut pas être négatif."));
    if (form.capacite < 1) return setErreur(T("La capacité doit être d'au moins 1 personne."));
    setErreur(null);
    enregistrer.mutate(
      { id, form },
      {
        onSuccess: () => { alerte(Tauto(id ? "Chambre enregistrée." : "Chambre ajoutée.")); router.back(); },
        onError: (e) => setErreur(e instanceof Error ? Tauto(e.message) : T("Erreur lors de l'enregistrement.")),
      },
    );
  };

  const confirmerSuppression = () => {
    if (!id) return;
    alerte(Tauto("Supprimer la chambre {n} ?").replace("{n}", form.numero), Tauto("Cette action est définitive."), [
      { text: Tauto("Annuler"), style: "cancel" },
      {
        text: Tauto("Supprimer"),
        style: "destructive",
        onPress: () =>
          supprimer.mutate(id, {
            onSuccess: () => router.back(),
            onError: (e) => alerte(Tauto("Échec de la suppression."), e instanceof Error ? Tauto(e.message) : undefined),
          }),
      },
    ]);
  };

  // Répartition du tarif (barème du mode de versement de l'hôtel, comme le site).
  const mode = versement.data?.mode_versement ?? "mobile_money";
  const virement = mode === "virement_civ" || mode === "virement_international";
  const base = apercu === "mensuel" ? form.tarif_mensuel ?? 0 : apercu === "heure" ? form.tarif_heure ?? 0 : form.tarif_nuit;
  const prix = prixClientReservation(base, mode);
  const enCours = enregistrer.isPending || supprimer.isPending;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Section icone="meeting-room" titre="Identification" sousTitre="Numéro, type et emplacement">
          <View style={styles.deux}>
            <Champ libelle="Numéro de chambre *" valeur={form.numero} onChange={(v) => upd({ numero: v })} placeholder="Ex : 101" />
            <Champ libelle="Type de chambre *" valeur={form.type} onChange={(v) => upd({ type: v })} placeholder="Ex : Suite Deluxe" />
          </View>
          <View style={styles.deux}>
            <Compteur libelle="Étage" valeur={form.etage} min={0} max={50} onChange={(v) => upd({ etage: v })} />
            <Compteur libelle="Capacité (pers.)" valeur={form.capacite} min={1} max={30} onChange={(v) => upd({ capacite: v })} />
          </View>
          <View style={styles.deux}>
            <Champ libelle="Surface (m²)" valeur={form.surface == null ? "" : String(form.surface)} onChange={(v) => upd({ surface: v ? parseFloat(v.replace(",", ".")) || null : null })} placeholder="Optionnel" numerique />
            <Champ libelle="Literie" valeur={form.lits} onChange={(v) => upd({ lits: v })} placeholder="Ex : 1 lit king size" />
          </View>
        </Section>

        <Section icone="payments" titre="Tarification" sousTitre="Au moins le tarif par nuit est recommandé">
          <Champ libelle="Tarif / nuit (FCFA) *" valeur={form.tarif_nuit ? String(form.tarif_nuit) : ""} onChange={(v) => upd({ tarif_nuit: parseInt(v.replace(/\D/g, ""), 10) || 0 })} placeholder="0" numerique />
          <View style={styles.deux}>
            <Champ libelle="Tarif / mois" valeur={form.tarif_mensuel == null ? "" : String(form.tarif_mensuel)} onChange={(v) => upd({ tarif_mensuel: v ? parseInt(v.replace(/\D/g, ""), 10) || null : null })} placeholder="Optionnel" numerique />
            <Champ libelle="Tarif / heure" valeur={form.tarif_heure == null ? "" : String(form.tarif_heure)} onChange={(v) => upd({ tarif_heure: v ? parseInt(v.replace(/\D/g, ""), 10) || null : null })} placeholder="Optionnel" numerique />
          </View>

          <View style={styles.repartition}>
            <View style={styles.repartitionEntete}>
              <Text style={styles.repartitionTitre}><Tr>{"Répartition du tarif"}</Tr></Text>
              <View style={styles.bascule}>
                {(["nuit", "mensuel", "heure"] as const)
                  .filter((m) => m === "nuit" || (m === "mensuel" ? form.tarif_mensuel : form.tarif_heure))
                  .map((m) => (
                    <Pressable key={m} onPress={() => setApercu(m)} style={[styles.basculeBouton, apercu === m && styles.basculeActif]}>
                      <Text style={styles.basculeTexte}><Tr>{m === "nuit" ? "Par nuit" : m === "mensuel" ? "Par mois" : "Par heure"}</Tr></Text>
                    </Pressable>
                  ))}
              </View>
            </View>
            {base > 0 ? (
              <>
                <Montant libelle="Prix payé par le client" valeur={fcfa(prix.prixClient)} note="Votre tarif + frais de service OTELIX" />
                <Montant libelle="Commission OTELIX" valeur={`+${fcfa(prix.fraisService)}`} note={virement ? "3 % + 2 000 F (virement bancaire)" : "5 % (Mobile Money)"} couleur="#f59e0b" />
                <Montant libelle="Votre net reversé" valeur={fcfa(prix.prixHebergement)} note="100 % de votre tarif, viré sur votre compte établissement" couleur="#34d399" />
              </>
            ) : (
              <Text style={styles.aide}><Tr>{"Indiquez un tarif pour afficher la répartition (commission OTELIX et net hôtel)."}</Tr></Text>
            )}
          </View>
        </Section>

        <Section icone="auto-awesome" titre="Présentation" sousTitre="Ce que verront les clients">
          <Champ libelle="Accroche" valeur={form.tagline} onChange={(v) => upd({ tagline: v.slice(0, 80) })} placeholder="Ex : Vue panoramique sur le lagon" />
          <Champ libelle="Description" valeur={form.description} onChange={(v) => upd({ description: v })} placeholder="Décrivez l'ambiance, la vue, les particularités de cette chambre…" multiligne />
          <Text style={styles.libelle}><Tr>{"Équipements"}</Tr></Text>
          <View style={styles.puces}>
            {Object.entries(EQUIPEMENTS_CHAMBRE).map(([cle, m]) => {
              const actif = form.features.includes(cle);
              return (
                <Pressable key={cle} onPress={() => basculer(cle)} style={[styles.puce, actif && styles.puceActive]}>
                  <Icon name={iconeMaterial(m.icon, "check")} size={14} color={actif ? colors.white : colors.white70} />
                  <Text style={[styles.puceTexte, actif && { color: colors.white }]}><Tr>{m.label}</Tr></Text>
                </Pressable>
              );
            })}
            {form.features.filter((f) => !(f in EQUIPEMENTS_CHAMBRE)).map((f) => (
              <Pressable key={f} onPress={() => basculer(f)} style={[styles.puce, styles.puceActive]}>
                <Text style={[styles.puceTexte, { color: colors.white }]}>{f}</Text>
                <Icon name="close" size={12} color={colors.white} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={[styles.boite, { flex: 1 }]}>
              <TextInput value={autre} onChangeText={setAutre} onSubmitEditing={ajouterAutre} placeholder={T("Autre équipement…")} placeholderTextColor={colors.white50} style={styles.saisie} returnKeyType="done" />
            </View>
            <Pressable onPress={ajouterAutre} style={styles.ajouter} accessibilityLabel={T("Ajouter")}>
              <Icon name="add" size={20} />
            </Pressable>
          </View>
        </Section>

        <Section icone="photo-camera" titre="Photos" sousTitre="La photo de couverture est celle affichée en premier">
          <Pressable onPress={() => choisirPhoto("couverture")} style={styles.couverture} disabled={Boolean(envoi)}>
            {form.photo_url ? <Image source={{ uri: form.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <View style={[styles.couvertureVoile, form.photo_url ? null : { backgroundColor: "transparent" }]}>
              {envoi === "couverture" ? <ActivityIndicator color={colors.white} /> : <Icon name={form.photo_url ? "edit" : "add-a-photo"} size={24} />}
              <Text style={styles.couvertureTexte}><Tr>{form.photo_url ? "Changer la photo de couverture" : "Ajouter la photo de couverture"}</Tr></Text>
            </View>
          </Pressable>
          <Text style={styles.libelle}><Tr>{"Galerie"}</Tr></Text>
          <View style={styles.galerie}>
            {form.gallery.map((url) => (
              <View key={url} style={styles.vignette}>
                <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                <Pressable onPress={() => upd({ gallery: form.gallery.filter((g) => g !== url) })} style={styles.retirer} hitSlop={6} accessibilityLabel={T("Retirer")}>
                  <Icon name="close" size={13} />
                </Pressable>
              </View>
            ))}
            <Pressable onPress={() => choisirPhoto("galerie")} style={[styles.vignette, styles.vignetteAjout]} disabled={Boolean(envoi)}>
              {envoi === "galerie" ? <ActivityIndicator color={colors.white} /> : <Icon name="add-photo-alternate" size={24} color={colors.white70} />}
            </Pressable>
          </View>
        </Section>

        <Section icone="toggle-on" titre="Statut">
          <View style={styles.puces}>
            {ORDRE_CHAMBRE.map((s) => {
              const st = STATUTS_CHAMBRE[s];
              const actif = form.statut === s;
              return (
                <Pressable key={s} onPress={() => upd({ statut: s })} style={[styles.statut, actif && { borderColor: colors.otelixRed, backgroundColor: "rgba(229,0,10,0.1)" }]}>
                  <View style={[styles.point, { backgroundColor: st.couleur }]} />
                  <Text style={[styles.puceTexte, actif && { color: colors.white }]}><Tr>{st.libelle}</Tr></Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        {id ? (
          <Pressable onPress={confirmerSuppression} disabled={enCours} style={styles.supprimer}>
            <Icon name="delete-outline" size={18} color="#FF4D55" />
            <Text style={styles.supprimerTexte}><Tr>{"Supprimer cette chambre"}</Tr></Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Pied — toujours visible */}
      <View style={[styles.pied, { paddingBottom: insets.bottom + 12 }]}>
        {erreur ? (
          <View style={styles.erreur}>
            <Icon name="error-outline" size={16} color="#FF4D55" />
            <Text style={styles.erreurTexte}>{erreur}</Text>
            {erreur.includes("Limite de") ? (
              <Pressable onPress={() => router.push("/pro/choisir-plan")}><Text style={styles.erreurLien}><Tr>{"Voir les plans"}</Tr></Text></Pressable>
            ) : null}
          </View>
        ) : null}
        <Pressable onPress={valider} disabled={enCours || Boolean(envoi)} style={({ pressed }) => [styles.enregistrer, (enCours || envoi) && { opacity: 0.6 }, pressed && { transform: [{ scale: 0.99 }] }]}>
          <LinearGradient colors={["#FF1E27", "#B80008"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.enregistrerFond}>
            {enregistrer.isPending ? <ActivityIndicator color={colors.white} /> : <Icon name={id ? "check" : "add"} size={18} />}
            <Text style={styles.enregistrerTexte}><Tr>{id ? "Enregistrer" : "Ajouter la chambre"}</Tr></Text>
          </LinearGradient>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Section({ icone, titre, sousTitre, children }: { icone: IconName; titre: string; sousTitre?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionEntete}>
        <View style={styles.sectionPuce}><Icon name={icone} size={16} color={colors.otelixRed} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitre}><Tr>{titre}</Tr></Text>
          {sousTitre ? <Text style={styles.sectionSous}><Tr>{sousTitre}</Tr></Text> : null}
        </View>
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

function Champ({ libelle, valeur, onChange, placeholder, numerique, multiligne }: { libelle: string; valeur: string; onChange: (v: string) => void; placeholder?: string; numerique?: boolean; multiligne?: boolean }) {
  const { Tauto } = useT();
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.libelle} numberOfLines={1}>{Tauto(libelle)}</Text>
      <View style={[styles.boite, multiligne && { minHeight: 96, alignItems: "flex-start", paddingVertical: 10 }]}>
        <TextInput
          value={valeur}
          onChangeText={onChange}
          placeholder={placeholder ? Tauto(placeholder) : undefined}
          placeholderTextColor={colors.white50}
          keyboardType={numerique ? "numeric" : "default"}
          multiline={multiligne}
          style={[styles.saisie, multiligne && { textAlignVertical: "top", minHeight: 76 }]}
        />
      </View>
    </View>
  );
}

function Compteur({ libelle, valeur, min, max, onChange }: { libelle: string; valeur: number; min: number; max: number; onChange: (v: number) => void }) {
  const { Tauto } = useT();
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.libelle} numberOfLines={1}>{Tauto(libelle)}</Text>
      <View style={[styles.boite, { justifyContent: "space-between", paddingHorizontal: 6 }]}>
        <Pressable onPress={() => onChange(Math.max(min, valeur - 1))} disabled={valeur <= min} style={[styles.pas, valeur <= min && { opacity: 0.4 }]} accessibilityLabel="−">
          <Icon name="remove" size={18} />
        </Pressable>
        <Text style={styles.compteurValeur}>{valeur}</Text>
        <Pressable onPress={() => onChange(Math.min(max, valeur + 1))} disabled={valeur >= max} style={[styles.pas, valeur >= max && { opacity: 0.4 }]} accessibilityLabel="+">
          <Icon name="add" size={18} />
        </Pressable>
      </View>
    </View>
  );
}

function Montant({ libelle, valeur, note, couleur }: { libelle: string; valeur: string; note: string; couleur?: string }) {
  return (
    <View style={[styles.montant, couleur ? { borderColor: `${couleur}55`, backgroundColor: `${couleur}12` } : null]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.montantLibelle, couleur ? { color: couleur } : null]}><Tr>{libelle}</Tr></Text>
        <Text style={styles.montantNote}><Tr>{note}</Tr></Text>
      </View>
      <Text style={[styles.montantValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
    </View>
  );
}

const CADRE = { borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.08)" } as const;

const styles = StyleSheet.create({
  section: { ...CADRE, padding: 14, gap: 12 },
  sectionEntete: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white15 },
  sectionPuce: { width: 30, height: 30, borderRadius: 9, backgroundColor: "rgba(229,0,10,0.12)", alignItems: "center", justifyContent: "center" },
  sectionTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  sectionSous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 1 },
  deux: { flexDirection: "row", gap: 10 },
  libelle: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  boite: { minHeight: 46, borderRadius: 12, paddingHorizontal: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10, flexDirection: "row", alignItems: "center" },
  saisie: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingVertical: 10 },
  pas: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  compteurValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  repartition: { ...CADRE, padding: 12, gap: 8, backgroundColor: "rgba(0,0,0,0.25)" },
  repartitionEntete: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" },
  repartitionTitre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  bascule: { flexDirection: "row", gap: 4, padding: 2, borderRadius: 10, backgroundColor: colors.white10 },
  basculeBouton: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  basculeActif: { backgroundColor: colors.otelixRed },
  basculeTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  montant: { ...CADRE, borderRadius: 12, padding: 12, flexDirection: "row", alignItems: "center", gap: 10 },
  montantLibelle: { color: colors.white70, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.6 },
  montantNote: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11, marginTop: 2 },
  montantValeur: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 16 },
  aide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 6 },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: "rgba(255,255,255,0.03)" },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  ajouter: { width: 46, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.white15, alignItems: "center", justifyContent: "center" },
  couverture: { height: 180, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderStyle: "dashed", borderColor: colors.white20, backgroundColor: "rgba(255,255,255,0.03)" },
  couvertureVoile: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "rgba(0,0,0,0.45)" },
  couvertureTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  galerie: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  vignette: { width: 92, height: 92, borderRadius: 12, overflow: "hidden", backgroundColor: colors.surface },
  vignetteAjout: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.white20, alignItems: "center", justifyContent: "center" },
  retirer: { position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center" },
  statut: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  point: { width: 8, height: 8, borderRadius: 4 },
  supprimer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 46, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,77,85,0.4)", backgroundColor: "rgba(229,0,10,0.06)" },
  supprimerTexte: { color: "#FF4D55", fontFamily: fonts.interBold, fontSize: 13 },
  pied: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white15, backgroundColor: colors.background },
  erreur: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: "rgba(229,0,10,0.12)" },
  erreurTexte: { flex: 1, color: "#FF8A90", fontFamily: fonts.interMedium, fontSize: 12 },
  erreurLien: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12, textDecorationLine: "underline" },
  enregistrer: { borderRadius: 14, overflow: "hidden" },
  enregistrerFond: { height: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  enregistrerTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14, textTransform: "uppercase", letterSpacing: 0.8 },
});
