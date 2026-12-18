import { useT } from "@/providers/LangProvider";

/**
 * Libellé français traduit selon la langue de l'appli, à placer dans un
 * <Text> : <Text style={…}><Tr>Mes favoris</Tr></Text>. Un texte contenant des
 * chiffres reste tel quel (voir traduireAuto dans lib/i18n.ts).
 */
export function Tr({ children }: { children: string }) {
  const { Tauto } = useT();
  return <>{Tauto(children)}</>;
}
