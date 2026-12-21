import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from "react";
import { BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as WebViewNatif, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import type { ShouldStartLoadRequest, WebViewErrorEvent } from "react-native-webview/lib/WebViewTypes";
import { Icon } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { domainesOtelix } from "@/lib/qr";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Jeton = { tokenHash: string; userId: string; next: string };

/**
 * Les types publiés de react-native-webview 14 (intersection des props iOS,
 * Android et Windows) se réduisent à « never » avec TypeScript 6 / React
 * 19.3 : on déclare ici les seules props utilisées par cet écran.
 */
type ProprietesWebView = {
  ref?: Ref<WebViewNatif>;
  source: { uri: string; method?: string; body?: string; headers?: Record<string, string> };
  style?: object;
  originWhitelist?: string[];
  injectedJavaScriptBeforeContentLoaded?: string;
  onMessage?: (e: WebViewMessageEvent) => void;
  onShouldStartLoadWithRequest?: (req: ShouldStartLoadRequest) => boolean;
  onNavigationStateChange?: (nav: WebViewNavigation) => void;
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onError?: (e: WebViewErrorEvent) => void;
  setSupportMultipleWindows?: boolean;
  allowsBackForwardNavigationGestures?: boolean;
  allowsInlineMediaPlayback?: boolean;
  mediaPlaybackRequiresUserAction?: boolean;
  mediaCapturePermissionGrantType?: "grantIfSameHostElsePrompt";
  sharedCookiesEnabled?: boolean;
  thirdPartyCookiesEnabled?: boolean;
  domStorageEnabled?: boolean;
  javaScriptEnabled?: boolean;
  pullToRefreshEnabled?: boolean;
  applicationNameForUserAgent?: string;
};
const WebView = WebViewNatif as unknown as ComponentType<ProprietesWebView>;

/** Domaines tiers qui doivent rester dans la WebView (paiement d'abonnement Jèko). */
const DOMAINES_INTERNES_TIERS = [/(^|\.)jeko\.africa$/i];

/**
 * Avant le chargement de chaque page : signale à l'appli la déconnexion faite
 * depuis le site. /api/auth/signout ferme la session de façon globale, donc
 * aussi celle de l'appli : on déconnecte l'appli proprement en même temps.
 */
const SCRIPT_AVANT_CHARGEMENT = `
(function () {
  window.__OTELIX_APP__ = true;
  var f = window.fetch;
  if (f && !f.__otelix) {
    window.fetch = function (entree, init) {
      try {
        var url = typeof entree === "string" ? entree : (entree && entree.url) || "";
        if (url.indexOf("/api/auth/signout") !== -1) {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage("otelix:deconnexion");
        }
      } catch (e) {}
      return f.apply(this, arguments);
    };
    window.fetch.__otelix = true;
  }
})();
true;
`;

function estInterne(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return domainesOtelix().has(h) || DOMAINES_INTERNES_TIERS.some((r) => r.test(h));
  } catch {
    return false;
  }
}

/**
 * Page d'un espace professionnel du site (hôtelier, superadmin, comptable,
 * commercial, partenaire…) affichée dans l'appli, avec la session du compte
 * connecté. Paramètres : chemin (« /admin/menage »), titre (facultatif).
 */
