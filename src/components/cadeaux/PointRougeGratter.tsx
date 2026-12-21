import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { api, ApiError } from "@/lib/api";
import type { PointRouge } from "@/lib/types";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { ENCRE, ROUGE, ROUGE_DEGRADE } from "./commun";

// Même géométrie que le web : point rouge centré sur l'icône, 27 % de sa largeur.
const TAILLE = 224;
const POINT = Math.round(TAILLE * 0.27);
const COULEUR_POINT = "#E6000A";
const SEUIL = 0.5;
// La couche à gratter est une grille de cases : celles touchées disparaissent.
const N = 10;
const CASE = POINT / N;
const PINCEAU = POINT * 0.14; // rayon (le web trace un trait de 28 % de large)

const CASES_DANS_LE_DISQUE = (() => {
  const r: number[] = [];
  for (let i = 0; i < N * N; i++) {
    const cx = (i % N) * CASE + CASE / 2 - POINT / 2;
    const cy = Math.floor(i / N) * CASE + CASE / 2 - POINT / 2;
    if (cx * cx + cy * cy <= (POINT / 2) ** 2) r.push(i);
  }
  return r;
})();

type Phase = "pret" | "revele" | "vide" | "erreur";
type Reponse = { pointsWon: number; newTotalPoints: number | null; available: number };

/**
 * Logo OTELIX dont le point rouge central se gratte pour gagner 0 à 10 points
 * — port de web/components/gamification/RedDotScratch.tsx. Un grattage par
 * réservation confirmée ; tirage et crédit côté serveur (/api/client/bonus/dot).
 */
