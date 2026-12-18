import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { ApiError, apiEnvoyerImage } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import type { IconName } from "@/components/ui/Icon";
import { useTempsReel } from "./pro";

/**
 * Stocks de l'hôtel — mêmes données et mêmes règles que
 * web/app/admin/stocks : articles (table stocks), historique des
 * entrées/sorties (mouvements_stock), ajustement ±1 tracé dans l'historique.
 */

export type CategorieStock = "linge" | "produits" | "boissons" | "alimentaire" | "menage" | "papeterie" | "technique" | "autre";
export type StatutStock = "ok" | "bas" | "rupture";

export type ArticleStock = {
  id: string;
  hotel_id: string;
  nom: string;
  categorie: CategorieStock;
  categorie_libre: string | null;
  quantite: number;
  unite: string;
  seuil_alerte: number;
  prix_unitaire: number | null;
  fournisseur: string | null;
  notes: string | null;
  photo_url: string | null;
};

export type MouvementStock = {
  id: string;
  type: "entree" | "sortie";
  quantite: number;
  motif: string | null;
  created_at: string;
  stocks: { nom: string } | null;
  personnel: { nom: string; prenom: string } | null;
};

export const CATEGORIES_STOCK: Record<CategorieStock, { libelle: string; icone: IconName }> = {
  linge: { libelle: "Linge & Textile", icone: "dry-cleaning" },
  produits: { libelle: "Produits d'accueil", icone: "soap" },
  boissons: { libelle: "Boissons", icone: "local-bar" },
  alimentaire: { libelle: "Alimentaire", icone: "restaurant" },
  menage: { libelle: "Ménage & Nettoyage", icone: "cleaning-services" },
  papeterie: { libelle: "Papeterie", icone: "article" },
  technique: { libelle: "Technique", icone: "build" },
  autre: { libelle: "Autre", icone: "category" },
};

export const UNITES_STOCK = ["pièce", "pcs", "kg", "g", "litre", "ml", "paquet", "boîte", "rouleau", "carton", "sac", "bouteille"];

export function statutStock(a: Pick<ArticleStock, "quantite" | "seuil_alerte">): StatutStock {
  if (a.quantite <= 0) return "rupture";
  if (a.quantite <= a.seuil_alerte) return "bas";
  return "ok";
}

/** Le libellé personnalisé prime sur « Autre » quand il est renseigné. */
export function libelleCategorie(a: Pick<ArticleStock, "categorie" | "categorie_libre">): string {
  if (a.categorie === "autre" && a.categorie_libre?.trim()) return a.categorie_libre;
  return (CATEGORIES_STOCK[a.categorie] ?? CATEGORIES_STOCK.autre).libelle;
}

export function useStocks(hotelId: string | null | undefined) {
  const cle = ["pro", "stocks", hotelId] as const;
  useTempsReel(hotelId, ["stocks", "mouvements_stock"], cle);
  return useQuery({
    queryKey: cle,
    enabled: Boolean(hotelId),
    queryFn: async () => {
      const [articles, mouvements] = await Promise.all([
        supabase.from("stocks").select("*").eq("hotel_id", hotelId!).order("categorie").order("nom"),
        supabase
          .from("mouvements_stock")
          .select("id, type, quantite, motif, created_at, stocks(nom), personnel(nom,prenom)")
          .eq("hotel_id", hotelId!)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (articles.error) throw new Error("Impossible de charger les stocks.");
      return {
        articles: (articles.data ?? []) as ArticleStock[],
        mouvements: (mouvements.data ?? []) as unknown as MouvementStock[],
      };
    },
  });
}

export type FormulaireArticle = {
  nom: string;
  categorie: CategorieStock;
  categorie_libre: string;
  quantite: string;
  unite: string;
  seuil_alerte: string;
  prix_unitaire: string;
  fournisseur: string;
  notes: string;
  photo_url: string;
};

const entier = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export function useActionsStocks(hotelId: string | null | undefined) {
  const queryClient = useQueryClient();
  const cle = ["pro", "stocks", hotelId];
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: cle });

  const enregistrer = useMutation({
    mutationFn: async ({ id, form }: { id?: string; form: FormulaireArticle }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const payload = {
        hotel_id: hotelId,
        nom: form.nom.trim(),
        categorie: form.categorie,
        categorie_libre: form.categorie === "autre" ? form.categorie_libre.trim() || null : null,
        quantite: entier(form.quantite),
        unite: form.unite,
        seuil_alerte: entier(form.seuil_alerte),
        prix_unitaire: form.prix_unitaire.trim() ? entier(form.prix_unitaire) : null,
        fournisseur: form.fournisseur.trim() || null,
        notes: form.notes.trim() || null,
        photo_url: form.photo_url.trim() || null,
      };
      const envoyer = (p: Partial<typeof payload>) =>
        id ? supabase.from("stocks").update(p).eq("id", id) : supabase.from("stocks").insert(p);
      let { error } = await envoyer(payload);
      // Comme le web : on retente sans categorie_libre si la colonne
      // n'existe pas encore (migration non appliquée).
      if (error && /categorie_libre/i.test(error.message ?? "")) {
        const repli: Partial<typeof payload> = { ...payload };
        delete repli.categorie_libre;
        ({ error } = await envoyer(repli));
      }
      if (error) throw new Error(error.message || "Erreur lors de l'enregistrement.");
    },
    onSuccess: rafraichir,
  });

  const ajuster = useMutation({
    mutationFn: async ({ article, delta }: { article: ArticleStock; delta: number }) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const nouvelle = Math.max(0, article.quantite + delta);
      const reel = nouvelle - article.quantite;
      const { error } = await supabase.from("stocks").update({ quantite: nouvelle }).eq("id", article.id);
      if (error) throw new Error(error.message);
      if (reel !== 0) {
        await supabase.from("mouvements_stock").insert({
          hotel_id: hotelId,
          stock_id: article.id,
          type: reel > 0 ? "entree" : "sortie",
          quantite: Math.abs(reel),
          motif: "Ajustement manuel depuis le back-office",
        });
      }
    },
    onMutate: async ({ article, delta }) => {
      // Mise à jour immédiate de l'écran, comme le web.
      await queryClient.cancelQueries({ queryKey: cle });
      queryClient.setQueryData(cle, (d: { articles: ArticleStock[]; mouvements: MouvementStock[] } | undefined) =>
        d ? { ...d, articles: d.articles.map((a) => (a.id === article.id ? { ...a, quantite: Math.max(0, a.quantite + delta) } : a)) } : d,
      );
    },
    onSettled: rafraichir,
  });

  const supprimer = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stocks").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: rafraichir,
  });

  /** Choisit une photo et l'envoie (même chemin de stockage que le web). */
  const photo = useMutation({
    mutationFn: async (articleId: string) => {
      if (!hotelId) throw new Error("Établissement introuvable.");
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new ApiError("Autorisez l'accès à vos photos.", 0);
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
      if (r.canceled || !r.assets[0]) return null;
      const a = r.assets[0];
      if (a.fileSize && a.fileSize > 10 * 1024 * 1024) throw new ApiError("Image trop volumineuse (10 Mo maximum).", 0);
      const res = await apiEnvoyerImage<{ success?: boolean; url?: string; error?: string }>("/api/hotel/upload", a, {
        storagePath: `hotels/${hotelId}/stocks/article-${articleId}-${Date.now()}.jpg`,
        bucket: "hotel-images",
      });
      if (!res.url) throw new Error(res.error || "Erreur upload");
      return res.url;
    },
  });

  return { enregistrer, ajuster, supprimer, photo };
}
