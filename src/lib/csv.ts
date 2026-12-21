import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/**
 * Écrit un CSV (BOM UTF-8, séparateur « ; » par défaut, lisible par Excel)
 * dans le cache puis ouvre la feuille de partage.
 */
export async function partagerCsv(nomFichier: string, lignes: (string | number | null | undefined)[][], separateur = ";"): Promise<void> {
  const csv = lignes
    .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(separateur))
    .join("\n");
  const f = new File(Paths.cache, nomFichier.endsWith(".csv") ? nomFichier : `${nomFichier}.csv`);
  if (f.exists) f.delete();
  f.create();
  f.write(`\uFEFF${csv}`);
  await Sharing.shareAsync(f.uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text" });
}
