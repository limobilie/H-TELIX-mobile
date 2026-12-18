import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/Icon";
import { Message } from "@/components/ui/States";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro, usePlanHotel } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { espacePourRole, etatModule, hrefModule } from "@/lib/espaces";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";

/**
 * Accueil de l'espace professionnel du compte connecté : tous les modules du
 * site pour son rôle. Écran natif quand il existe, sinon page du site dans
 * l'appli (écran /web).
 */
export default function EspaceProScreen() {
  const insets = useSafeAreaInsets();
  const { session, role } = useAuth();
  const espace = espacePourRole(role);
  // Verrous de formule et services de l'établissement (hôtelier seulement).
  const hotelier = role === "hotel_admin" || role === "hotel_staff";
  const { hotelId } = useHotelPro();
  const plan = usePlanHotel(hotelier ? hotelId : null);

  if (!session || !espace) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Espace professionnel" />
        <Message
          icon="work-outline"
          title="Aucun espace professionnel"
          text={session ? "Ce compte n'a pas d'espace professionnel." : "Connectez-vous avec votre compte professionnel."}
          actionLabel={session ? undefined : "Se connecter"}
          onAction={session ? undefined : () => router.push("/connexion")}
        />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScreenHeader title={espace.titre} />
      <ScrollView contentContainerStyle={[styles.grille, { paddingBottom: insets.bottom + 32 }]}>
        {espace.modules.map((m) => {
          const etat = hotelier ? etatModule(m, plan.data) : null;
          if (etat === "masque") return null;
          return (
            <Pressable
              key={m.libelle}
              accessibilityRole="button"
              accessibilityState={{ disabled: Boolean(etat) }}
              onPress={() => (etat ? alerte(m.libelle, etat) : router.push(hrefModule(m) as never))}
              style={({ pressed }) => [styles.tuile, etat ? { opacity: 0.4 } : null, pressed && { opacity: 0.7 }]}
            >
              <Icon name={m.icone} size={26} color={m.ecran && !etat ? colors.otelixRed : colors.white} />
              <Text style={styles.libelle} numberOfLines={2}><Tr>{m.libelle}</Tr></Text>
              {etat ? <View style={styles.cadenas}><Icon name="lock" size={14} color={colors.otelixRed} /></View> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 16 },
  tuile: {
    width: "31%",
    flexGrow: 1,
    minHeight: 96,
    borderRadius: 16,
    padding: 12,
    gap: 8,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white10,
  },
  cadenas: { position: "absolute", top: 8, right: 8 },
  libelle: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12, textAlign: "center" },
});
