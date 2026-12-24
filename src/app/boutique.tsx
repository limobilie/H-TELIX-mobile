import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Message } from "@/components/ui/States";
import { useClientProfile } from "@/hooks/queries";
import { api, ApiError, qs } from "@/lib/api";
import { dateCourte, nombre, nomVoyageur } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { urlMedia } from "@/lib/config";
import { Tr } from "@/components/ui/Tr";

interface Produit {
  id: string;
  titre: string;
  marque: string;
  categorie: string;
  description: string | null;
  prix_initial: number;
  prix_final: number;
  tailles: string[] | null;
  couleurs: string[] | null;
  images: string[] | null;
  stock_disponible: number;
}

type Statut = "en_attente_paiement" | "paye" | "en_preparation" | "expedie" | "livre_en_chambre" | "livre" | "annule";

interface Commande {
  id: string;
  taille_choisie: string;
  couleur_choisie: string;
  quantite: number;
  montant_total: number;
  statut: Statut;
  reference_paiement: string | null;
  adresse_livraison: string;
  created_at: string;
  product?: Produit | null;
}

const CATEGORIES: { id: string; label: string }[] = [
  { id: "all", label: "Toute la collection" },
  { id: "robes", label: "Robes de gala" },
  { id: "costumes", label: "Costumes" },
  { id: "maroquinerie", label: "Maroquinerie" },
  { id: "lingerie", label: "Lingerie & soie" },
];

const STATUTS: Record<Statut, { label: string; icon: IconName; teinte: string }> = {
  en_attente_paiement: { label: "En attente de paiement", icon: "schedule", teinte: colors.amber },
  paye: { label: "Payé & validé", icon: "check-circle", teinte: colors.white70 },
  en_preparation: { label: "En préparation", icon: "precision-manufacturing", teinte: colors.otelixRed },
  expedie: { label: "En cours de livraison", icon: "local-shipping", teinte: colors.otelixRed },
  livre_en_chambre: { label: "Livré en chambre", icon: "room-service", teinte: colors.success },
  livre: { label: "Livré", icon: "done-all", teinte: colors.success },
  annule: { label: "Annulé", icon: "cancel", teinte: colors.white50 },
};

const QUANTITE_MAX = 5;

/**
 * Boutique STORIZ Mode — port de web/app/client/storiz : catalogue réel du
 * partenaire (GET /api/client/storiz/products), commande
 * (POST /api/client/storiz/orders) et suivi des commandes.
 * Aucun paiement en ligne : la commande part « en attente de paiement »,
 * STORIZ recontacte le client ; le cashback (1 %) est crédité à la livraison.
 */
