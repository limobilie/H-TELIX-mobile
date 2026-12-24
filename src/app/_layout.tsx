import { Syne_700Bold, Syne_800ExtraBold } from "@expo-google-fonts/syne";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, router, SplashScreen, Stack, ThemeProvider } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { StatusBar } from "expo-status-bar";
import { Fragment, useCallback, useEffect, useState } from "react";
import { EcranDemarrage } from "@/components/EcranDemarrage";
import { MiseAJour } from "@/components/MiseAJour";
import { useSuiviVisites } from "@/hooks/useSuiviVisites";
import { API_URL } from "@/lib/config";
import { hrefWeb } from "@/lib/espaces";
import { ecranPourCheminSite } from "@/lib/liens";
import { surOuvertureNotification } from "@/lib/push";
import { AuthProvider, useAuth } from "@/providers/AuthProvider";
import { LangProvider } from "@/providers/LangProvider";
import { colors } from "@/theme";

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.background, card: colors.surface, primary: colors.otelixRed },
};

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
  );
  const [fontsLoaded, fontError] = useFonts({
    Syne_700Bold,
    Syne_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  return (
    <QueryClientProvider client={queryClient}>
      <LangProvider>
      <AuthProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <Navigation ready={fontsLoaded || Boolean(fontError)} />
        </ThemeProvider>
      </AuthProvider>
      </LangProvider>
    </QueryClientProvider>
  );
}

function Navigation({ ready }: { ready: boolean }) {
  const { initialising, session } = useAuth();
  const connecte = Boolean(session);
  const pret = ready && !initialising;
  useSuiviVisites();

  // L’écran natif est masqué par EcranDemarrage dès qu’il s’affiche (même logo, même fond).
  const [demarrage, setDemarrage] = useState(true);
  const finDemarrage = useCallback(() => setDemarrage(false), []);

  // Clic sur une notification push : écran de l'appli correspondant au lien,
  // sinon page du site : dans l'appli avec la session du compte (espaces
  // professionnels : /admin/…), ou dans le navigateur intégré pour un visiteur.
  // (Rien dans Expo Go, où les push ne sont pas disponibles : voir lib/push.ts.)
  useEffect(() => {
    if (!pret) return;
    return surOuvertureNotification((chemin) => {
      const ecran = ecranPourCheminSite(chemin);
      if (ecran) router.push(ecran as never);
      else if (chemin.startsWith("/") && !chemin.startsWith("//")) {
        if (connecte) router.push(hrefWeb(chemin) as never);
        else WebBrowser.openBrowserAsync(`${API_URL}${chemin}`);
      }
    });
  }, [pret, connecte]);

  const ecranDemarrage = demarrage ? <EcranDemarrage pret={pret} onFini={finDemarrage} /> : null;
  if (!pret) return ecranDemarrage;

  return (
    <Fragment>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="connexion" options={{ presentation: "modal" }} />
      <Stack.Screen name="inscription" options={{ presentation: "modal" }} />
      <Stack.Screen name="mot-de-passe-oublie" options={{ presentation: "modal" }} />
      {/* Geste retour iOS réservé à l'historique de la page (allowsBackForwardNavigationGestures). */}
      <Stack.Screen name="web" options={{ gestureEnabled: false }} />
    </Stack>
    <MiseAJour />
    {ecranDemarrage}
    </Fragment>
  );
}
