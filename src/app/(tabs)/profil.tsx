import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProfilHotel } from "@/components/hotels/ProfilHotel";
import { EcranCompte } from "@/components/profil/EcranCompte";
import { ProfilVoyageur } from "@/components/profil/ProfilVoyageur";
import { BoutonCadre } from "@/components/ui/BoutonCadre";
import { Loading, Message } from "@/components/ui/States";
import { useInfosPro } from "@/hooks/pro";
import { useAuth } from "@/providers/AuthProvider";
import { colors, TAB_BAR_HEIGHT } from "@/theme";

// Comptes internes : comme sur le site (FeedBottomNav, profilSelonRole), ils
// n'atterrissent jamais sur un profil voyageur. Le superadmin, lui, a le sien.
const ROLES_SANS_PROFIL_VOYAGEUR = ["hotel_admin", "hotel_staff", "comptable", "commercial", "responsable_commercial", "partenaire"];

/**
 * Onglet Profil — comme le site : son propre profil voyageur en vue
 * propriétaire, avec le menu (ancien écran Profil) derrière le bouton ☰.
 */
export default function ProfilScreen() {
  const insets = useSafeAreaInsets();
  const { session, userId, role } = useAuth();
  const infos = useInfosPro();

  if (!session || !userId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Message
          icon="person"
          title="Mon profil"
          text="Connectez-vous pour retrouver votre carnet de voyage, vos séjours et vos points."
          actionLabel="Se connecter"
          onAction={() => router.push("/connexion")}
        />
        <View style={{ paddingHorizontal: 24, paddingBottom: insets.bottom + TAB_BAR_HEIGHT + 24 }}>
          <BoutonCadre label="À propos d'OTELIX" icon="info-outline" onPress={() => router.push("/a-propos")} />
        </View>
      </View>
    );
  }
  // Hôtel : sa fiche publique en vue propriétaire, comme « Mon profil » du site
  // (FeedBottomNav → /hotels/{hotelId}) ; le menu du compte est derrière ☰.
  if (role === "hotel_admin" || role === "hotel_staff") {
    if (infos.isLoading) return <Loading />;
    if (infos.data?.hotelId) return <ProfilHotel id={infos.data.hotelId} dansOnglet />;
  }
  if (role && ROLES_SANS_PROFIL_VOYAGEUR.includes(role)) return <EcranCompte />;
  return <ProfilVoyageur idOuPseudo={userId} dansOnglet />;
}
