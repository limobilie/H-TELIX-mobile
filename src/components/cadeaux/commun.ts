/** Couleurs communes de l'écran Cadeaux (mêmes valeurs que le web). */
export const ENCRE = "#12131D";
export const ROUGE_DEGRADE = ["#FF3B3B", "#E5000A", "#9E0007"] as const;
export const ROUGE = "#E5000A";

/** Libellé lisible : retire les balises internes ([SCRATCH_DOT]…) et les espaces doubles. */
export function libellePropre(label?: string | null): string {
  return (label || "Cadeau OTELIX").replace(/\[[^\]]+\]/g, "").replace(/\s{2,}/g, " ").trim();
}
