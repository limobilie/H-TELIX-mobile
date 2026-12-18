import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  CATEGORIES_STOCK,
  UNITES_STOCK,
  libelleCategorie,
  statutStock,
  useActionsStocks,
  useStocks,
  type ArticleStock,
  type CategorieStock,
  type FormulaireArticle,
  type StatutStock,
} from "@/hooks/pro-stocks";
import { alerte } from "@/lib/alerte";
import { dateHeure, fcfa, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS: Record<StatutStock, { libelle: string; couleur: string }> = {
  ok: { libelle: "En stock", couleur: colors.success },
  bas: { libelle: "Stock bas", couleur: colors.otelixRed },
  rupture: { libelle: "Rupture", couleur: "#EF4444" },
};

const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

/**
 * Stocks (web/app/admin/stocks) : articles, alertes de seuil, ajustement
 * rapide ±1 (tracé dans l'historique), fiche article et historique des
 * entrées/sorties saisies par le magasinier.
 */
export default function StocksScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const stocks = useStocks(hotelId);
  const { ajuster } = useActionsStocks(hotelId);
  const [vue, setVue] = useState<"articles" | "historique">("articles");
  const [recherche, setRecherche] = useState("");
  const [categorie, setCategorie] = useState<CategorieStock | "tous">("tous");
  const [statut, setStatut] = useState<StatutStock | "tous">("tous");
  const [fiche, setFiche] = useState<{ article?: ArticleStock } | null>(null);

  const articles = useMemo(() => stocks.data?.articles ?? [], [stocks.data]);
  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return articles.filter(
      (a) =>
        (!q || a.nom.toLowerCase().includes(q) || (a.fournisseur ?? "").toLowerCase().includes(q)) &&
        (categorie === "tous" || a.categorie === categorie) &&
        (statut === "tous" || statutStock(a) === statut),
    );
  }, [articles, recherche, categorie, statut]);
  const nb = (s: StatutStock) => articles.filter((a) => statutStock(a) === s).length;
  const valeur = articles.reduce((s, a) => s + (a.prix_unitaire ?? 0) * a.quantite, 0);
  const categoriesPresentes = (Object.keys(CATEGORIES_STOCK) as CategorieStock[]).filter((c) => articles.some((a) => a.categorie === c));

  const entete = (
    <View style={{ gap: 12 }}>
      <View style={styles.kpis}>
        <Kpi libelle="Articles" valeur={nombre(articles.length)} />
        <Kpi libelle="Stock bas" valeur={nombre(nb("bas"))} couleur={nb("bas") ? colors.otelixRed : undefined} />
        <Kpi libelle="Rupture" valeur={nombre(nb("rupture"))} couleur={nb("rupture") ? "#EF4444" : undefined} />
      </View>
      {valeur > 0 ? (
        <Text style={stylesPro.petit}><Tr>{"Valeur du stock"}</Tr> : {fcfa(valeur)}</Text>
      ) : null}
      <Puces
        valeur={vue}
        onChange={setVue}
        options={[
          { cle: "articles" as const, libelle: "Articles", nombre: articles.length },
          { cle: "historique" as const, libelle: "Historique", nombre: stocks.data?.mouvements.length ?? 0 },
        ]}
      />
      {vue === "articles" ? (
        <>
          <Field label="Rechercher…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
          <Puces
            valeur={statut}
            onChange={setStatut}
            options={[
              { cle: "tous" as const, libelle: "Tous" },
              ...(Object.keys(STATUTS) as StatutStock[]).map((s) => ({ cle: s, libelle: STATUTS[s].libelle, nombre: nb(s) })),
            ]}
          />
          {categoriesPresentes.length > 1 ? (
            <Puces
              valeur={categorie}
              onChange={setCategorie}
              options={[
                { cle: "tous" as const, libelle: "Toutes catégories" },
                ...categoriesPresentes.map((c) => ({ cle: c, libelle: CATEGORIES_STOCK[c].libelle })),
              ]}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );

  return (
    <EcranHotel
      titre="Stocks"
      chargement={chargement || (Boolean(hotelId) && stocks.isLoading)}
      hotelId={hotelId}
      erreur={stocks.isError}
      onReessayer={() => { stocks.refetch(); }}
      droite={
        <Pressable onPress={() => setFiche({})} hitSlop={10} accessibilityLabel={Tauto("Ajouter un article")} style={styles.rond}>
          <Icon name="add" size={22} />
        </Pressable>
      }
    >
      {vue === "articles" ? (
        <FlatList
          data={filtres}
          keyExtractor={(a) => a.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
          refreshing={stocks.isRefetching}
          onRefresh={() => { stocks.refetch(); }}
          ListHeaderComponent={entete}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun article trouvé."}</Tr></Text>}
          renderItem={({ item: a }) => {
            const s = STATUTS[statutStock(a)];
            const enCours = ajuster.isPending && ajuster.variables?.article.id === a.id;
            return (
              <Pressable onPress={() => setFiche({ article: a })} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
                <View style={styles.rangee}>
                  {a.photo_url ? (
                    <Image source={{ uri: a.photo_url }} style={styles.vignette} contentFit="cover" />
                  ) : (
                    <View style={[styles.vignette, styles.vignetteVide]}>
                      <Icon name={CATEGORIES_STOCK[a.categorie]?.icone ?? "category"} size={22} color={colors.white50} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={stylesPro.titre} numberOfLines={1}>{a.nom}</Text>
                    <Text style={stylesPro.petit}>{Tauto(libelleCategorie(a))}{a.fournisseur ? ` · ${a.fournisseur}` : ""}</Text>
                    <Pastille libelle={s.libelle} couleur={s.couleur} />
                  </View>
                </View>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.petit}>
                    <Tr>{"Seuil"}</Tr> {nombre(a.seuil_alerte)}{a.prix_unitaire ? ` · ${fcfa(a.prix_unitaire)} / ${a.unite}` : ""}
                  </Text>
                  <View style={styles.compteur}>
                    <Pressable
                      onPress={() => ajuster.mutate({ article: a, delta: -1 }, { onError: erreur })}
                      disabled={enCours || a.quantite <= 0}
                      hitSlop={8}
                      accessibilityLabel={Tauto("Retirer une unité")}
                      style={[styles.bouton, a.quantite <= 0 && { opacity: 0.4 }]}
                    >
                      <Icon name="remove" size={18} />
                    </Pressable>
                    <Text style={[styles.quantite, { color: s.couleur }]}>{nombre(a.quantite)} <Text style={styles.unite}>{a.unite}</Text></Text>
                    <Pressable
                      onPress={() => ajuster.mutate({ article: a, delta: 1 }, { onError: erreur })}
                      disabled={enCours}
                      hitSlop={8}
                      accessibilityLabel={Tauto("Ajouter une unité")}
                      style={styles.bouton}
                    >
                      <Icon name="add" size={18} />
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={stocks.data?.mouvements ?? []}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={stocks.isRefetching}
          onRefresh={() => { stocks.refetch(); }}
          ListHeaderComponent={entete}
          ListEmptyComponent={
            <Text style={stylesPro.vide}>
              <Tr>{"Les entrées et sorties saisies par le magasinier depuis l'espace Stock apparaîtront ici."}</Tr>
            </Text>
          }
          renderItem={({ item: m }) => {
            const entree = m.type === "entree";
            const par = m.personnel ? `${m.personnel.prenom} ${m.personnel.nom}`.trim() : null;
            return (
              <View style={[stylesPro.carte, styles.rangee]}>
                <Icon name={entree ? "south-west" : "north-east"} size={22} color={entree ? colors.success : colors.otelixRed} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={stylesPro.titre} numberOfLines={1}>{m.stocks?.nom ?? "—"}</Text>
                  <Text style={stylesPro.petit}>{dateHeure(m.created_at)}{par ? ` · ${par}` : ""}</Text>
                  {m.motif ? <Text style={stylesPro.petit}>{Tauto(m.motif)}</Text> : null}
                </View>
                <Text style={[styles.quantite, { color: entree ? colors.success : colors.otelixRed }]}>
                  {entree ? "+" : "−"}{nombre(m.quantite)}
                </Text>
              </View>
            );
          }}
        />
      )}

      {fiche ? <FicheArticle article={fiche.article} hotelId={hotelId} onClose={() => setFiche(null)} /> : null}
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Options({ valeurs, valeur, onChange, libelle }: { valeurs: string[]; valeur: string; onChange: (v: string) => void; libelle?: (v: string) => string }) {
  const { Tauto } = useT();
  return (
    <View style={styles.options}>
      {valeurs.map((v) => (
        <Pressable key={v} onPress={() => onChange(v)} style={[styles.option, valeur === v && styles.optionActive]}>
          <Text style={[styles.optionTexte, valeur === v && { color: colors.white }]}>{Tauto(libelle ? libelle(v) : v)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const VIDE: FormulaireArticle = {
  nom: "", categorie: "linge", categorie_libre: "", quantite: "0", unite: "pièce",
  seuil_alerte: "5", prix_unitaire: "", fournisseur: "", notes: "", photo_url: "",
};

function FicheArticle({ article, hotelId, onClose }: { article?: ArticleStock; hotelId: string | null; onClose: () => void }) {
  const { enregistrer, supprimer, photo } = useActionsStocks(hotelId);
  const [form, setForm] = useState<FormulaireArticle>(() =>
    article
      ? {
          nom: article.nom,
          categorie: article.categorie,
          categorie_libre: article.categorie_libre ?? "",
          quantite: String(article.quantite),
          unite: article.unite,
          seuil_alerte: String(article.seuil_alerte),
          prix_unitaire: article.prix_unitaire != null ? String(article.prix_unitaire) : "",
          fournisseur: article.fournisseur ?? "",
          notes: article.notes ?? "",
          photo_url: article.photo_url ?? "",
        }
      : VIDE,
  );
  // Identifiant du chemin de la photo d'un nouvel article (comme le web).
  const [idPhoto, setIdPhoto] = useState(() => article?.id ?? `nouveau-${Date.now()}`);
  const set = <K extends keyof FormulaireArticle>(k: K, v: FormulaireArticle[K]) => setForm((f) => ({ ...f, [k]: v }));
  const unites = UNITES_STOCK.includes(form.unite) ? UNITES_STOCK : [form.unite, ...UNITES_STOCK];

  const sauver = (fermer: boolean) =>
    enregistrer.mutate(
      { id: article?.id, form },
      {
        onSuccess: () => {
          if (fermer) return onClose();
          setForm(VIDE);
          setIdPhoto(`nouveau-${Date.now()}`);
        },
        onError: erreur,
      },
    );

  const confirmerSuppression = () => {
    if (!article) return;
    alerte(`Supprimer « ${article.nom} » ?`, "Cette action est irréversible.", [
      { text: "Annuler", style: "cancel" },
      { text: "Supprimer", style: "destructive", onPress: () => supprimer.mutate(article.id, { onSuccess: onClose, onError: erreur }) },
    ]);
  };

  return (
    <Sheet visible onClose={onClose} title={article ? "Modifier l'article" : "Ajouter un article"} icon="inventory-2">
      <Field label="Nom de l'article *" value={form.nom} onChangeText={(v) => set("nom", v)} placeholder="Ex: Draps blancs 180×200" />
      <Text style={stylesPro.section}><Tr>{"Catégorie"}</Tr></Text>
      <Options
        valeurs={Object.keys(CATEGORIES_STOCK)}
        valeur={form.categorie}
        onChange={(v) => set("categorie", v as CategorieStock)}
        libelle={(v) => CATEGORIES_STOCK[v as CategorieStock].libelle}
      />
      {form.categorie === "autre" ? (
        <Field label="Précisez la catégorie" value={form.categorie_libre} onChangeText={(v) => set("categorie_libre", v)} placeholder="Ex : Équipement bar, Décoration…" />
      ) : null}
      <Text style={stylesPro.section}><Tr>{"Unité"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {unites.map((u) => (
          <Pressable key={u} onPress={() => set("unite", u)} style={[styles.option, form.unite === u && styles.optionActive]}>
            <Text style={[styles.optionTexte, form.unite === u && { color: colors.white }]}>{u}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.deux}>
        <View style={{ flex: 1 }}>
          <Field label="Quantité en stock" value={form.quantite} onChangeText={(v) => set("quantite", v)} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Seuil d'alerte" value={form.seuil_alerte} onChangeText={(v) => set("seuil_alerte", v)} keyboardType="numeric" />
        </View>
      </View>
      <Field label="Prix unitaire (FCFA)" value={form.prix_unitaire} onChangeText={(v) => set("prix_unitaire", v)} keyboardType="numeric" placeholder="Optionnel" />
      <Field label="Fournisseur" value={form.fournisseur} onChangeText={(v) => set("fournisseur", v)} placeholder="Optionnel" />
      <Field label="Notes" value={form.notes} onChangeText={(v) => set("notes", v)} multiline placeholder="Remarques, emplacement…" />

      <Text style={stylesPro.section}><Tr>{"Photo de l'article"}</Tr></Text>
      <View style={styles.rangee}>
        {form.photo_url ? (
          <Image source={{ uri: form.photo_url }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={[styles.photo, styles.vignetteVide]}>
            <Icon name="photo-camera" size={26} color={colors.white50} />
          </View>
        )}
        <View style={{ flex: 1, gap: 8 }}>
          <Button
            label={form.photo_url ? "Changer la photo" : "Ajouter une photo"}
            icon="photo-library"
            variant="secondary"
            loading={photo.isPending}
            onPress={() => photo.mutate(idPhoto, { onSuccess: (url) => { if (url) set("photo_url", url); }, onError: erreur })}
          />
          {form.photo_url ? (
            <Button label="Retirer la photo" icon="delete-outline" variant="secondary" onPress={() => set("photo_url", "")} />
          ) : null}
        </View>
      </View>

      {!article ? (
        <Button
          label="Ajouter un autre"
          icon="add"
          variant="secondary"
          loading={enregistrer.isPending}
          disabled={!form.nom.trim() || photo.isPending}
          onPress={() => sauver(false)}
        />
      ) : null}
      <Button
        label={article ? "Mettre à jour" : "Enregistrer"}
        icon="check"
        loading={enregistrer.isPending}
        disabled={!form.nom.trim() || photo.isPending}
        onPress={() => sauver(true)}
      />
      {article ? (
        <Button label="Supprimer" icon="delete" variant="secondary" loading={supprimer.isPending} onPress={confirmerSuppression} />
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  kpis: { flexDirection: "row", gap: 10 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 20 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 52, height: 52, borderRadius: 12 },
  vignetteVide: { backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  photo: { width: 96, height: 96, borderRadius: 14 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 10 },
  bouton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  quantite: { fontFamily: fonts.interBold, fontSize: 17, minWidth: 40, textAlign: "center" },
  unite: { fontFamily: fonts.interMedium, fontSize: 12, color: colors.white50 },
  deux: { flexDirection: "row", gap: 10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
