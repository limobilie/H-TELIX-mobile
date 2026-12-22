import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BoostSheet } from "@/components/feed/BoostSheet";
import { Pastille, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useActionsVideoPartenaire, useTableauPartenaire, type PartenaireDemande, type PartenaireVideo } from "@/hooks/partenaire";
import { alerte } from "@/lib/alerte";
import { dateCourte } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { urlMedia } from "@/lib/config";
import { colors, fonts } from "@/theme";

const STATUT_DEMANDE: Record<string, { libelle: string; couleur: string }> = {
  nouvelle: { libelle: "Nouvelle", couleur: colors.otelixRed },
  contactee: { libelle: "Contactée", couleur: "#3B82F6" },
  cloturee: { libelle: "Clôturée", couleur: colors.success },
};
const VERT = "#22c55e";

/**
 * Tableau de bord partenaire (web/app/partenaire/dashboard) : fiche,
 * statistiques, vidéos du flux (légende, boost, suppression), demandes de
 * contact Limobilié et aperçu du catalogue.
 */
export default function PartenaireScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const tableau = useTableauPartenaire();
  const d = tableau.data;
  const { legende, supprimer } = useActionsVideoPartenaire(d?.partner.id);
  const [boost, setBoost] = useState<string | null>(null);
  const [edition, setEdition] = useState<PartenaireVideo | null>(null);
  const [texte, setTexte] = useState("");

  const boostees = useMemo(() => new Set(d?.boostedVideoUrls ?? []), [d]);

  if (tableau.isLoading) return <Ecran><Loading /></Ecran>;
  if (tableau.isError || !d) {
    return (
      <Ecran>
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={() => { tableau.refetch(); }} />
      </Ecran>
    );
  }

  const { partner, stats, typeCatalogue } = d;
  const sousTitre =
    typeCatalogue === "storiz" ? "Boutique & Mode"
    : typeCatalogue === "immobilier" ? "Immobilier & Résidences"
    : typeCatalogue === "otelix" ? "Établissement Certifié OTELIX"
    : "Partenaire Certifié OTELIX";
  const libelleCatalogue = typeCatalogue === "storiz" ? "Articles Boutique" : typeCatalogue === "immobilier" ? "Biens Immobiliers" : "Éléments Catalogue";
  const nbBoostees = d.videos.filter((v) => boostees.has(v.video_url)).length;

  const ouvrirEdition = (v: PartenaireVideo) => { setEdition(v); setTexte(v.caption ?? ""); };
  const enregistrerLegende = () => {
    if (!edition) return;
    legende.mutate(
      { videoId: edition.id, caption: texte.trim() },
      {
        onSuccess: () => { setEdition(null); alerte(Tauto("Légende mise à jour avec succès.")); },
        onError: (e) => alerte(Tauto("Erreur lors de la mise à jour."), e.message),
      },
    );
  };
  const confirmerSuppression = (v: PartenaireVideo) =>
    alerte(Tauto("Supprimer cette vidéo"), Tauto("Voulez-vous vraiment supprimer cette vidéo de votre flux ?"), [
      { text: Tauto("Annuler"), style: "cancel" },
      {
        text: Tauto("Supprimer"),
        style: "destructive",
        onPress: () => supprimer.mutate(v.id, { onError: (e) => alerte(Tauto("Erreur lors de la suppression de la vidéo."), e.message) }),
      },
    ]);

  return (
    <Ecran>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={tableau.isRefetching} onRefresh={() => { tableau.refetch(); }} tintColor={colors.white} />}
      >
        {/* Fiche */}
        <View style={styles.fiche}>
          {partner.logo_url ? (
            <Image source={{ uri: partner.logo_url }} style={styles.logo} contentFit="cover" />
          ) : (
            <View style={[styles.logo, styles.logoVide]}><Text style={styles.initiale}>{partner.nom.charAt(0).toUpperCase()}</Text></View>
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.nomLigne}>
              <Text style={styles.nom} numberOfLines={1}>{partner.nom}</Text>
              <Icon name="verified" size={20} color={VERT} />
            </View>
            <Text style={styles.sousTitre}>{Tauto(sousTitre)}</Text>
            {!partner.actif ? <Pastille libelle="Fiche désactivée" couleur="#F43F5E" /> : null}
          </View>
        </View>
        <View style={stylesPro.actions}>
          <View style={{ flex: 1 }}>
            <Button label="Publier Vidéo" icon="add-circle" onPress={() => router.push("/publier" as never)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Ma Fiche Publique" icon="storefront" variant="secondary" onPress={() => router.push(`/partenaires/${partner.id}` as never)} />
          </View>
        </View>

        {/* Statistiques */}
        <View style={styles.kpis}>
          <Kpi icone="visibility" libelle="Vues Vidéos Totales" valeur={stats.totalViews} />
          <Kpi icone="group" libelle="Abonnés Voyageurs" valeur={stats.subscribersCount} />
        </View>
        <View style={styles.kpis}>
          <Kpi icone="favorite" libelle="Ajouts en Favoris" valeur={stats.favoritesCount} />
          {typeCatalogue === "immobilier" ? (
            <Kpi icone="contact-phone" libelle="Demandes Contacts" valeur={stats.leadsCount} />
          ) : (
            <Kpi icone="inventory-2" libelle={libelleCatalogue} valeur={stats.catalogCount} />
          )}
        </View>

        {/* Raccourcis */}
        <Raccourci icone="inventory" titre="Mon Catalogue" texte="Ajoutez, modifiez et gérez vos biens, articles ou vidéos officielles." onPress={() => router.push("/pro/partenaire-catalogue" as never)} />
        <Raccourci icone="favorite" titre="Mes Favoris & Réseau" texte="Explorez votre réseau hôtelier partenaire et suivez vos favoris." onPress={() => router.push("/pro/partenaire-favoris" as never)} />

        {/* Vidéos */}
        <Text style={stylesPro.section}><Tr>Vidéos du Feed & Portée Algorithmique</Tr></Text>
        <Text style={stylesPro.petit}>
          <Tr>Vos vidéos restent visibles en continu sur le flux OTELIX. Utilisez le Boost pour les propulser en tête de liste avec le badge fusée.</Tr>
        </Text>
        {nbBoostees > 0 ? <Pastille libelle={`${nbBoostees} ${Tauto("Vidéo(s) Boostée(s)")}`} couleur={colors.otelixRed} /> : null}
        {d.videos.length === 0 ? (
          <Text style={stylesPro.vide}><Tr>Aucune vidéo publiée pour le moment. Ajoutez votre premier contenu pour apparaître en tête du flux.</Tr></Text>
        ) : (
          d.videos.map((v) => {
            const booste = boostees.has(v.video_url);
            return (
              <View key={v.id} style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.petit}>{dateCourte(v.created_at)} · {(v.views_count ?? 0).toLocaleString("fr-FR")} {Tauto("vues")}</Text>
                  {booste ? <Pastille libelle="BOOST Actif" couleur={colors.otelixRed} /> : <Pastille libelle="Diffusion Organique" couleur={colors.white50} />}
                </View>
                <Text style={stylesPro.detail} numberOfLines={3}>{v.caption || "—"}</Text>
                <View style={stylesPro.actions}>
                  <Petit icone="rocket-launch" libelle={booste ? "Prolonger" : "Booster"} onPress={() => setBoost(v.video_url)} accent />
                  <Petit icone="edit" libelle="Modifier la description" onPress={() => ouvrirEdition(v)} />
                  <Petit icone="delete" libelle="Supprimer" onPress={() => confirmerSuppression(v)} danger />
                </View>
              </View>
            );
          })
        )}

        {/* Demandes Limobilié */}
        {typeCatalogue === "immobilier" ? (
          <>
            <Text style={stylesPro.section}><Tr>Demandes de Contact & Visites Voyageurs</Tr></Text>
            <Text style={stylesPro.petit}><Tr>Prospects qualifiés ayant manifesté leur intérêt sur vos biens.</Tr></Text>
            {d.demandes.length === 0 ? (
              <Text style={stylesPro.vide}><Tr>Aucune demande de contact reçue pour le moment. Vos demandes apparaîtront ici.</Tr></Text>
            ) : (
              d.demandes.map((dm) => <CarteDemande key={dm.id} d={dm} />)
            )}
          </>
        ) : null}

        {/* Aperçu catalogue */}
        {typeCatalogue === "storiz" ? (
          <>
            <Text style={stylesPro.section}><Tr>Catalogue Boutique & Articles</Tr></Text>
            {d.products.length === 0 ? (
              <Text style={stylesPro.vide}><Tr>Aucun produit enregistré pour le moment.</Tr></Text>
            ) : (
              d.products.slice(0, 6).map((p) => (
                <Apercu key={p.id} image={p.images?.[0]} titre={p.titre} detail={p.categorie ?? ""} prix={p.prix_final} />
              ))
            )}
          </>
        ) : typeCatalogue === "immobilier" ? (
          <>
            <Text style={stylesPro.section}><Tr>Biens & Résidences en Ligne</Tr></Text>
            {d.biens.length === 0 ? (
              <Text style={stylesPro.vide}><Tr>Aucun bien enregistré dans votre catalogue.</Tr></Text>
            ) : (
              d.biens.slice(0, 6).map((b) => (
                <Apercu key={b.id} image={b.images?.[0]} titre={b.titre} detail={`${b.ville} · ${Tauto(b.type_transaction === "location" ? "Location" : "Vente")}`} prix={b.prix} />
              ))
            )}
          </>
        ) : null}
      </ScrollView>

      <BoostSheet visible={Boolean(boost)} onClose={() => { setBoost(null); tableau.refetch(); }} videoUrl={boost ?? ""} etablissement />

      <Sheet visible={Boolean(edition)} onClose={() => setEdition(null)} title={Tauto("Modifier la description de la vidéo")} icon="edit">
        <Field
          label={Tauto("Légende / Texte accompagnateur")}
          value={texte}
          onChangeText={setTexte}
          placeholder={Tauto("Ex: Découvrez notre nouvelle résidence à Abidjan...")}
          multiline
          style={{ minHeight: 100, textAlignVertical: "top" }}
        />
        <Button label="Enregistrer" icon="check" onPress={enregistrerLegende} loading={legende.isPending} />
      </Sheet>
    </Ecran>
  );
}

