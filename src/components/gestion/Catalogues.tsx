import { Image } from "expo-image";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { EnveloppeGestion } from "@/components/gestion/Commun";
import { Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import {
  choisirPhotoBien,
  useActionsImmobilier,
  useActionsOtelix,
  useActionsStoriz,
  useCatalogueImmobilier,
  useCatalogueOtelix,
  useCatalogueStoriz,
  type BienImmobilier,
  type CommandeStoriz,
  type FormBien,
  type FormProduit,
  type PartenaireDemande,
  type ProduitStoriz,
} from "@/hooks/partenaire";
import { alerte } from "@/lib/alerte";
import { dateCourte, dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { urlMedia } from "@/lib/config";
import { colors, fonts } from "@/theme";

const ROUGE = "#F43F5E";
const OR = "#EBA525";
const BLEU = "#3B82F6";
const AMBRE = "#F59E0B";

// Libellés repris de StorizManager et ImmobilierManager (web/components).
const CATEGORIES: Record<string, string> = {
  robes: "Robes de Soirée & Gala",
  costumes: "Costumes & Smokings",
  maroquinerie: "Maroquinerie & Sacs",
  lingerie: "Lingerie & Soie",
  accessoires: "Accessoires de Mode",
};
const STATUT_COMMANDE: Record<string, { libelle: string; couleur: string }> = {
  en_attente_paiement: { libelle: "En attente de paiement", couleur: AMBRE },
  paye: { libelle: "Payé & validé", couleur: colors.success },
  en_preparation: { libelle: "En préparation", couleur: OR },
  expedie: { libelle: "Expédié", couleur: BLEU },
  livre_en_chambre: { libelle: "Livré en chambre", couleur: BLEU },
  livre: { libelle: "Livré", couleur: colors.success },
  annule: { libelle: "Annulé", couleur: ROUGE },
};
const TYPES_BIEN: Record<string, string> = { terrain: "Terrain", maison: "Maison", appartement: "Appartement", bureau: "Bureau" };
const STATUT_DEMANDE: Record<string, { libelle: string; couleur: string }> = {
  nouvelle: { libelle: "Nouvelle", couleur: colors.otelixRed },
  contactee: { libelle: "Contactée", couleur: BLEU },
  cloturee: { libelle: "Clôturée", couleur: colors.success },
};
const f = (n: number | null | undefined) => `${(n ?? 0).toLocaleString("fr-FR")} F`;
const IMAGE_DEFAUT_STORIZ = "/images/dashboard/carnet_voyage_bg.jpg";

/** Options communes : espace porteur (MFA superadmin…), suppression, lien de publication. */
export type OptionsCatalogue = { Enveloppe?: EnveloppeGestion; peutSupprimer?: boolean; lienPublier?: string };

function Etat({ Enveloppe, titre, chargement, erreur, onReessayer, children }: {
  Enveloppe?: EnveloppeGestion; titre: string; chargement: boolean; erreur: unknown; onReessayer: () => void; children: ReactNode;
}) {
  if (Enveloppe) return <>{Enveloppe({ titre, chargement, erreur, onReessayer, children })}</>;
  if (chargement) return <Loading />;
  if (erreur) return <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={onReessayer} />;
  return <>{children}</>;
}

/* ───────────────────────── Storiz ───────────────────────── */

type BrouillonProduit = Omit<FormProduit, "tailles" | "couleurs" | "images" | "prixInitial" | "stockDisponible"> & {
  tailles: string;
  couleurs: string;
  imageUrl: string;
  prixInitial: string;
  stockDisponible: string;
};
const PRODUIT_VIDE: BrouillonProduit = {
  titre: "", marque: "STORIZ Couture", categorie: "robes", description: "",
  prixInitial: "75000", tailles: "S, M, L, XL", couleurs: "Noir Ébène, Or Doré, Blanc Ivoire",
  imageUrl: "", stockDisponible: "10", isActif: true,
};
const liste = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function CatalogueStoriz({ Enveloppe, peutSupprimer = true, lienPublier = "/publier" }: OptionsCatalogue = {}) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const cat = useCatalogueStoriz(true);
  const act = useActionsStoriz();
  const [vue, setVue] = useState<"articles" | "commandes">("articles");
  const [form, setForm] = useState<{ id?: string; b: BrouillonProduit } | null>(null);
  const [commande, setCommande] = useState<CommandeStoriz | null>(null);

  if (cat.isLoading || !cat.data) {
    return <Etat Enveloppe={Enveloppe} titre="Storiz" chargement={cat.isLoading} erreur={cat.error ?? "vide"} onReessayer={() => { cat.refetch(); }}>{null}</Etat>;
  }
  const { products, orders, stats } = cat.data;

  const ouvrir = (p?: ProduitStoriz) =>
    setForm(
      p
        ? {
            id: p.id,
            b: {
              titre: p.titre, marque: p.marque || "STORIZ Couture", categorie: p.categorie || "robes", description: p.description || "",
              prixInitial: String(p.prix_initial || 50000), tailles: p.tailles?.join(", ") || "S, M, L", couleurs: p.couleurs?.join(", ") || "Noir, Or",
              imageUrl: p.images?.[0] || "", stockDisponible: String(p.stock_disponible || 10), isActif: p.is_actif,
            },
          }
        : { b: PRODUIT_VIDE },
    );
  const maj = (champ: Partial<BrouillonProduit>) => setForm((x) => (x ? { ...x, b: { ...x.b, ...champ } } : x));
  const prix = Number(form?.b.prixInitial) || 0;
  const enregistrer = () => {
    if (!form) return;
    const b = form.b;
    act.enregistrer.mutate(
      {
        id: form.id,
        f: {
          titre: b.titre.trim(), marque: b.marque, categorie: b.categorie, description: b.description, prixInitial: prix,
          tailles: liste(b.tailles), couleurs: liste(b.couleurs), images: b.imageUrl.trim() ? [b.imageUrl.trim()] : [IMAGE_DEFAUT_STORIZ],
          stockDisponible: Number(b.stockDisponible) || 0, isActif: b.isActif,
        },
      },
      { onSuccess: () => setForm(null), onError: (e) => alerte(Tauto("Erreur"), e.message) },
    );
  };
  const supprimer = (p: ProduitStoriz) =>
    alerte(Tauto("Supprimer cet article ?"), p.titre, [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Supprimer"), style: "destructive", onPress: () => act.supprimer.mutate(p.id, { onError: (e) => alerte(Tauto("Erreur"), e.message) }) },
    ]);
  const changerStatut = (newStatus: string) => {
    if (!commande) return;
    act.statutCommande.mutate(
      { orderId: commande.id, newStatus },
      {
        onSuccess: (r) => { setCommande(null); if (r?.message) alerte(r.message); },
        onError: (e) => alerte(Tauto("Erreur"), e.message),
      },
    );
  };

  return (
    <Etat Enveloppe={Enveloppe} titre="Storiz" chargement={false} erreur={null} onReessayer={() => { cat.refetch(); }}>
    <>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={cat.isRefetching} onRefresh={() => { cat.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.kpis}>
          <Kpi libelle="Volume d'affaires" valeur={f(stats.totalVolumeAffaires)} />
          <Kpi libelle="Part nette Storiz (95%)" valeur={f(stats.totalNetStoriz)} couleur={colors.success} />
        </View>
        <View style={styles.kpis}>
          <Kpi libelle="Commission OTELIX (5%)" valeur={f(stats.totalCommissionsOtelix)} couleur={BLEU} />
          <Kpi libelle="Articles actifs" valeur={`${stats.totalArticlesEnLigne} / ${products.length}`} />
        </View>
        <View style={stylesPro.actions}>
          <View style={{ flex: 1 }}><Button label="Ajouter un article" icon="add" onPress={() => ouvrir()} /></View>
          <View style={{ flex: 1 }}><Button label="Publier Vidéo" icon="videocam" variant="secondary" onPress={() => router.push(lienPublier as never)} /></View>
        </View>
        <Puces
          valeur={vue}
          onChange={setVue}
          options={[
            { cle: "articles" as const, libelle: `${Tauto("Articles")} (${products.length})` },
            { cle: "commandes" as const, libelle: `${Tauto("Commandes")} (${stats.totalCommandes})` },
          ]}
        />
        {vue === "articles" ? (
          products.length === 0 ? (
            <Text style={stylesPro.vide}><Tr>Aucun produit enregistré pour le moment.</Tr></Text>
          ) : (
            products.map((p) => (
              <View key={p.id} style={[stylesPro.carte, !p.is_actif && { opacity: 0.6 }]}>
                <View style={styles.rangee}>
                  <Vignette uri={p.images?.[0]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={stylesPro.titre} numberOfLines={2}>{p.titre}</Text>
                    <Text style={stylesPro.petit}>{p.marque} · {Tauto(CATEGORIES[p.categorie ?? ""] ?? p.categorie ?? "")}</Text>
                    <Text style={styles.prix}>{f(p.prix_final)} <Text style={stylesPro.petit}>({Tauto("stock")} {p.stock_disponible ?? 0})</Text></Text>
                  </View>
                  <Switch value={p.is_actif} onValueChange={() => act.basculer.mutate(p.id)} trackColor={{ true: colors.success, false: colors.white10 }} />
                </View>
                <View style={stylesPro.actions}>
                  <Petit icone="edit" libelle="Modifier" onPress={() => ouvrir(p)} />
                  {peutSupprimer ? <Petit icone="delete" libelle="Supprimer" onPress={() => supprimer(p)} danger /> : null}
                </View>
              </View>
            ))
          )
        ) : orders.length === 0 ? (
          <Text style={stylesPro.vide}><Tr>Aucune commande pour le moment.</Tr></Text>
        ) : (
          orders.map((o) => {
            const s = STATUT_COMMANDE[o.statut] ?? STATUT_COMMANDE.paye;
            return (
              <Pressable key={o.id} onPress={() => setCommande(o)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre} numberOfLines={1}>{o.product?.titre ?? "—"}</Text>
                  <Pastille libelle={s.libelle} couleur={s.couleur} />
                </View>
                <Text style={stylesPro.detail}>{o.client_nom ?? "—"}{o.telephone_contact ? ` · ${o.telephone_contact}` : ""}</Text>
                <Text style={stylesPro.petit}>
                  {[o.quantite ? `x${o.quantite}` : null, o.taille_choisie, o.couleur_choisie].filter(Boolean).join(" · ")}
                  {o.adresse_livraison ? ` · ${o.adresse_livraison}` : ""}
                </Text>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.petit}>{dateHeure(o.created_at)}</Text>
                  <Text style={styles.prix}>{f(o.montant_total)}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <Sheet visible={Boolean(form)} onClose={() => setForm(null)} title={Tauto(form?.id ? "Modifier l'article" : "Nouvel article")} icon="shopping-bag">
        {form ? (
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            <Field label={Tauto("Titre")} value={form.b.titre} onChangeText={(t) => maj({ titre: t })} />
            <Field label={Tauto("Marque")} value={form.b.marque} onChangeText={(t) => maj({ marque: t })} />
            <Text style={stylesPro.petit}><Tr>Catégorie</Tr></Text>
            <Puces valeur={form.b.categorie} onChange={(c) => maj({ categorie: c })} options={Object.entries(CATEGORIES).map(([cle, libelle]) => ({ cle, libelle }))} />
            <Field label={Tauto("Prix initial (FCFA)")} value={form.b.prixInitial} onChangeText={(t) => maj({ prixInitial: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
            <Text style={stylesPro.petit}>{Tauto("Prix public (+5 % OTELIX)")} : {f(Math.round(prix * 1.05))}</Text>
            <Field label={Tauto("Stock disponible")} value={form.b.stockDisponible} onChangeText={(t) => maj({ stockDisponible: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
            <Field label={Tauto("Tailles (séparées par des virgules)")} value={form.b.tailles} onChangeText={(t) => maj({ tailles: t })} />
            <Field label={Tauto("Couleurs (séparées par des virgules)")} value={form.b.couleurs} onChangeText={(t) => maj({ couleurs: t })} />
            <Field label={Tauto("URL de l'image")} value={form.b.imageUrl} onChangeText={(t) => maj({ imageUrl: t })} autoCapitalize="none" keyboardType="url" />
            <Field label={Tauto("Description")} value={form.b.description} onChangeText={(t) => maj({ description: t })} multiline style={{ minHeight: 80, textAlignVertical: "top" }} />
            <View style={stylesPro.ligne}>
              <Text style={stylesPro.detail}><Tr>Article en ligne</Tr></Text>
              <Switch value={form.b.isActif} onValueChange={(v) => maj({ isActif: v })} trackColor={{ true: colors.success, false: colors.white10 }} />
            </View>
            <Button label="Enregistrer" icon="check" onPress={enregistrer} loading={act.enregistrer.isPending} disabled={!form.b.titre.trim() || prix <= 0} />
          </ScrollView>
        ) : null}
      </Sheet>

      <Sheet visible={Boolean(commande)} onClose={() => setCommande(null)} title={Tauto("Statut de la commande")} subtitle={commande?.product?.titre} icon="local-shipping">
        {Object.entries(STATUT_COMMANDE).map(([cle, s]) => (
          <Choice key={cle} label={Tauto(s.libelle)} selected={commande?.statut === cle} onPress={() => changerStatut(cle)} disabled={act.statutCommande.isPending} brut />
        ))}
      </Sheet>
    </>
    </Etat>
  );
}

/* ───────────────────────── Limobilié ───────────────────────── */

type BrouillonBien = Omit<FormBien, "prix" | "superficie" | "chambres"> & { prix: string; superficie: string; chambres: string };
const BIEN_VIDE: BrouillonBien = {
  titre: "", typeBien: "terrain", typeTransaction: "vente", prix: "", superficie: "", ville: "", quartier: "",
  adresse: "", chambres: "", documentation: "", description: "", images: [], isActif: true,
};

export function CatalogueImmobilier({ Enveloppe, peutSupprimer = true }: OptionsCatalogue = {}) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const cat = useCatalogueImmobilier(true);
  const act = useActionsImmobilier();
  const [vue, setVue] = useState<"biens" | "demandes">("biens");
  const [form, setForm] = useState<{ id?: string; b: BrouillonBien } | null>(null);
  const [envoiPhoto, setEnvoiPhoto] = useState(false);
  const [demande, setDemande] = useState<PartenaireDemande | null>(null);

  if (cat.isLoading || !cat.data) {
    return <Etat Enveloppe={Enveloppe} titre="Immobilier" chargement={cat.isLoading} erreur={cat.error ?? "vide"} onReessayer={() => { cat.refetch(); }}>{null}</Etat>;
  }
  const { biens, demandes, stats } = cat.data;

  const ouvrir = (b?: BienImmobilier) =>
    setForm(
      b
        ? {
            id: b.id,
            b: {
              titre: b.titre, typeBien: b.type_bien, typeTransaction: b.type_transaction, prix: String(b.prix ?? ""),
              superficie: b.superficie != null ? String(b.superficie) : "", ville: b.ville || "", quartier: b.quartier || "",
              adresse: b.adresse || "", chambres: b.chambres != null ? String(b.chambres) : "",
              documentation: b.documentation || "", description: b.description || "", images: b.images || [], isActif: b.is_actif,
            },
          }
        : { b: BIEN_VIDE },
    );
  const maj = (champ: Partial<BrouillonBien>) => setForm((x) => (x ? { ...x, b: { ...x.b, ...champ } } : x));
  const ajouterPhoto = async (source: "galerie" | "camera") => {
    setEnvoiPhoto(true);
    try {
      const url = await choisirPhotoBien(source);
      if (url) setForm((x) => (x ? { ...x, b: { ...x.b, images: [...x.b.images, url] } } : x));
    } catch (e) {
      alerte(Tauto("Erreur"), e instanceof Error ? e.message : undefined);
    } finally {
      setEnvoiPhoto(false);
    }
  };
  const enregistrer = () => {
    if (!form) return;
    const b = form.b;
    act.enregistrer.mutate(
      {
        id: form.id,
        f: {
          titre: b.titre.trim(), typeBien: b.typeBien, typeTransaction: b.typeTransaction, prix: Number(b.prix),
          superficie: b.superficie || null, ville: b.ville.trim(), quartier: b.quartier.trim(), adresse: b.adresse.trim(),
          chambres: b.chambres || null, documentation: b.documentation.trim(), description: b.description.trim(), images: b.images, isActif: b.isActif,
        },
      },
      { onSuccess: () => setForm(null), onError: (e) => alerte(Tauto("Erreur"), e.message) },
    );
  };
  const supprimer = (b: BienImmobilier) =>
    alerte(Tauto("Supprimer ce bien ?"), b.titre, [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Supprimer"), style: "destructive", onPress: () => act.supprimer.mutate(b.id, { onError: (e) => alerte(Tauto("Erreur"), e.message) }) },
    ]);
  const changerStatut = (newStatus: string) => {
    if (!demande) return;
    act.statutDemande.mutate({ demandeId: demande.id, newStatus }, { onSuccess: () => setDemande(null), onError: (e) => alerte(Tauto("Erreur"), e.message) });
  };
  const avecChambres = form?.b.typeBien === "maison" || form?.b.typeBien === "appartement";

  return (
    <Etat Enveloppe={Enveloppe} titre="Immobilier" chargement={false} erreur={null} onReessayer={() => { cat.refetch(); }}>
    <>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={cat.isRefetching} onRefresh={() => { cat.refetch(); }} tintColor={colors.white} />}
      >
        <View style={styles.kpis}>
          <Kpi libelle="Biens au catalogue" valeur={String(stats.totalBiens)} />
          <Kpi libelle="Biens actifs" valeur={String(stats.totalBiensActifs)} couleur={colors.success} />
        </View>
        <View style={styles.kpis}>
          <Kpi libelle="Demandes reçues" valeur={String(stats.totalDemandes)} couleur={BLEU} />
          <Kpi libelle="Nouvelles demandes" valeur={String(stats.demandesNouvelles)} couleur={colors.otelixRed} />
        </View>
        <Button label="Ajouter un bien" icon="add" onPress={() => ouvrir()} />
        <Puces
          valeur={vue}
          onChange={setVue}
          options={[
            { cle: "biens" as const, libelle: `${Tauto("Biens")} (${biens.length})` },
            { cle: "demandes" as const, libelle: `${Tauto("Demandes")} (${demandes.length})` },
          ]}
        />
        {vue === "biens" ? (
          biens.length === 0 ? (
            <Text style={stylesPro.vide}><Tr>Aucun bien enregistré dans votre catalogue.</Tr></Text>
          ) : (
            biens.map((b) => (
              <View key={b.id} style={[stylesPro.carte, !b.is_actif && { opacity: 0.6 }]}>
                <View style={styles.rangee}>
                  <Vignette uri={b.images?.[0]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={stylesPro.titre} numberOfLines={2}>{b.titre}</Text>
                    <Text style={stylesPro.petit}>
                      {Tauto(TYPES_BIEN[b.type_bien] ?? b.type_bien)} · {Tauto(b.type_transaction === "location" ? "Location" : "Vente")}
                      {b.ville ? ` · ${b.ville}` : ""}{b.superficie ? ` · ${b.superficie} m²` : ""}
                    </Text>
                    <Text style={styles.prix}>{f(b.prix)}</Text>
                  </View>
                  <Switch value={b.is_actif} onValueChange={() => act.basculer.mutate(b.id)} trackColor={{ true: colors.success, false: colors.white10 }} />
                </View>
                <View style={stylesPro.actions}>
                  <Petit icone="edit" libelle="Modifier" onPress={() => ouvrir(b)} />
                  {peutSupprimer ? <Petit icone="delete" libelle="Supprimer" onPress={() => supprimer(b)} danger /> : null}
                </View>
              </View>
            ))
          )
        ) : demandes.length === 0 ? (
          <Text style={stylesPro.vide}><Tr>Aucune demande de contact reçue pour le moment. Vos demandes apparaîtront ici.</Tr></Text>
        ) : (
          demandes.map((dm) => {
            const s = STATUT_DEMANDE[dm.statut] ?? STATUT_DEMANDE.nouvelle;
            const tel = (dm.client_telephone || "").replace(/[^0-9]/g, "");
            const wa = `https://wa.me/${tel}?text=${encodeURIComponent(`Bonjour ${dm.client_nom}, suite à votre demande sur OTELIX concernant le bien "${dm.bien?.titre || "immobilier"}"...`)}`;
            return (
              <View key={dm.id} style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{dm.client_nom}</Text>
                  <Pressable onPress={() => setDemande(dm)} accessibilityRole="button"><Pastille libelle={s.libelle} couleur={s.couleur} /></Pressable>
                </View>
                {dm.bien ? <Text style={stylesPro.detail}>{Tauto("Bien concerné")} : {dm.bien.titre}</Text> : null}
                {dm.message ? <Text style={stylesPro.petit} numberOfLines={4}>{dm.message}</Text> : null}
                <Text style={stylesPro.petit}>{dateCourte(dm.created_at)}{dm.client_email ? ` · ${dm.client_email}` : ""}</Text>
                <View style={stylesPro.actions}>
                  {tel ? <Petit icone="chat" libelle="WhatsApp" onPress={() => Linking.openURL(wa)} accent /> : null}
                  {tel ? <Petit icone="call" libelle="Appeler" onPress={() => Linking.openURL(`tel:${dm.client_telephone}`)} /> : null}
                  <Petit icone="flag" libelle="Changer le statut" onPress={() => setDemande(dm)} />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Sheet visible={Boolean(form)} onClose={() => setForm(null)} title={Tauto(form?.id ? "Modifier le bien" : "Nouveau bien")} icon="home-work">
        {form ? (
          <ScrollView style={{ maxHeight: 540 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
            <Field label={Tauto("Titre")} value={form.b.titre} onChangeText={(t) => maj({ titre: t })} placeholder="Ex. Lot viabilisé 500m² — Yamoussoukro" />
            <Puces valeur={form.b.typeBien} onChange={(t) => maj({ typeBien: t })} options={Object.entries(TYPES_BIEN).map(([cle, libelle]) => ({ cle, libelle }))} />
            <Puces
              valeur={form.b.typeTransaction}
              onChange={(t) => maj({ typeTransaction: t })}
              options={[{ cle: "vente", libelle: "Vente" }, { cle: "location", libelle: "Location" }]}
            />
            <Field label={Tauto("Prix (FCFA)")} value={form.b.prix} onChangeText={(t) => maj({ prix: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
            <Field label={Tauto("Superficie (m²)")} value={form.b.superficie} onChangeText={(t) => maj({ superficie: t.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" />
            {avecChambres ? (
              <Field label={Tauto("Chambres")} value={form.b.chambres} onChangeText={(t) => maj({ chambres: t.replace(/[^0-9]/g, "") })} keyboardType="number-pad" />
            ) : null}
            <Field label={Tauto("Ville")} value={form.b.ville} onChangeText={(t) => maj({ ville: t })} placeholder="Grand Abidjan, Yamoussoukro..." />
            <Field label={Tauto("Quartier")} value={form.b.quartier} onChangeText={(t) => maj({ quartier: t })} />
            <Field label={Tauto("Adresse")} value={form.b.adresse} onChangeText={(t) => maj({ adresse: t })} />
            <Field label={Tauto("Documentation")} value={form.b.documentation} onChangeText={(t) => maj({ documentation: t })} placeholder="Ex. ACD disponible, titre foncier..." />
            <Field label={Tauto("Description")} value={form.b.description} onChangeText={(t) => maj({ description: t })} multiline style={{ minHeight: 80, textAlignVertical: "top" }} />
            <Text style={stylesPro.petit}><Tr>Photos</Tr></Text>
            <View style={styles.photos}>
              {form.b.images.map((url, i) => (
                <View key={`${url}-${i}`}>
                  <Image source={{ uri: urlMedia(url) ?? undefined }} style={styles.photo} contentFit="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={Tauto("Retirer")}
                    onPress={() => maj({ images: form.b.images.filter((_, j) => j !== i) })}
                    style={styles.retirer}
                  >
                    <Icon name="close" size={14} color={colors.white} />
                  </Pressable>
                </View>
              ))}
            </View>
            <View style={stylesPro.actions}>
              <View style={{ flex: 1 }}><Button label="Galerie" icon="photo-library" variant="secondary" onPress={() => ajouterPhoto("galerie")} loading={envoiPhoto} /></View>
              <View style={{ flex: 1 }}><Button label="Appareil photo" icon="photo-camera" variant="secondary" onPress={() => ajouterPhoto("camera")} disabled={envoiPhoto} /></View>
            </View>
            <View style={stylesPro.ligne}>
              <Text style={stylesPro.detail}><Tr>Bien en ligne</Tr></Text>
              <Switch value={form.b.isActif} onValueChange={(v) => maj({ isActif: v })} trackColor={{ true: colors.success, false: colors.white10 }} />
            </View>
            <Button label="Enregistrer" icon="check" onPress={enregistrer} loading={act.enregistrer.isPending} disabled={!form.b.titre.trim() || !(Number(form.b.prix) > 0) || envoiPhoto} />
          </ScrollView>
        ) : null}
      </Sheet>

      <Sheet visible={Boolean(demande)} onClose={() => setDemande(null)} title={Tauto("Statut de la demande")} subtitle={demande?.client_nom} icon="flag">
        {Object.entries(STATUT_DEMANDE).map(([cle, s]) => (
          <Choice key={cle} label={Tauto(s.libelle)} selected={demande?.statut === cle} onPress={() => changerStatut(cle)} disabled={act.statutDemande.isPending} brut />
        ))}
      </Sheet>
    </>
    </Etat>
  );
}

/* ───────────────────────── OTELIX ───────────────────────── */

export function CatalogueOtelix({ Enveloppe, peutSupprimer = true, lienPublier = "/publier" }: OptionsCatalogue = {}) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const cat = useCatalogueOtelix(true);
  const act = useActionsOtelix();

  if (cat.isLoading || !cat.data) {
    return <Etat Enveloppe={Enveloppe} titre="OTELIX" chargement={cat.isLoading} erreur={cat.error ?? "vide"} onReessayer={() => { cat.refetch(); }}>{null}</Etat>;
  }
  const { videos, stats } = cat.data;

  const supprimer = (id: string) =>
    alerte(Tauto("Supprimer cette vidéo"), Tauto("Voulez-vous vraiment supprimer cette vidéo de votre flux ?"), [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Supprimer"), style: "destructive", onPress: () => act.supprimer.mutate(id, { onError: (e) => alerte(Tauto("Erreur"), e.message) }) },
    ]);

  return (
    <Etat Enveloppe={Enveloppe} titre="OTELIX" chargement={false} erreur={null} onReessayer={() => { cat.refetch(); }}>
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={cat.isRefetching} onRefresh={() => { cat.refetch(); }} tintColor={colors.white} />}
    >
      <View style={styles.kpis}>
        <Kpi libelle="Vidéos" valeur={`${stats.videosActives} / ${stats.totalVideos}`} />
        <Kpi libelle="Vues" valeur={stats.totalViews.toLocaleString("fr-FR")} />
      </View>
      <View style={styles.kpis}>
        <Kpi libelle="J'aime" valeur={stats.totalLikes.toLocaleString("fr-FR")} couleur={colors.otelixRed} />
        <Kpi libelle="Commentaires" valeur={stats.totalComments.toLocaleString("fr-FR")} couleur={BLEU} />
        <Kpi libelle="Favoris" valeur={stats.totalFavorites.toLocaleString("fr-FR")} couleur={OR} />
      </View>
      <Button label="Publier Vidéo" icon="videocam" onPress={() => router.push(lienPublier as never)} />
      {videos.length === 0 ? (
        <Text style={stylesPro.vide}><Tr>Aucune vidéo publiée pour le moment. Ajoutez votre premier contenu pour apparaître en tête du flux.</Tr></Text>
      ) : (
        videos.map((v) => {
          const enLigne = v.status === "actif";
          return (
            <View key={v.id} style={[stylesPro.carte, !enLigne && { opacity: 0.6 }]}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.petit}>{dateCourte(v.created_at)}{v.duration_seconds ? ` · ${v.duration_seconds}s` : ""}</Text>
                <Pastille libelle={enLigne ? "En ligne" : "Masquée"} couleur={enLigne ? colors.success : ROUGE} />
              </View>
              <Text style={stylesPro.detail} numberOfLines={3}>{v.caption || "—"}</Text>
              <Text style={stylesPro.petit}>{v.views.toLocaleString("fr-FR")} {Tauto("vues")} · {v.likes.toLocaleString("fr-FR")} {Tauto("J'aime")}</Text>
              <View style={stylesPro.actions}>
                <Petit icone={enLigne ? "visibility-off" : "visibility"} libelle={enLigne ? "Masquer" : "Remettre en ligne"} onPress={() => act.basculer.mutate(v.id, { onError: (e) => alerte(Tauto("Erreur"), e.message) })} />
                {peutSupprimer ? <Petit icone="delete" libelle="Supprimer" onPress={() => supprimer(v.id)} danger /> : null}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
    </Etat>
  );
}

/* ───────────────────────── Éléments communs ───────────────────────── */

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={stylesPro.petit} numberOfLines={2}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
    </View>
  );
}

function Vignette({ uri }: { uri?: string | null }) {
  // Les images Storiz par défaut sont des chemins du site : complétés par urlMedia.
  const url = urlMedia(uri);
  return url
    ? <Image source={{ uri: url }} style={styles.vignette} contentFit="cover" />
    : <View style={[styles.vignette, { alignItems: "center", justifyContent: "center" }]}><Icon name="image" size={20} color={colors.white50} /></View>;
}

function Petit({ icone, libelle, onPress, accent = false, danger = false }: { icone: IconName; libelle: string; onPress: () => void; accent?: boolean; danger?: boolean }) {
  const couleur = danger ? ROUGE : accent ? colors.otelixRed : colors.white70;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.petitBouton, { borderColor: couleur }, pressed && { opacity: 0.6 }]}>
      <Icon name={icone} size={15} color={couleur} />
      <Text style={[styles.petitTexte, { color: couleur }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 4 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 17 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.surface },
  prix: { color: OR, fontFamily: fonts.interBold, fontSize: 14 },
  petitBouton: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  petitTexte: { fontFamily: fonts.interMedium, fontSize: 12 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photo: { width: 76, height: 76, borderRadius: 12 },
  retirer: { position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center" },
});
