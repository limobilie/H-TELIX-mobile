import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COULEURS_SA, EcranSuperadmin, initiales, PAYS_INDICATIFS, ROLE_INCONNU_SA, ROLES_SA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import {
  creerCommercialSA,
  inviterUtilisateurSA,
  majUtilisateurSA,
  roleAfficheSA,
  supprimerUtilisateurSA,
  useUtilisateursSA,
  type HotelSimpleSA,
  type ProfilUtilisateurSA,
} from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Ligne = {
  p: ProfilUtilisateurSA;
  nomComplet: string;
  role: string;
  hotelNom: string | null;
  suspendu: boolean;
};

const ONGLETS: { id: string; libelle: string; icone: IconName; couleur: string; filtre: (l: Ligne) => boolean }[] = [
  { id: "tous", libelle: "Tous", icone: "person", couleur: colors.white, filtre: () => true },
  { id: "actifs", libelle: "Actifs", icone: "check-circle", couleur: COULEURS_SA.emeraude, filtre: (l) => !l.suspendu },
  { id: "superadmin", libelle: "Super Admins", icone: "shield", couleur: COULEURS_SA.bleu, filtre: (l) => l.p.role === "superadmin" },
  { id: "hotel_admin", libelle: "Propriétaires", icone: "domain", couleur: "#d4d8e3", filtre: (l) => l.p.role === "hotel_admin" },
  { id: "hotel_staff", libelle: "Staff hôtel", icone: "person", couleur: COULEURS_SA.emeraude, filtre: (l) => l.p.role === "hotel_staff" },
  { id: "client", libelle: "Clients", icone: "person", couleur: "#9aa4b5", filtre: (l) => l.role === "client" },
  { id: "createur", libelle: "Créateurs", icone: "person", couleur: colors.hospitalityGold, filtre: (l) => l.role === "createur" },
  { id: "miss_we", libelle: "Miss Wê", icone: "person", couleur: "#db2777", filtre: (l) => l.role === "miss_we" },
  { id: "partenaire", libelle: "Partenaires", icone: "domain", couleur: "#14b8a6", filtre: (l) => l.p.role === "partenaire" },
  { id: "commercial", libelle: "Commerciaux", icone: "campaign", couleur: colors.otelixRed, filtre: (l) => l.p.role === "commercial" },
  { id: "comptable", libelle: "Comptables", icone: "receipt", couleur: "#0EA5A4", filtre: (l) => l.p.role === "comptable" },
  { id: "responsable_commercial", libelle: "Responsables commerciaux", icone: "person", couleur: COULEURS_SA.violet, filtre: (l) => l.p.role === "responsable_commercial" },
];

/**
 * Gestion des utilisateurs — portage de web/app/superadmin/utilisateurs :
 * compteurs par rôle, recherche, suspension, suppression et création
 * (invitation par email, ou compte commercial avec PIN).
 */
