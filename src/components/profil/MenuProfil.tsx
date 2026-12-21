import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { BoutonCadre } from "@/components/ui/BoutonCadre";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useNouveauxCadeaux } from "@/hooks/useNouveauxCadeaux";
import { alerte } from "@/lib/alerte";
import { accueilPro } from "@/lib/espaces";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";

// Rôles qui ont un espace professionnel (écran /pro, voir lib/espaces.ts).
const ROLES_PRO = ["hotel_admin", "hotel_staff", "superadmin", "super_admin", "comptable", "commercial", "responsable_commercial", "partenaire"];

/**
 * Menu du profil — équivalent du tiroir Profil du site
 * (web/components/ui/ProfileDrawer.tsx) : séjour, compte, espaces,
 * déconnexion. Reprend tous les raccourcis de l'ancien écran Profil.
 */
export function MenuProfil({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { role, signOut } = useAuth();
  const cadeaux = useNouveauxCadeaux();
  const estPro = role ? ROLES_PRO.includes(role) : false;

  // Ferme le menu puis ouvre l'écran demandé.
  const aller = (chemin: string) => {
    onClose();
    router.push(chemin as never);
  };
  const deconnexion = () =>
    alerte("Se déconnecter ?", undefined, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Se déconnecter",
        style: "destructive",
        onPress: () => {
          onClose();
          signOut();
        },
      },
    ]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Menu" icon="menu">
      {estPro ? <BoutonCadre label="Mon espace professionnel" icon="work-outline" onPress={() => aller(accueilPro(role) ?? "/pro")} /> : null}

      <Text style={styles.section}><Tr>{"Mon séjour"}</Tr></Text>
      <BoutonCadre label="Pass séjour" icon="key" onPress={() => aller("/sejour")} />
      <BoutonCadre label="Ouvrir mon carnet de voyage" icon="menu-book" onPress={() => aller("/carnet")} />
      <BoutonCadre label="Room service" icon="room-service" onPress={() => aller("/room-service")} />
      <BoutonCadre label="Réserver un taxi" icon="local-taxi" onPress={() => aller("/taxi")} />
      <BoutonCadre label="Lives" icon="sensors" onPress={() => aller("/lives")} />
      <Button label="Scanner un QR code de l’hôtel" icon="qr-code-scanner" onPress={() => aller("/scanner")} />

      <Text style={styles.section}><Tr>{"Mon compte"}</Tr></Text>
      <BoutonCadre label={cadeaux.total > 0 ? `Cadeaux (${cadeaux.total})` : "Cadeaux"} icon="redeem" onPress={() => aller("/cadeaux")} />
      <BoutonCadre label="Statistiques" icon="insights" onPress={() => aller("/depenses")} />
      <BoutonCadre label="Majordome IA" icon="support-agent" onPress={() => aller("/majordome")} />
      <BoutonCadre label="Espace créateur" icon="video-library" onPress={() => aller("/createur")} />
      <BoutonCadre label="Mes favoris" icon="favorite" onPress={() => aller("/favoris")} />
      <BoutonCadre label="Boutique STORIZ Mode" icon="shopping-bag" onPress={() => aller("/boutique")} />
      <BoutonCadre label="Mes publications" icon="video-library" onPress={() => aller("/mes-videos")} />
      <BoutonCadre label="Paramètres et compte" icon="settings" onPress={() => aller("/compte")} />
      <BoutonCadre label="À propos d'OTELIX" icon="info-outline" onPress={() => aller("/a-propos")} />

      <View style={{ height: 8 }} />
      <BoutonCadre label="Se déconnecter" icon="logout" onPress={deconnexion} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, marginTop: 6 },
});
