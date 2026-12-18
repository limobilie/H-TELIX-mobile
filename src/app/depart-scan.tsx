import { useMutation, useQuery } from "@tanstack/react-query";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** GET /api/checkin-client?res=…&token=… (lien signé envoyé avant le départ). */
interface Dossier {
  reservation?: { statut: string; hotel_id: string };
  hotel?: { nom: string } | null;
  client?: { prenom: string | null; nom: string | null } | null;
}

/**
 * Départ par scan — port de web/app/checkout-scan : le lien de rappel de départ
 * (?res=…&token=…) ouvre cet écran, le voyageur scanne le QR code de la
 * réception (/checkin-digital?hotel=…) et le départ est enregistré par
 * POST /api/checkout-scan, qui vérifie le jeton et l'hôtel.
 */
export default function DepartScanScreen() {
  const { res = "", token = "" } = useLocalSearchParams<{ res?: string; token?: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const [permission, demander] = useCameraPermissions();
  const [erreurQr, setErreurQr] = useState("");
  const verrou = useRef(false);

  const dossier = useQuery({
    queryKey: ["depart-scan", res],
    enabled: Boolean(res),
    retry: false,
    queryFn: () => api<Dossier>(`/api/checkin-client?res=${encodeURIComponent(res)}&token=${encodeURIComponent(token)}`),
  });

  const depart = useMutation({
    mutationFn: (hotelId: string) =>
      api<{ success: boolean; heure?: string }>("/api/checkout-scan", { method: "POST", body: { reservation_id: res, hotel_id: hotelId, token } }),
    onError: () => {
      verrou.current = false;
    },
  });

  const hotelId = dossier.data?.reservation?.hotel_id;
  const hotelNom = dossier.data?.hotel?.nom ?? T("l'hôtel");

  const onScan = useCallback(
    (r: BarcodeScanningResult) => {
      if (verrou.current || !r.data || !hotelId) return;
      let scanne: string | null = null;
      try {
        scanne = new URL(r.data).searchParams.get("hotel");
      } catch {
        return; // pas une URL : on continue de chercher
      }
      if (!scanne) return;
      verrou.current = true;
      if (scanne !== hotelId) {
        setErreurQr(`${T("Ce QR code ne correspond pas à")} ${hotelNom}. ${T("Scannez le code QR affiché à la réception de votre hôtel.")}`);
        setTimeout(() => {
          verrou.current = false;
        }, 2500);
        return;
      }
      setErreurQr("");
      depart.mutate(scanne);
    },
    [hotelId, hotelNom, depart, T],
  );

  if (!res) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message icon="error-outline" title="Lien invalide" text="Aucune réservation trouvée." />
      </View>
    );
  }
  if (dossier.isLoading || !permission) return <Loading />;

  const statut = dossier.data?.reservation?.statut;
  if (depart.isSuccess) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="check-circle"
          title="Départ enregistré"
          text={`${T("Votre départ de")} ${hotelNom} ${T("a été enregistré à")} ${depart.data?.heure ?? ""}. ${T("Merci pour votre séjour !")}`}
          actionLabel="Fermer"
          onAction={() => router.back()}
        />
      </View>
    );
  }
  // check_out (ou réservation annulée) : le serveur répond 410.
  if (statut === "check_out" || (dossier.error instanceof ApiError && dossier.error.status === 410)) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message icon="check-circle" title="Séjour terminé" text="Le départ est déjà enregistré pour cette réservation. Merci pour votre séjour !" />
      </View>
    );
  }
  if (dossier.isError || !dossier.data?.reservation || statut !== "check_in") {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="error-outline"
          title="Départ impossible"
          text={
            dossier.error instanceof ApiError
              ? dossier.error.message
              : dossier.data?.reservation
                ? "Cette réservation n'est pas en cours de séjour."
                : "Réservation introuvable."
          }
        />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Départ" />
        <Message
          icon="qr-code-scanner"
          title="Accès à la caméra"
          text="Autorisez la caméra pour scanner le QR code de la réception."
          actionLabel={permission.canAskAgain ? "Autoriser la caméra" : "Ouvrir les réglages"}
          onAction={() => (permission.canAskAgain ? demander() : Linking.openSettings())}
        />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={depart.isPending ? undefined : onScan} />
      <ScreenHeader title="Départ" transparent />
      <View style={[styles.bas, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.titre}>
          {dossier.data.client?.prenom ? `${dossier.data.client.prenom}, ` : ""}
          <Tr>{"scannez le QR code de la réception"}</Tr>
        </Text>
        <Text style={styles.sous}>{hotelNom}</Text>
        {erreurQr ? <Text style={styles.erreur}>{erreurQr}</Text> : null}
        {depart.isError ? <Text style={styles.erreur}>{depart.error instanceof ApiError ? depart.error.message : T("Erreur réseau. Vérifiez votre connexion et réessayez.")}</Text> : null}
        {depart.isPending ? <Button label="Enregistrement…" loading onPress={() => {}} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  bas: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 20, gap: 8, backgroundColor: "rgba(0,0,0,0.65)" },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, textAlign: "center" },
  sous: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13, textAlign: "center" },
});