export default function WebScreen() {
  const { chemin = "/", titre } = useLocalSearchParams<{ chemin?: string; titre?: string }>();
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const { session, userId, signOut } = useAuth();
  const webRef = useRef<WebViewNatif>(null);
  const [erreurPage, setErreurPage] = useState<string | null>(null);
  const [peutReculer, setPeutReculer] = useState(false);
  const [titrePage, setTitrePage] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);

  const cheminSur = chemin.startsWith("/") && !chemin.startsWith("//") ? chemin : "/";
  const connecte = Boolean(session);

  // Jeton à usage unique : jamais réutilisé depuis le cache (gcTime 0).
  const demande = useQuery({
    queryKey: ["session-web", userId, cheminSur],
    enabled: connecte,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const r = await api<Jeton | null>("/api/auth/session-web/jeton", { method: "POST", body: { next: cheminSur } });
      // Réponse sans jeton (ex. serveur qui ne connaît pas encore cette route et
      // renvoie une page HTML) : erreur visible plutôt qu'un chargement sans fin.
      if (!r || typeof r.tokenHash !== "string" || !r.tokenHash) {
        throw new Error("Le serveur n'a pas pu ouvrir votre espace. Réessayez plus tard ou mettez à jour le site.");
      }
      return r;
    },
  });
  const jeton = demande.data ?? null;
  const erreur = erreurPage ?? (demande.error instanceof Error ? demande.error.message : demande.error ? "Une erreur est survenue." : null);
  const reessayer = () => { setErreurPage(null); demande.refetch(); };

  // Bouton Retour d'Android : page précédente du site, puis écran précédent.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (peutReculer) { webRef.current?.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [peutReculer]);

  const fermer = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/profil")), []);

  const surNavigation = (nav: WebViewNavigation) => {
    setPeutReculer(nav.canGoBack);
    if (nav.title && !nav.title.startsWith("http")) setTitrePage(nav.title.replace(/\s*[|–-]\s*OTELIX.*$/i, ""));
  };

  // Liens externes (WhatsApp, téléphone, sites tiers) : hors de la WebView.
  const autoriser = (req: ShouldStartLoadRequest) => {
    const url = req.url;
    if (url.startsWith("about:") || url.startsWith("data:") || url.startsWith("blob:")) return true;
    if (/^https?:/i.test(url)) {
      if (estInterne(url)) return true;
      WebBrowser.openBrowserAsync(url).catch(() => {});
      return false;
    }
    Linking.openURL(url).catch(() => {});
    return false;
  };

  // Formulaire POST vers /api/auth/session-web. Android envoie toujours un
  // POST de WebView en application/x-www-form-urlencoded et refuse les en-têtes
  // (« source.headers is not supported when using POST ») : en-tête seulement
  // sur iOS. Objet mémorisé : un nouvel objet à chaque rendu relancerait le
  // chargement de la page.
  const source = useMemo(() => {
    if (!jeton) return null;
    const corps = `token_hash=${encodeURIComponent(jeton.tokenHash)}&uid=${encodeURIComponent(jeton.userId)}&next=${encodeURIComponent(jeton.next)}`;
    return {
      uri: `${API_URL}/api/auth/session-web`,
      method: "POST",
      body: corps,
      ...(Platform.OS === "ios" ? { headers: { "Content-Type": "application/x-www-form-urlencoded" } } : {}),
    };
  }, [jeton]);

  if (!connecte) {
    return (
      <View style={styles.root}>
        <Message
          icon="lock"
          title="Connexion requise"
          text="Connectez-vous pour ouvrir votre espace professionnel."
          actionLabel="Se connecter"
          onAction={() => router.push("/connexion")}
        />
      </View>
    );
  }


  return (
    <View style={styles.root}>
      <View style={[styles.barre, { paddingTop: insets.top + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={T("Fermer")} hitSlop={10} onPress={fermer} style={styles.rond}>
          <Icon name="close" size={22} />
        </Pressable>
        {peutReculer ? (
          <Pressable accessibilityRole="button" accessibilityLabel={T("Page précédente")} hitSlop={10} onPress={() => webRef.current?.goBack()} style={styles.rond}>
            <Icon name="arrow-back" size={22} />
          </Pressable>
        ) : null}
        <Text numberOfLines={1} style={styles.titre}>{titrePage || Tauto(titre) || "OTELIX"}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={T("Recharger")} hitSlop={10} onPress={() => webRef.current?.reload()} style={styles.rond}>
          <Icon name="refresh" size={22} />
        </Pressable>
      </View>

      {erreur ? (
        <Message icon="cloud-off" title="Espace indisponible" text={erreur} actionLabel="Réessayer" onAction={reessayer} />
      ) : !source ? (
        <Loading />
      ) : (
        <View style={{ flex: 1 }}>
          <WebView
            ref={webRef}
            source={source}
            style={{ backgroundColor: colors.background }}
            originWhitelist={["*"]}
            injectedJavaScriptBeforeContentLoaded={SCRIPT_AVANT_CHARGEMENT}
            onMessage={(e) => {
              if (e.nativeEvent.data === "otelix:deconnexion") {
                signOut().catch(() => {});
                router.replace("/profil");
              }
            }}
            onShouldStartLoadWithRequest={autoriser}
            onNavigationStateChange={surNavigation}
            onLoadStart={() => setChargement(true)}
            onLoadEnd={() => setChargement(false)}
            onError={(e) => setErreurPage(e.nativeEvent.description || "La page n'a pas pu être chargée.")}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            domStorageEnabled
            javaScriptEnabled
            pullToRefreshEnabled
            applicationNameForUserAgent="OTELIXApp"
          />
          {chargement ? <View style={styles.voile} pointerEvents="none"><Loading /></View> : null}
        </View>
      )}
      <View style={{ height: insets.bottom, backgroundColor: colors.background }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  barre: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
    backgroundColor: colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.white10,
  },
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  titre: { flex: 1, color: colors.white, fontFamily: fonts.syneBold, fontSize: 17, marginHorizontal: 4 },
  voile: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.35)" },
});
