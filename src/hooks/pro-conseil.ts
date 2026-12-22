import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/**
 * Majordome Conseil & Yield (web/app/admin/ia-conseil) : POST
 * /api/ai/hotel-analytics, l'hôtel étant déduit de la session côté serveur.
 */
export type PeriodeConseil = "7j" | "30j";

export type KpisConseil = {
  totalRooms: number;
  occupancyRate: number;
  totalRevenue: number;
  adr: number;
  revpar: number;
  aiScore: number | null;
  periodDays: number;
  slowDays: string[];
  peakDays: string[];
};

export type RecommandationConseil = {
  id: string;
  type: "boost_video" | "exchange" | "marche_nocturne" | "dynamic_pricing";
  badge: string;
  title: string;
  description: string;
  impactEstime: string;
  actionCta: string;
  payload?: { href?: string } | null;
};

export type AnalyseConseil = {
  hotel: { id: string; nom: string; ville: string; etoiles: number } | null;
  kpis: KpisConseil | null;
  diagnostic: { synthese: string; pointsForts: string[]; axesAmelioration: string[] } | null;
  recommendations: RecommandationConseil[];
  customAnswer?: string;
};

function analyser(period: PeriodeConseil, query?: string) {
  return api<AnalyseConseil & { success?: boolean }>("/api/ai/hotel-analytics", { method: "POST", body: { period, query } });
}

export function useAnalyseConseil(hotelId: string | null | undefined, period: PeriodeConseil) {
  return useQuery({
    queryKey: ["pro", "ia-conseil", hotelId, period],
    enabled: Boolean(hotelId),
    queryFn: () => analyser(period),
  });
}

/** Question libre au Majordome : renvoie sa réponse (customAnswer). */
export async function demanderAuMajordome(period: PeriodeConseil, question: string): Promise<string> {
  const r = await analyser(period, question);
  return r.customAnswer || "Je n'ai pas pu formuler de recommandation pour cette question.";
}
