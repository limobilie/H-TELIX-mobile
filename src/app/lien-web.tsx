import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Loading } from "@/components/ui/States";
import { analyserQr } from "@/lib/qr";

/**
 * Lien universel OTELIX sans écran natif (ex. enregistrement sur place) :
 * ouvert dans le navigateur intégré, puis retour à l'appli. Seuls les liens
 * que analyserQr reconnaît comme pages OTELIX sont ouverts.
 */
export default function LienWebScreen() {
  const { url = "" } = useLocalSearchParams<{ url?: string }>();
  useEffect(() => {
    const action = analyserQr(url);
    const fin = () => (router.canGoBack() ? router.back() : router.replace("/"));
    if (action.type === "web") WebBrowser.openBrowserAsync(action.url).catch(() => {}).finally(fin);
    else fin();
  }, [url]);
  return <Loading />;
}