function Ecran({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="Espace partenaire" />
      {children}
    </View>
  );
}

function Kpi({ icone, libelle, valeur }: { icone: IconName; libelle: string; valeur: number }) {
  return (
    <View style={styles.kpi}>
      <Icon name={icone} size={18} color={colors.otelixRed} />
      <Text style={styles.kpiValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur.toLocaleString("fr-FR")}</Text>
      <Text style={stylesPro.petit} numberOfLines={2}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Raccourci({ icone, titre, texte, onPress }: { icone: IconName; titre: string; texte: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [stylesPro.carte, styles.raccourci, pressed && { opacity: 0.7 }]}>
      <Icon name={icone} size={22} color={colors.otelixRed} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={stylesPro.titre}><Tr>{titre}</Tr></Text>
        <Text style={stylesPro.petit}><Tr>{texte}</Tr></Text>
      </View>
      <Icon name="chevron-right" size={22} color={colors.white50} />
    </Pressable>
  );
}

function Petit({ icone, libelle, onPress, accent = false, danger = false }: { icone: IconName; libelle: string; onPress: () => void; accent?: boolean; danger?: boolean }) {
  const couleur = danger ? "#F43F5E" : accent ? colors.otelixRed : colors.white70;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.petitBouton, { borderColor: couleur }, pressed && { opacity: 0.6 }]}>
      <Icon name={icone} size={15} color={couleur} />
      <Text style={[styles.petitTexte, { color: couleur }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function CarteDemande({ d }: { d: PartenaireDemande }) {
  const { Tauto } = useT();
  const s = STATUT_DEMANDE[d.statut] ?? STATUT_DEMANDE.nouvelle;
  const tel = (d.client_telephone || "").replace(/[^0-9]/g, "");
  const whatsapp = `https://wa.me/${tel}?text=${encodeURIComponent(
    `Bonjour ${d.client_nom}, suite à votre demande sur OTELIX concernant le bien "${d.bien?.titre || "immobilier"}"...`,
  )}`;
  return (
    <View style={stylesPro.carte}>
      <View style={stylesPro.ligne}>
        <Text style={stylesPro.titre}>{d.client_nom}</Text>
        <Pastille libelle={s.libelle} couleur={s.couleur} />
      </View>
      {d.bien ? <Text style={stylesPro.detail}>{Tauto("Bien concerné")} : {d.bien.titre} · {d.bien.ville}</Text> : null}
      {d.message ? <Text style={stylesPro.petit} numberOfLines={3}>{d.message}</Text> : null}
      <Text style={stylesPro.petit}>{dateCourte(d.created_at)}{d.client_email ? ` · ${d.client_email}` : ""}</Text>
      {tel ? (
        <View style={stylesPro.actions}>
          <Petit icone="chat" libelle="WhatsApp" onPress={() => Linking.openURL(whatsapp)} accent />
          <Petit icone="call" libelle="Appeler" onPress={() => Linking.openURL(`tel:${d.client_telephone}`)} />
        </View>
      ) : null}
    </View>
  );
}

function Apercu({ image, titre, detail, prix }: { image?: string; titre: string; detail: string; prix: number }) {
  return (
    <View style={[stylesPro.carte, styles.apercu]}>
      {urlMedia(image) ? <Image source={{ uri: urlMedia(image) ?? undefined }} style={styles.vignette} contentFit="cover" /> : <View style={[styles.vignette, styles.logoVide]} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={stylesPro.titre} numberOfLines={1}>{titre}</Text>
        <Text style={stylesPro.petit} numberOfLines={1}>{detail}</Text>
      </View>
      <Text style={styles.prix}>{(prix ?? 0).toLocaleString("fr-FR")} F</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fiche: { flexDirection: "row", alignItems: "center", gap: 14 },
  logo: { width: 64, height: 64, borderRadius: 18, backgroundColor: colors.surface },
  logoVide: { alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  nomLigne: { flexDirection: "row", alignItems: "center", gap: 6 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, flexShrink: 1 },
  sousTitre: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase" },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 4 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  raccourci: { flexDirection: "row", alignItems: "center", gap: 12 },
  petitBouton: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  petitTexte: { fontFamily: fonts.interMedium, fontSize: 12 },
  apercu: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 48, height: 48, borderRadius: 10 },
  prix: { color: "#EBA525", fontFamily: fonts.interBold, fontSize: 13 },
});
