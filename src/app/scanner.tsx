import { useT } from "@/providers/LangProvider";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { analyserQr, type ActionQr } from "@/lib/qr";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/**
 * Scanner de QR codes OTELIX : porte de chambre (services, room service),
 * entrée de l'hôtel (arrivée), départ, lien de pré-enregistrement, fiche
 * d'un hôtel ou d'un voyageur. Les liens OTELIX s'ouvrent dans l'appli (ou
 * dans le navigateur intégré pour les pages web avec jeton) ; un QR qui
 * n'est pas OTELIX est seulement affiché, jamais ouvert d'office.
 */
export default function ScannerScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [permission, demander] = useCameraPermissions();
  const [actif, setActif] = useState(true);
  const [torche, setTorche] = useState(false);
  const [inconnu, setInconnu] = useState<string | null>(null);
  // Le lecteur renvoie le même code plusieurs fois par seconde : un seul traitement.
  const verrou = useRef(false);

  // Caméra coupée quand l'écran n'est plus affiché (une seule caméra active à la fois).
  useFocusEffect(
    useCallback(() => {
      verrou.current = false;
      setActif(true);
      return () => setActif(false);
    }, []),
  );

  const traiter = useCallback(async (action: ActionQr) => {
    if (action.type === "ecran") {
      // Chemin construit par analyserQr à partir des seules routes de l'appli.
      router.push(action.href as never);
      return;
    }
    if (action.type === "web") {
      await WebBrowser.openBrowserAsync(action.url).catch(() => {});
      verrou.current = false;
      return;
    }
    setInconnu(action.contenu);
  }, []);

  const onScan = useCallback(
    (r: BarcodeScanningResult) => {
      if (verrou.current || !r.data) return;
      verrou.current = true;
      traiter(analyserQr(r.data));
    },
    [traiter],
  );

  if (!permission) return <Loading />;

  if (!permission.granted) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Scanner un QR code" />
        <Message
          icon="qr-code-scanner"
          title="Accès à la caméra"
          text={
            permission.canAskAgain
              ? "Autorisez la caméra pour scanner les QR codes de votre hôtel : porte de chambre, arrivée, départ."
              : "L’accès à la caméra a été refusé. Activez-le dans les réglages du téléphone pour scanner les QR codes."
          }
          actionLabel={permission.canAskAgain ? "Autoriser la caméra" : "Ouvrir les réglages"}
          onAction={() => (permission.canAskAgain ? demander() : Linking.openSettings())}
        />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      {actif ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torche}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={inconnu ? undefined : onScan}
        />
      ) : null}

      <View style={styles.voile} pointerEvents="none">
        <View style={styles.cadre}>
          <View style={[styles.coin, styles.coinHG]} />
          <View style={[styles.coin, styles.coinHD]} />
          <View style={[styles.coin, styles.coinBG]} />
          <View style={[styles.coin, styles.coinBD]} />
        </View>
        <Text style={styles.aide}><Tr>{"Placez le QR code OTELIX dans le cadre"}</Tr></Text>
        <Text style={styles.aideSub}><Tr>{"Porte de chambre, entrée de l’hôtel, départ, fiche d’un établissement…"}</Tr></Text>
      </View>

      <ScreenHeader title="Scanner" transparent />

      <View style={[styles.bas, { paddingBottom: insets.bottom + 24 }]}>
        <Pressable
          onPress={() => setTorche((t) => !t)}
          style={[styles.torche, torche && styles.torcheOn]}
          accessibilityRole="button"
          accessibilityLabel={torche ? T("Éteindre la lampe") : T("Allumer la lampe")}
        >
          <Icon name={torche ? "flashlight-off" : "flashlight-on"} size={24} color={torche ? colors.black : colors.white} />
        </Pressable>
      </View>

      <Sheet
        visible={inconnu !== null}
        onClose={() => {
          setInconnu(null);
          verrou.current = false;
        }}
        title="QR code non OTELIX"
        subtitle="Par sécurité, il n’est pas ouvert automatiquement."
        icon="qr-code-2"
      >
        <Text style={styles.contenu} selectable>
          {inconnu}
        </Text>
        <Text style={styles.prudence}>
          <Tr>{"N’y saisissez jamais votre mot de passe ou vos informations de paiement si vous n’êtes pas sûr de sa provenance."}</Tr></Text>
        <Button
          label="Scanner un autre code"
          icon="qr-code-scanner"
          onPress={() => {
            setInconnu(null);
            verrou.current = false;
          }}
        />
      </Sheet>
    </View>
  );
}

const CADRE = 250;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.black },
  voile: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.25)" },
  cadre: { width: CADRE, height: CADRE, marginBottom: 24 },
  coin: { position: "absolute", width: 40, height: 40, borderColor: colors.white },
  coinHG: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 16 },
  coinHD: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 16 },
  coinBG: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 16 },
  coinBD: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 16 },
  aide: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15, textAlign: "center" },
  aideSub: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", marginTop: 6 },
  bas: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" },
  torche: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)", borderWidth: 1, borderColor: colors.white20 },
  torcheOn: { backgroundColor: colors.white },
  contenu: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 14, padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  prudence: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
});
