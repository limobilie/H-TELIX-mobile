import { Syne_700Bold, Syne_800ExtraBold } from "@expo-google-fonts/syne";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/providers/AuthProvider";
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
      <AuthProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="light" />
          <Navigation ready={fontsLoaded || Boolean(fontError)} />
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function Navigation({ ready }: { ready: boolean }) {
  const { initialising } = useAuth();
  const pret = ready && !initialising;

  useEffect(() => {
    if (pret) SplashScreen.hideAsync();
  }, [pret]);

  if (!pret) return null;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="connexion" options={{ presentation: "modal" }} />
      <Stack.Screen name="inscription" options={{ presentation: "modal" }} />
      <Stack.Screen name="mot-de-passe-oublie" options={{ presentation: "modal" }} />
    </Stack>
  );
}