export function PointRougeGratter({
  statut,
  onCredite,
  onGeste,
}: {
  statut: PointRouge | undefined;
  onCredite: (gagne: number, nouveauTotal: number | null) => void;
  /** Vrai pendant que le doigt gratte : le parent bloque son défilement. */
  onGeste?: (actif: boolean) => void;
}) {
  const { Tauto } = useT();
  const disponiblesServeur = statut?.available ?? 0;
  const [restants, setRestants] = useState<number | null>(null);
  const disponibles = restants ?? disponiblesServeur;
  const [phase, setPhase] = useState<Phase | null>(null);
  const phaseEffective: Phase = phase ?? (disponiblesServeur > 0 ? "pret" : "vide");
  const [points, setPoints] = useState<number | null>(null);
  const [grattees, setGrattees] = useState<Set<number>>(() => new Set());
  const [demande, setDemande] = useState(false);
  const [erreur, setErreur] = useState("");

  const reclamer = async () => {
    try {
      const r = await api<Reponse>("/api/client/bonus/dot", { method: "POST" });
      const gagne = Number(r.pointsWon) || 0;
      setPoints(gagne);
      setRestants(Number(r.available) || 0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onCredite(gagne, typeof r.newTotalPoints === "number" ? r.newTotalPoints : null);
    } catch (e) {
      const corps = e instanceof ApiError ? (e.body as { noScratchLeft?: boolean } | null) : null;
      if (corps?.noScratchLeft) {
        setRestants(0);
        setPhase("vide");
        return;
      }
      setErreur(e instanceof ApiError ? e.message : Tauto("Erreur, réessayez."));
      setPhase("erreur");
    }
  };

  const gratterA = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    setGrattees((avant) => {
      let change = false;
      const suite = new Set(avant);
      for (const i of CASES_DANS_LE_DISQUE) {
        if (suite.has(i)) continue;
        const cx = (i % N) * CASE + CASE / 2;
        const cy = Math.floor(i / N) * CASE + CASE / 2;
        if ((cx - x) ** 2 + (cy - y) ** 2 <= (PINCEAU + CASE / 2) ** 2) {
          suite.add(i);
          change = true;
        }
      }
      return change ? suite : avant;
    });
  };

  const debut = (e: GestureResponderEvent) => {
    if (phaseEffective !== "pret") return;
    onGeste?.(true);
    if (!demande) {
      setDemande(true);
      reclamer();
    }
    gratterA(e);
  };

  const fin = () => {
    onGeste?.(false);
    if (phaseEffective === "pret" && grattees.size / CASES_DANS_LE_DISQUE.length >= SEUIL) setPhase("revele");
  };

  const encore = () => {
    setDemande(false);
    setPoints(null);
    setErreur("");
    setGrattees(new Set());
    setPhase("pret");
  };

  const reessayer = () => {
    setErreur("");
    setDemande(false);
    setGrattees(new Set());
    setPhase(null);
    setRestants(null);
  };

  // Le seuil a pu être atteint avant la réponse du serveur : révélé dès qu'elle arrive.
  const revele = phaseEffective === "revele" && points !== null;
  const couche = phaseEffective === "pret" || (phaseEffective === "revele" && points === null);

  return (
    <View style={styles.racine}>
      <View style={styles.icone}>
        <Image source={require("../../../assets/images/icon.png")} style={StyleSheet.absoluteFill} contentFit="cover" />
        {(phaseEffective === "pret" || phaseEffective === "revele") && disponibles > 0 ? (
          <View style={styles.compteur}><Text style={styles.compteurTxt}>×{disponibles}</Text></View>
        ) : null}

        <View
          style={styles.point}
          onStartShouldSetResponder={() => phaseEffective === "pret"}
          onMoveShouldSetResponder={() => phaseEffective === "pret"}
          onResponderTerminationRequest={() => false}
          onResponderGrant={debut}
          onResponderMove={(e) => phaseEffective === "pret" && gratterA(e)}
          onResponderRelease={fin}
          onResponderTerminate={fin}
          accessibilityLabel={Tauto("Grattez le point rouge")}
        >
          <View style={styles.dessous} pointerEvents="none">
            {points !== null ? (
              <>
                <Text style={styles.gain}>+{points}</Text>
                <Text style={styles.gainUnite}>PTS</Text>
              </>
            ) : demande ? (
              <ActivityIndicator size="small" color={ROUGE} />
            ) : null}
          </View>

          {couche ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              {CASES_DANS_LE_DISQUE.map((i) =>
                grattees.has(i) ? null : (
                  <View
                    key={i}
                    style={{ position: "absolute", left: (i % N) * CASE - 0.5, top: Math.floor(i / N) * CASE - 0.5, width: CASE + 1, height: CASE + 1, backgroundColor: COULEUR_POINT }}
                  />
                ),
              )}
            </View>
          ) : null}

          {phaseEffective === "vide" || phaseEffective === "erreur" ? (
            <View style={[StyleSheet.absoluteFill, styles.verrou]} pointerEvents="none">
              <Icon name="lock" size={22} />
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.textes}>
        {phaseEffective === "pret" ? (
          <Text style={styles.consigne}><Tr>{"Grattez le point rouge pour recevoir votre cadeau (jusqu'à 10 points) !"}</Tr></Text>
        ) : null}

        {revele ? (
          <>
            <Text style={styles.bravo}>
              {Tauto(points! > 0 ? "Bravo ! Vos points ont été crédités sur votre solde." : "Pas de chance cette fois !")}
            </Text>
            {disponibles > 0 ? (
              <Pressable onPress={encore}>
                <LinearGradient colors={ROUGE_DEGRADE} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.encore}>
                  <Icon name="refresh" size={17} />
                  <Text style={styles.encoreTxt}>{Tauto("Gratter encore")} ({disponibles})</Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <Text style={styles.note}><Tr>{"Chaque nouvelle réservation confirmée vous donne un nouveau grattage."}</Tr></Text>
            )}
          </>
        ) : null}

        {phaseEffective === "vide" ? (
          <>
            <Text style={styles.consigne}><Tr>{"Gagnez un grattage à chaque réservation confirmée :"}</Tr></Text>
            <View style={styles.actions}>
              {(statut?.actions ?? []).map((a) => (
                <View key={a.key} style={styles.action}><Text style={styles.actionTxt}>{Tauto(a.label)}</Text></View>
              ))}
            </View>
          </>
        ) : null}

        {phaseEffective === "erreur" ? (
          <>
            <Text style={styles.erreur}>{erreur}</Text>
            <Pressable onPress={reessayer}><Text style={styles.reessayer}><Tr>{"Réessayer"}</Tr></Text></Pressable>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { alignItems: "center", gap: 16 },
  icone: { width: TAILLE, height: TAILLE, borderRadius: TAILLE * 0.22, overflow: "hidden", shadowColor: ROUGE, shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8, backgroundColor: COULEUR_POINT },
  compteur: { position: "absolute", top: 10, right: 10, zIndex: 2, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.white },
  compteurTxt: { color: ROUGE, fontFamily: fonts.interBold, fontSize: 11 },
  point: { position: "absolute", left: (TAILLE - POINT) / 2, top: (TAILLE - POINT) / 2, width: POINT, height: POINT, borderRadius: POINT / 2, overflow: "hidden" },
  dessous: { ...StyleSheet.absoluteFill, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  gain: { color: ROUGE, fontFamily: fonts.syneExtraBold, fontSize: 22, lineHeight: 24 },
  gainUnite: { color: ROUGE, fontFamily: fonts.interBold, fontSize: 9 },
  verrou: { backgroundColor: COULEUR_POINT, alignItems: "center", justifyContent: "center" },
  textes: { alignItems: "center", gap: 8, minHeight: 40, maxWidth: 320 },
  consigne: { color: ENCRE, fontFamily: fonts.interSemiBold, fontSize: 14, textAlign: "center" },
  bravo: { color: ROUGE, fontFamily: fonts.interBold, fontSize: 14, textAlign: "center" },
  encore: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 18 },
  encoreTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  note: { color: "rgba(0,0,0,0.55)", fontFamily: fonts.inter, fontSize: 12, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 6 },
  action: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.04)", borderWidth: 1, borderColor: "rgba(0,0,0,0.06)" },
  actionTxt: { color: "rgba(0,0,0,0.7)", fontFamily: fonts.inter, fontSize: 11 },
  erreur: { color: ROUGE, fontFamily: fonts.inter, fontSize: 12, textAlign: "center" },
  reessayer: { color: ENCRE, fontFamily: fonts.interBold, fontSize: 12, textDecorationLine: "underline" },
});