export default function BoutiqueScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const [onglet, setOnglet] = useState<"catalogue" | "commandes">("catalogue");
  const [categorie, setCategorie] = useState("all");
  const [produit, setProduit] = useState<Produit | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  const produits = useQuery({
    queryKey: ["storiz", "produits", categorie],
    queryFn: async () =>
      (await api<{ products: Produit[] }>(`/api/client/storiz/products${qs({ categorie: categorie === "all" ? undefined : categorie })}`)).products ?? [],
  });
  const commandes = useQuery({
    queryKey: ["storiz", "commandes"],
    enabled: Boolean(session),
    queryFn: async () => (await api<{ orders: Commande[] }>("/api/client/storiz/orders")).orders ?? [],
  });

  const tuile = (width - 32 - 12) / 2;

  return (
    <View style={styles.page}>
      <ScreenHeader title="STORIZ Mode" />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={produits.isRefetching || commandes.isRefetching}
            onRefresh={() => {
              produits.refetch();
              if (session) commandes.refetch();
            }}
            tintColor={colors.white}
          />
        }
      >
        <Text style={styles.sub}><Tr>{"Haute couture livrée dans votre chambre d’hôtel ou à votre adresse."}</Tr></Text>

        <View style={styles.onglets}>
          {(["catalogue", "commandes"] as const).map((o) => (
            <Pressable key={o} onPress={() => setOnglet(o)} accessibilityRole="tab" accessibilityState={{ selected: onglet === o }} style={[styles.onglet, onglet === o && styles.ongletOn]}>
              <Text style={[styles.ongletText, onglet === o && { color: colors.white }]}>
                {o === "catalogue" ? T("Catalogue") : `${T("Mes commandes")}${commandes.data?.length ? ` (${commandes.data.length})` : ""}`}
              </Text>
            </Pressable>
          ))}
        </View>

        {confirmation ? (
          <View style={styles.bandeau}>
            <Icon name="check-circle" size={18} color={colors.success} />
            <Text style={styles.bandeauText}>{confirmation}</Text>
          </View>
        ) : null}

        {onglet === "catalogue" ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATEGORIES.map((c) => (
                <Pressable key={c.id} onPress={() => setCategorie(c.id)} style={[styles.chip, categorie === c.id && styles.chipOn]} accessibilityRole="button">
                  <Text style={[styles.chipText, categorie === c.id && { color: colors.white }]}>{c.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {produits.isLoading ? (
              <ActivityIndicator color={colors.white} style={{ marginTop: 32 }} />
            ) : produits.isError ? (
              <Message icon="error-outline" title="Catalogue indisponible" actionLabel="Réessayer" onAction={() => produits.refetch()} />
            ) : (produits.data ?? []).length === 0 ? (
              <Message icon="checkroom" title="Aucun article pour le moment" text="La collection STORIZ arrive bientôt dans cette catégorie." />
            ) : (
              <View style={styles.grille}>
                {(produits.data ?? []).map((p) => (
                  <Pressable key={p.id} onPress={() => setProduit(p)} style={[styles.carte, { width: tuile }]} accessibilityRole="button" accessibilityLabel={p.titre}>
                    <View style={[styles.visuel, { height: tuile * 1.3 }]}>
                      {urlMedia(p.images?.[0]) ? (
                        <Image source={{ uri: urlMedia(p.images?.[0]) ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                      ) : (
                        <Icon name="checkroom" size={36} color={colors.white20} />
                      )}
                      {p.stock_disponible <= 0 ? (
                        <View style={styles.epuise}>
                          <Text style={styles.epuiseText}><Tr>{"Épuisé"}</Tr></Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.marque} numberOfLines={1}>{p.marque}</Text>
                    <Text style={styles.titre} numberOfLines={2}>{p.titre}</Text>
                    <Text style={styles.prix}>{nombre(p.prix_final)} FCFA</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : !session ? (
          <Message icon="shopping-bag" title="Vos commandes" text="Connectez-vous pour suivre vos commandes STORIZ." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
        ) : commandes.isLoading ? (
          <ActivityIndicator color={colors.white} style={{ marginTop: 32 }} />
        ) : (commandes.data ?? []).length === 0 ? (
          <Message icon="shopping-bag" title="Aucune commande" text="Vos commandes STORIZ apparaîtront ici." actionLabel="Voir le catalogue" onAction={() => setOnglet("catalogue")} />
        ) : (
          (commandes.data ?? []).map((c) => <LigneCommande key={c.id} commande={c} />)
        )}
      </ScrollView>

      <CommandeSheet
        produit={produit}
        onClose={() => setProduit(null)}
        onCommande={(message) => {
          setProduit(null);
          setConfirmation(message);
          setOnglet("commandes");
        }}
      />
    </View>
  );
}

function LigneCommande({ commande: c }: { commande: Commande }) {
  const { T } = useT();
  const statut = STATUTS[c.statut] ?? STATUTS.en_attente_paiement;
  return (
    <View style={styles.commande}>
      <View style={styles.commandeImage}>
        {urlMedia(c.product?.images?.[0]) ? <Image source={{ uri: urlMedia(c.product?.images?.[0]) ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="checkroom" size={24} color={colors.white20} />}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.titre} numberOfLines={1}>{c.product?.titre ?? T("Article STORIZ")}</Text>
        <Text style={styles.detail}>
          {c.taille_choisie} · {c.couleur_choisie} · ×{c.quantite}
        </Text>
        <Text style={styles.prix}>{nombre(c.montant_total)} FCFA</Text>
        <View style={[styles.statut, { borderColor: `${statut.teinte}55` }]}>
          <Icon name={statut.icon} size={13} color={statut.teinte} />
          <Text style={[styles.statutText, { color: statut.teinte }]}>{statut.label}</Text>
        </View>
        <Text style={styles.ref}>
          {T("Réf.") + " "} {c.reference_paiement || c.id.slice(0, 8).toUpperCase()} · {dateCourte(c.created_at)}
        </Text>
      </View>
    </View>
  );
}

function CommandeSheet({ produit, onClose, onCommande }: { produit: Produit | null; onClose: () => void; onCommande: (message: string) => void }) {
  const { T } = useT();
  const { session } = useAuth();
  const profil = useClientProfile();
  const queryClient = useQueryClient();
  const [produitOuvert, setProduitOuvert] = useState<string | null>(null);
  const [taille, setTaille] = useState("");
  const [couleur, setCouleur] = useState("");
  const [quantite, setQuantite] = useState(1);
  const [livraison, setLivraison] = useState<"hotel" | "personnelle">("hotel");
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [chambre, setChambre] = useState("");
  const [adresse, setAdresse] = useState("");

  // Valeurs initiales à l'ouverture d'un article (pas d'effet : calcul pendant le rendu).
  if (produit && produitOuvert !== produit.id) {
    setProduitOuvert(produit.id);
    setTaille(produit.tailles?.[0] ?? "Taille unique");
    setCouleur(produit.couleurs?.[0] ?? "Standard");
    setQuantite(1);
    const p = profil.data;
    if (p && !nom) setNom(nomVoyageur(p.prenom, p.nom) !== "Voyageur" ? nomVoyageur(p.prenom, p.nom) : "");
    if (p?.telephone && !telephone) setTelephone(p.telephone);
  }

  const commander = useMutation({
    mutationFn: () =>
      api<{ success: boolean; message?: string; error?: string }>("/api/client/storiz/orders", {
        method: "POST",
        body: {
          productId: produit!.id,
          tailleChoisie: taille,
          couleurChoisie: couleur,
          quantite,
          clientNom: nom.trim(),
          telephoneContact: telephone.trim(),
          adresseLivraison: livraison === "hotel" ? `Livraison Hôtel Partenaire OTELIX — Chambre n°${chambre.trim() || "Réception"}` : adresse.trim(),
          chambreNumero: livraison === "hotel" ? chambre.trim() || undefined : undefined,
        },
      }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey: ["storiz"] });
      onCommande(r.message ?? "Commande enregistrée. STORIZ vous contacte pour le paiement.");
    },
  });

  const fermer = () => {
    setProduitOuvert(null);
    commander.reset();
    onClose();
  };

  if (!produit) return null;

  const epuise = produit.stock_disponible <= 0;
  const qteMax = Math.max(1, Math.min(QUANTITE_MAX, produit.stock_disponible));
  const valide = Boolean(nom.trim() && telephone.trim() && (livraison === "hotel" || adresse.trim()));
  const erreur = commander.error instanceof ApiError ? commander.error.message : commander.error ? "La commande n'a pas pu être enregistrée." : null;
  const total = produit.prix_final * quantite;

  return (
    <Sheet visible onClose={fermer} title={produit.titre} subtitle={`${produit.marque} · ${nombre(produit.prix_final)} FCFA`} icon="checkroom">
      {(produit.images ?? []).length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {(produit.images ?? []).map((img) => (
            <Image key={img} source={{ uri: urlMedia(img) ?? undefined }} style={styles.photo} contentFit="cover" />
          ))}
        </ScrollView>
      ) : null}
      {produit.description ? <Text style={styles.description}>{produit.description}</Text> : null}

      <Options titre="Taille" options={produit.tailles ?? []} valeur={taille} onChange={setTaille} />
      <Options titre="Couleur" options={produit.couleurs ?? []} valeur={couleur} onChange={setCouleur} />

      <View style={styles.quantite}>
        <Text style={styles.section}><Tr>{"Quantité"}</Tr></Text>
        <View style={styles.stepper}>
          <Pressable onPress={() => setQuantite((q) => Math.max(1, q - 1))} style={styles.stepBtn} accessibilityLabel={T("Diminuer")}>
            <Icon name="remove" size={18} />
          </Pressable>
          <Text style={styles.stepVal}>{quantite}</Text>
          <Pressable onPress={() => setQuantite((q) => Math.min(qteMax, q + 1))} style={styles.stepBtn} accessibilityLabel={T("Augmenter")}>
            <Icon name="add" size={18} />
          </Pressable>
        </View>
      </View>

      {!session ? (
        <Button label="Se connecter pour commander" onPress={() => { fermer(); router.push("/connexion"); }} />
      ) : epuise ? (
        <Text style={styles.erreur}><Tr>{"Cet article est momentanément épuisé."}</Tr></Text>
      ) : (
        <>
          <Text style={styles.section}><Tr>{"Livraison"}</Tr></Text>
          <View style={styles.onglets}>
            {(["hotel", "personnelle"] as const).map((l) => (
              <Pressable key={l} onPress={() => setLivraison(l)} style={[styles.onglet, livraison === l && styles.ongletOn]} accessibilityRole="radio" accessibilityState={{ selected: livraison === l }}>
                <Text style={[styles.ongletText, livraison === l && { color: colors.white }]}>{l === "hotel" ? T("En chambre d’hôtel") : T("À mon adresse")}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Nom complet" value={nom} onChangeText={setNom} autoComplete="name" />
          <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" />
          {livraison === "hotel" ? (
            <Field label="Numéro de chambre (facultatif)" value={chambre} onChangeText={setChambre} placeholder="Sinon, livraison à la réception" />
          ) : (
            <Field label="Adresse de livraison" value={adresse} onChangeText={setAdresse} multiline style={{ minHeight: 70, textAlignVertical: "top" }} />
          )}

          <View style={styles.info}>
            <Icon name="info" size={16} color={colors.white60} />
            <Text style={styles.infoText}>
              <Tr>Aucun paiement en ligne : STORIZ vous contacte pour régler la commande. Vos</Tr> {nombre(Math.round(total * 0.01))} <Tr>points de cashback sont crédités à la livraison.</Tr>
            </Text>
          </View>
          {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
          <Button label={`Commander · ${nombre(total)} FCFA`} icon="shopping-bag" loading={commander.isPending} disabled={!valide} onPress={() => commander.mutate()} />
        </>
      )}
    </Sheet>
  );
}

function Options({ titre, options, valeur, onChange }: { titre: string; options: string[]; valeur: string; onChange: (v: string) => void }) {
  if (options.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.section}><Tr>{titre}</Tr></Text>
      <View style={styles.options}>
        {options.map((o) => (
          <Pressable key={o} onPress={() => onChange(o)} style={[styles.chip, valeur === o && styles.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: valeur === o }}>
            <Text style={[styles.chipText, valeur === o && { color: colors.white }]}>{o}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  sub: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  onglets: { flexDirection: "row", padding: 4, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  onglet: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 9 },
  ongletOn: { backgroundColor: colors.otelixRed },
  ongletText: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 13 },
  bandeau: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "rgba(16,185,129,0.10)", borderWidth: 1, borderColor: "rgba(16,185,129,0.3)" },
  bandeauText: { flex: 1, color: colors.white85, fontFamily: fonts.inter, fontSize: 13, lineHeight: 18 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  chipOn: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  chipText: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  carte: { gap: 4 },
  visuel: { borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, marginBottom: 4 },
  epuise: { position: "absolute", top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.7)" },
  epuiseText: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  marque: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 1 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  prix: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 13 },
  commande: { flexDirection: "row", gap: 12, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  commandeImage: { width: 72, height: 90, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  statut: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, marginTop: 2 },
  statutText: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  ref: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  photo: { width: 160, height: 210, borderRadius: 14, backgroundColor: colors.surface },
  description: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  section: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quantite: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  stepVal: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, minWidth: 20, textAlign: "center" },
  info: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  infoText: { flex: 1, color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  erreur: { color: colors.likeRed, fontFamily: fonts.interMedium, fontSize: 13 },
});