export default function SuperadminUtilisateurs() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ tab?: string }>();
  const q = useUtilisateursSA();
  const [onglet, setOnglet] = useState(params.tab ?? "tous");
  const [recherche, setRecherche] = useState("");
  const [occupeId, setOccupeId] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [creation, setCreation] = useState(false);

  const lignes: Ligne[] = useMemo(() => {
    const noms = Object.fromEntries((q.data?.hotels ?? []).map((h) => [h.id, h.nom]));
    return (q.data?.profiles ?? []).map((p) => ({
      p,
      nomComplet: `${p.prenom ?? ""} ${p.nom ?? ""}`.trim(),
      role: roleAfficheSA(p),
      hotelNom: p.hotel_id ? noms[p.hotel_id] ?? null : null,
      suspendu: Boolean(p.suspendu),
    }));
  }, [q.data]);

  const filtres = useMemo(() => {
    const r = recherche.trim().toLowerCase();
    const o = ONGLETS.find((x) => x.id === onglet) ?? ONGLETS[0];
    return lignes.filter((l) => {
      const okR = !r || l.nomComplet.toLowerCase().includes(r) || (l.p.email ?? "").toLowerCase().includes(r) || (l.hotelNom ?? "").toLowerCase().includes(r);
      return okR && o.filtre(l);
    });
  }, [lignes, recherche, onglet]);

  const rafraichir = () => qc.invalidateQueries({ queryKey: ["superadmin", "utilisateurs"] });

  const basculerSuspension = async (l: Ligne) => {
    setErreur(null);
    setOccupeId(l.p.id);
    try {
      await majUtilisateurSA(l.p.id, { suspendu: !l.suspendu });
      await rafraichir();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
    } finally {
      setOccupeId(null);
    }
  };

  const supprimer = (l: Ligne) =>
    alerte("Supprimer l'utilisateur", `${l.nomComplet}\n\n${T("Cette action est irréversible : le compte et son accès à la plateforme seront définitivement supprimés.")}`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          setErreur(null);
          setOccupeId(l.p.id);
          try {
            await supprimerUtilisateurSA(l.p.id);
            await rafraichir();
          } catch (e) {
            setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
          } finally {
            setOccupeId(null);
          }
        },
      },
    ]);

  const entete = (
    <View style={{ gap: 14 }}>
      <View style={styles.ligneEntre}>
        <Text style={styles.h1}><Tr>{"Gestion des Utilisateurs"}</Tr></Text>
        <Pressable onPress={() => setCreation(true)} style={styles.ajouter} accessibilityRole="button" accessibilityLabel={T("Créer un utilisateur")}>
          <Icon name="add" size={18} color={colors.white} />
          <Text style={styles.ajouterTexte}><Tr>{"Créer"}</Tr></Text>
        </Pressable>
      </View>
      {erreur ? (
        <View style={styles.erreur}>
          <Icon name="error" size={18} color="#f87171" />
          <Text style={styles.erreurTexte}>{erreur}</Text>
          <Pressable onPress={() => setErreur(null)} hitSlop={8}><Icon name="close" size={16} color="#f87171" /></Pressable>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {ONGLETS.map((o) => {
          const actif = onglet === o.id;
          return (
            <Pressable key={o.id} onPress={() => setOnglet(o.id)} style={[styles.onglet, actif && styles.ongletActif]} accessibilityRole="tab" accessibilityState={{ selected: actif }}>
              <View style={[styles.ongletRond, { backgroundColor: `${o.couleur}1F` }]}><Icon name={o.icone} size={16} color={o.couleur} /></View>
              <View>
                <Text style={styles.ongletNombre}>{lignes.filter(o.filtre).length}</Text>
                <Text style={styles.ongletLibelle} numberOfLines={1}><Tr>{o.libelle}</Tr></Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.recherche}>
        <Icon name="search" size={18} color={colors.white50} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          placeholder={T("Rechercher par nom, email, hôtel…")}
          placeholderTextColor={colors.white50}
          style={styles.rechercheChamp}
          autoCapitalize="none"
        />
      </View>
      <Text style={styles.compte}>{T("{count} utilisateur{plural}", { count: filtres.length, plural: filtres.length > 1 ? "s" : "" })}</Text>
    </View>
  );

  return (
    <EcranSuperadmin titre="Utilisateurs" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <FlatList
        data={filtres}
        keyExtractor={(l) => l.p.id}
        ListHeaderComponent={entete}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        ListEmptyComponent={<Text style={styles.vide}><Tr>{"Aucun utilisateur trouvé."}</Tr></Text>}
        initialNumToRender={15}
        renderItem={({ item: l }) => (
          <CarteUtilisateur
            l={l}
            occupe={occupeId === l.p.id}
            onOuvrir={() => router.push(`/pro/superadmin/utilisateur/${l.p.id}` as never)}
            onModifier={() => router.push(`/pro/superadmin/utilisateur/modifier/${l.p.id}` as never)}
            onSuspendre={() => basculerSuspension(l)}
            onSupprimer={() => supprimer(l)}
            onHotel={l.p.hotel_id ? () => router.push(`/pro/superadmin/hotel/${l.p.hotel_id}` as never) : undefined}
          />
        )}
      />
      {creation ? <FeuilleCreation hotels={q.data?.hotels ?? []} onClose={() => setCreation(false)} onCree={() => { setCreation(false); rafraichir(); }} /> : null}
    </EcranSuperadmin>
  );
}

/** Progression d'inscription d'un propriétaire (ProgressBar du web). */
function progression(p: ProfilUtilisateurSA): { pct: number; libelle: string } {
  const complete = !p.suspendu && Boolean(p.derniere_connexion);
  const etape = p.inscription_step || 1;
  if (complete) return { pct: 100, libelle: "Inscription complétée" };
  if (etape >= 6) return { pct: 99, libelle: "Attente confirmation email" };
  return { pct: etape * 17, libelle: `Étape ${etape} sur 6` };
}

function CarteUtilisateur({
  l,
  occupe,
  onOuvrir,
  onModifier,
  onSuspendre,
  onSupprimer,
  onHotel,
}: {
  l: Ligne;
  occupe: boolean;
  onOuvrir: () => void;
  onModifier: () => void;
  onSuspendre: () => void;
  onSupprimer: () => void;
  onHotel?: () => void;
}) {
  const { T } = useT();
  const rm = ROLES_SA[l.role] ?? ROLE_INCONNU_SA;
  const superadmin = l.p.role === "superadmin";
  const prog = l.p.role === "hotel_admin" ? progression(l.p) : null;
  return (
    <Pressable onPress={onOuvrir} style={({ pressed }) => [styles.carte, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={[styles.avatar, { backgroundColor: rm.couleur }]}>
          <Text style={styles.avatarTexte}>{initiales(l.nomComplet)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={styles.nom} numberOfLines={1}>{l.nomComplet || "—"}</Text>
          <Text style={styles.detail} numberOfLines={1}>{l.p.role === "commercial" ? l.p.telephone || "—" : l.p.email || "—"}</Text>
          <View style={styles.pastilles}>
            <View style={[styles.pastille, { backgroundColor: `${rm.couleur}1F` }]}>
              <Icon name={rm.icone} size={12} color={rm.couleur} />
              <Text style={[styles.pastilleTexte, { color: rm.couleur }]}>{T(rm.libelle)}</Text>
            </View>
            <View style={[styles.pastille, { backgroundColor: l.suspendu ? "rgba(248,113,113,0.15)" : "rgba(16,185,129,0.15)" }]}>
              <Text style={[styles.pastilleTexte, { color: l.suspendu ? "#f87171" : COULEURS_SA.emeraude }]}>{l.suspendu ? T("Suspendu") : T("Actif")}</Text>
            </View>
          </View>
          {l.hotelNom ? (
            <Text style={styles.lien} onPress={onHotel} numberOfLines={1}>{l.hotelNom}</Text>
          ) : null}
          <Text style={styles.petit}>
            {T("Dernière connexion")} : {l.p.derniere_connexion ? new Date(l.p.derniere_connexion).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—"} ·{" "}
            {T("Inscrit le")} {new Date(l.p.created_at).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })}
          </Text>
          {prog ? (
            <View style={{ gap: 3, marginTop: 4 }}>
              <View style={styles.ligneEntre}>
                <Text style={styles.petit}><Tr>{"Progression"}</Tr></Text>
                <Text style={[styles.petit, { color: colors.white }]}>{prog.pct}%</Text>
              </View>
              <View style={styles.piste}><View style={[styles.barre, { width: `${prog.pct}%` }]} /></View>
              <Text style={styles.petit}>{T(prog.libelle)}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {!superadmin ? (
        <View style={styles.actions}>
          <Action icone="edit" libelle="Modifier" onPress={onModifier} />
          <Action
            icone={l.suspendu ? "check-circle" : "block"}
            libelle={l.suspendu ? "Réactiver" : "Suspendre"}
            couleur={l.suspendu ? COULEURS_SA.emeraude : "#f87171"}
            desactive={occupe}
            onPress={onSuspendre}
          />
          <Action icone="delete" libelle="Supprimer" couleur="#f87171" desactive={occupe} onPress={onSupprimer} />
        </View>
      ) : null}
    </Pressable>
  );
}

function Action({ icone, libelle, couleur = colors.white70, desactive, onPress }: { icone: IconName; libelle: string; couleur?: string; desactive?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={desactive} style={[styles.action, desactive && { opacity: 0.4 }]} accessibilityRole="button">
      <Icon name={icone} size={16} color={couleur} />
      <Text style={[styles.actionTexte, { color: couleur }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const ROLES_CREATION = [
  { id: "superadmin", libelle: "Super Admin" },
  { id: "hotel_admin", libelle: "Propriétaire" },
  { id: "hotel_staff", libelle: "Réceptionniste" },
  { id: "client", libelle: "Client" },
  { id: "commercial", libelle: "Commercial" },
  { id: "comptable", libelle: "Comptable" },
  { id: "responsable_commercial", libelle: "Responsable commercial" },
];
const OPERATEURS = [
  { id: "wave", libelle: "Wave" },
  { id: "orange", libelle: "Orange Money" },
  { id: "moov", libelle: "Moov Money" },
];

/** Création d'un utilisateur (CreateUserModal du web). */
function FeuilleCreation({ hotels, onClose, onCree }: { hotels: HotelSimpleSA[]; onClose: () => void; onCree: () => void }) {
  const { T } = useT();
  const [f, setF] = useState({
    nom: "",
    prenom: "",
    email: "",
    role: "hotel_admin",
    hotel: "",
    telephone: "",
    pays: PAYS_INDICATIFS[0].pays,
    ville: "",
    commune: "",
    operateurPaiement: "",
    codeParrain: "",
    pin: "",
  });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [listePays, setListePays] = useState(false);
  const maj = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const avecHotel = f.role === "hotel_admin" || f.role === "hotel_staff";
  const commercial = f.role === "commercial";
  const indicatif = PAYS_INDICATIFS.find((p) => p.pays === f.pays)?.indicatif ?? "";

  const envoyer = async () => {
    setErreur(null);
    if (commercial) {
      if (!f.prenom.trim() || !f.nom.trim()) return setErreur(T("Prénom et nom requis."));
      if (!f.telephone.trim()) return setErreur(T("Numéro de téléphone requis."));
      if (!f.ville.trim() || !f.commune.trim()) return setErreur(T("Ville et commune requises."));
      if (!f.email.trim()) return setErreur(T("Adresse email requise."));
      if (!f.operateurPaiement) return setErreur(T("Choisissez l'opérateur mobile money."));
      if (f.pin.length !== 4) return setErreur(T("Le code PIN doit contenir exactement 4 chiffres."));
      setOccupe(true);
      try {
        const r = await creerCommercialSA({
          nom: f.nom,
          prenom: f.prenom,
          telephone: `${indicatif} ${f.telephone}`,
          email: f.email,
          pays: f.pays,
          ville: f.ville,
          commune: f.commune,
          operateurPaiement: f.operateurPaiement,
          codeParrain: f.codeParrain.trim() || undefined,
          pin: f.pin,
        });
        setCode(r?.code ?? "");
      } catch (e) {
        setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de la création du compte commercial."));
      } finally {
        setOccupe(false);
      }
      return;
    }
    if (!f.nom.trim() || !f.email.trim()) return setErreur(T("Nom et email requis."));
    if (avecHotel && !f.hotel) return setErreur(T("Sélectionnez un établissement."));
    setOccupe(true);
    try {
      await inviterUtilisateurSA({ nom: f.nom, email: f.email, role: f.role, hotelId: avecHotel ? f.hotel : null });
      onCree();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de l'invitation."));
    } finally {
      setOccupe(false);
    }
  };

  if (code !== null) {
    return (
      <Sheet visible onClose={onCree} title="Compte commercial créé" icon="check-circle">
        <Text style={styles.detail}><Tr>{"Communiquez son code et le PIN choisi au commercial pour qu'il puisse se connecter."}</Tr></Text>
        <View style={styles.code}><Text style={styles.codeTexte} selectable>{code || "—"}</Text></View>
        <Button label="Fermer" onPress={onCree} />
      </Sheet>
    );
  }

  return (
    <Sheet visible onClose={onClose} title="Créer un utilisateur" icon="person-add">
      <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.etiquette}><Tr>{"Rôle"}</Tr></Text>
        <View style={styles.choix}>
          {ROLES_CREATION.map((r) => (
            <Pressable key={r.id} onPress={() => setF((x) => ({ ...x, role: r.id, hotel: "" }))} style={[styles.puce, f.role === r.id && styles.puceActive]}>
              <Text style={[styles.puceTexte, f.role === r.id && { color: colors.white }]}><Tr>{r.libelle}</Tr></Text>
            </Pressable>
          ))}
        </View>

        {commercial ? (
          <>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Prénom" value={f.prenom} onChangeText={maj("prenom")} placeholder="Aminata" /></View>
              <View style={{ flex: 1 }}><Field label="Nom" value={f.nom} onChangeText={maj("nom")} placeholder="Koné" /></View>
            </View>
            <Text style={styles.etiquette}><Tr>{"Pays"}</Tr></Text>
            <Pressable onPress={() => setListePays((v) => !v)} style={styles.selecteur}>
              <Text style={styles.selecteurTexte}>{f.pays} ({indicatif})</Text>
              <Icon name={listePays ? "expand-less" : "expand-more"} size={20} color={colors.white70} />
            </Pressable>
            {listePays ? (
              <ScrollView style={styles.listePays} nestedScrollEnabled>
                {PAYS_INDICATIFS.map((p) => (
                  <Pressable key={p.pays} onPress={() => { setF((x) => ({ ...x, pays: p.pays })); setListePays(false); }} style={styles.optionPays}>
                    <Text style={[styles.detail, f.pays === p.pays && { color: colors.white }]}>{p.pays} ({p.indicatif})</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <Field label={`${T("Téléphone")} (${indicatif})`} value={f.telephone} onChangeText={maj("telephone")} keyboardType="phone-pad" placeholder="07 00 00 00 00" />
            <Field label="Adresse email" value={f.email} onChangeText={maj("email")} keyboardType="email-address" autoCapitalize="none" placeholder="commercial@exemple.com" />
            <Text style={styles.petit}><Tr>{"Utilisée uniquement pour réinitialiser son PIN en cas d'oubli."}</Tr></Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Ville" value={f.ville} onChangeText={maj("ville")} placeholder="Abidjan" /></View>
              <View style={{ flex: 1 }}><Field label="Commune" value={f.commune} onChangeText={maj("commune")} placeholder="Cocody" /></View>
            </View>
            <Text style={styles.etiquette}><Tr>{"Opérateur mobile money"}</Tr></Text>
            <View style={styles.choix}>
              {OPERATEURS.map((o) => (
                <Pressable key={o.id} onPress={() => setF((x) => ({ ...x, operateurPaiement: o.id }))} style={[styles.puce, f.operateurPaiement === o.id && styles.puceActive]}>
                  <Text style={[styles.puceTexte, f.operateurPaiement === o.id && { color: colors.white }]}>{o.libelle}</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label="Code parrain (optionnel)" value={f.codeParrain} onChangeText={(t) => setF((x) => ({ ...x, codeParrain: t.toUpperCase() }))} autoCapitalize="characters" placeholder="OTP-01" />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="PIN initial (4 chiffres)" value={f.pin} onChangeText={(t) => setF((x) => ({ ...x, pin: t.replace(/\D/g, "").slice(0, 4) }))} keyboardType="number-pad" maxLength={4} secure />
              </View>
            </View>
          </>
        ) : (
          <>
            <Field label="Nom complet" value={f.nom} onChangeText={maj("nom")} placeholder="Prénom Nom" />
            <Field label="Adresse e-mail" value={f.email} onChangeText={maj("email")} keyboardType="email-address" autoCapitalize="none" placeholder="email@etablissement.com" />
          </>
        )}

        {avecHotel ? (
          <>
            <Text style={styles.etiquette}><Tr>{"Établissement"}</Tr></Text>
            <ScrollView style={styles.listePays} nestedScrollEnabled>
              {hotels.map((h) => (
                <Pressable key={h.id} onPress={() => setF((x) => ({ ...x, hotel: h.id }))} style={[styles.optionPays, f.hotel === h.id && { backgroundColor: "rgba(229,0,10,0.15)" }]}>
                  <Text style={[styles.detail, f.hotel === h.id && { color: colors.white }]}>{h.nom}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}

        <View style={[styles.note, f.role === "superadmin" && styles.noteDanger]}>
          <Text style={[styles.detail, f.role === "superadmin" && { color: "#f87171" }]}>
            {f.role === "superadmin"
              ? T("⚠️ Ce compte aura un accès complet à toute la plateforme : tous les hôtels, tous les utilisateurs, les paiements et les paramètres système. Un email d'invitation lui sera envoyé.")
              : f.role === "comptable"
                ? `${T("Un email d'invitation sera envoyé pour définir son mot de passe. Pour ses prochaines connexions, communiquez-lui l'adresse")} /comptable/connexion.`
                : f.role === "responsable_commercial"
                  ? `${T("Un email d'invitation sera envoyé pour définir son mot de passe. Pour ses prochaines connexions, communiquez-lui l'adresse")} /responsable-commercial/connexion.`
                  : commercial
                    ? T("Le compte est créé immédiatement avec le PIN choisi — communiquez-le manuellement au commercial.")
                    : T("Un email d'invitation sera envoyé à cet utilisateur avec un lien de création de mot de passe.")}
          </Text>
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label={commercial ? "Créer le compte" : "Envoyer l'invitation"} loading={occupe} onPress={envoyer} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  h1: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  ligneEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ajouter: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.otelixRed },
  ajouterTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  erreur: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.1)", borderWidth: 1, borderColor: "rgba(186,26,26,0.3)" },
  erreurTexte: { flex: 1, color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  onglet: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10, minWidth: 140 },
  ongletActif: { borderColor: colors.otelixRed },
  ongletRond: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  ongletNombre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  ongletLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11, maxWidth: 110 },
  recherche: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  rechercheChamp: { flex: 1, color: colors.white, fontFamily: fonts.inter, fontSize: 14, paddingVertical: 11 },
  compte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 32 },
  carte: { padding: 14, gap: 12, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarTexte: { color: colors.black, fontFamily: fonts.interBold, fontSize: 13 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  lien: { color: COULEURS_SA.bleu, fontFamily: fonts.interMedium, fontSize: 12 },
  pastilles: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  pastille: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  piste: { height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  barre: { height: "100%", borderRadius: 3, backgroundColor: colors.otelixRed },
  actions: { flexDirection: "row", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10, paddingTop: 10 },
  action: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.white08 },
  actionTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  etiquette: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  choix: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  selecteur: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  selecteurTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  listePays: { maxHeight: 180, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface },
  optionPays: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  note: { padding: 12, borderRadius: 12, backgroundColor: colors.white08, borderWidth: 1, borderColor: colors.white10 },
  noteDanger: { backgroundColor: "rgba(186,26,26,0.08)", borderColor: "rgba(186,26,26,0.3)" },
  code: { alignItems: "center", paddingVertical: 16, borderRadius: 14, backgroundColor: "rgba(229,0,10,0.1)", borderWidth: 1, borderColor: "rgba(229,0,10,0.3)" },
  codeTexte: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 22, letterSpacing: 3 },
});
