import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { apresFermeture } from "@/lib/apresFermeture";
import { actualiserRolesComptes, libelleRole, listerComptes, memoriserCompteActif, retirerCompte, type CompteAffiche } from "@/lib/comptesMemorises";
import { accueilPro } from "@/lib/espaces";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

// Version de l'appli et numéro de build (équivalent de NEXT_PUBLIC_APP_VERSION / _BUILD du site).
const VERSION = Constants.expoConfig?.version ?? "";
const BUILD = String(
  (Platform.OS === "ios" ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode) ?? "",
);

/**
 * Section « CONNEXION » des paramètres — port de
 * web/components/auth/SectionConnexion.tsx : Changer de compte ·
 * Se déconnecter · version de l'application.
 */
export function SectionConnexion() {
  const { Tauto } = useT();
  const { signOut, changerDeCompte } = useAuth();
  const [ouvert, setOuvert] = useState(false);
  const [comptes, setComptes] = useState<CompteAffiche[]>([]);
  const [actifId, setActifId] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = async () => {
    setErreur(null);
    setOuvert(true);
    const id = await memoriserCompteActif();
    setActifId(id);
    setComptes(await listerComptes());
    // Rôles relus en arrière-plan (Créateur, Miss Wê, Hôtel…), puis liste mise à jour.
    actualiserRolesComptes(id).then(async () => setComptes(await listerComptes())).catch(() => {});
  };

  const choisir = async (c: CompteAffiche) => {
    if (c.userId === actifId || enCours) return;
    setEnCours(c.userId);
    setErreur(null);
    const ok = await changerDeCompte(c.userId);
    setEnCours(null);
    if (!ok) {
      setComptes(await listerComptes());
      setErreur(Tauto("La session de {email} a expiré. Ajoutez ce compte à nouveau pour vous y reconnecter.").replace("{email}", c.email));
      return;
    }
    setOuvert(false);
    // Page d'arrivée selon le compte (même règle qu'après la connexion).
    apresFermeture(() => router.replace((accueilPro(c.role) ?? "/profil") as never));
  };

  const retirer = async (c: CompteAffiche) => {
    await retirerCompte(c.userId);
    setComptes(await listerComptes());
  };

  // « Ajouter un compte » : le compte actuel est mémorisé, puis la connexion
  // s'ouvre. La session en cours n'est pas fermée : si la connexion est
  // annulée, on reste sur ce compte ; sinon le nouveau compte devient actif.
  const ajouter = async () => {
    setEnCours("ajout");
    await memoriserCompteActif();
    setEnCours(null);
    setOuvert(false);
    apresFermeture(() => router.push("/connexion"));
  };

  const deconnexion = () =>
    alerte(Tauto("Se déconnecter ?"), undefined, [
      { text: Tauto("Annuler"), style: "cancel" },
      { text: Tauto("Se déconnecter"), style: "destructive", onPress: () => signOut().then(() => router.replace("/")) },
    ]);

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.titre}><Tr>{"Connexion"}</Tr></Text>
      <View style={styles.groupe}>
        <Pressable onPress={ouvrir} style={({ pressed }) => [styles.ligne, pressed && styles.appui]} accessibilityRole="button">
          <View style={styles.ligneIcon}><Icon name="sync-alt" size={19} color={colors.white85} /></View>
          <Text style={[styles.ligneTxt, { flex: 1 }]}><Tr>{"Changer de compte"}</Tr></Text>
          <Icon name="chevron-right" size={18} color={colors.white50} />
        </Pressable>
        <Pressable onPress={deconnexion} style={({ pressed }) => [styles.ligne, styles.derniere, pressed && styles.appui]} accessibilityRole="button">
          <View style={styles.ligneIcon}><Icon name="logout" size={19} color={colors.white85} /></View>
          <Text style={styles.ligneTxt}><Tr>{"Se déconnecter"}</Tr></Text>
        </Pressable>
      </View>

      {VERSION ? <Text style={styles.version}>v{VERSION}{BUILD ? ` (${BUILD})` : ""}</Text> : null}

      {/* Liste des comptes mémorisés sur cet appareil */}
      <Sheet visible={ouvert} onClose={() => !enCours && setOuvert(false)} title={Tauto("Changer de compte")} icon="sync-alt">
        {comptes.map((c) => {
          const actif = c.userId === actifId;
          return (
            <View key={c.userId} style={styles.compteLigne}>
              <Pressable
                onPress={() => choisir(c)}
                disabled={actif || Boolean(enCours)}
                style={[styles.compte, actif && styles.compteActif]}
              >
                <View style={styles.initiale}>
                  <Text style={styles.initialeTxt}>{(c.nom || c.email || "?").charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.compteNom} numberOfLines={1}>{c.nom || c.email}</Text>
                  <Text style={styles.compteDetail} numberOfLines={1}>{Tauto(libelleRole(c.role, c.statutVoyageur))} · {c.email}</Text>
                </View>
                {enCours === c.userId ? (
                  <ActivityIndicator size="small" color={colors.white70} />
                ) : actif ? (
                  <Icon name="check-circle" size={20} color="#22c55e" />
                ) : null}
              </Pressable>
              {!actif ? (
                <Pressable onPress={() => retirer(c)} disabled={Boolean(enCours)} hitSlop={8} style={styles.retirer} accessibilityLabel={Tauto("Retirer ce compte de cet appareil")}>
                  <Icon name="close" size={16} color={colors.white50} />
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}

        <Pressable onPress={ajouter} disabled={Boolean(enCours)} style={styles.ajouter}>
          {enCours === "ajout" ? <ActivityIndicator size="small" color="#FF4D55" /> : <Icon name="person-add" size={20} color="#FF4D55" />}
          <Text style={styles.ajouterTxt}><Tr>{"Ajouter un compte"}</Tr></Text>
        </Pressable>
        <Text style={styles.note}>
          <Tr>{"Hôtel, partenaire, voyageur… chaque compte garde sa propre adresse e-mail. Les comptes ajoutés restent mémorisés sur cet appareil uniquement."}</Tr>
        </Text>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  titre: { color: colors.white50, fontFamily: fonts.interBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8, paddingHorizontal: 4 },
  groupe: { borderRadius: 18, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white08 },
  derniere: { borderBottomWidth: 0 },
  appui: { backgroundColor: colors.white08 },
  ligneIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.white10 },
  ligneTxt: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  version: { textAlign: "center", color: "rgba(255,255,255,0.35)", fontFamily: fonts.inter, fontSize: 12, paddingTop: 4 },
  compteLigne: { flexDirection: "row", alignItems: "center", gap: 8 },
  compte: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
  compteActif: { backgroundColor: "rgba(255,255,255,0.06)" },
  initiale: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#E5000A", alignItems: "center", justifyContent: "center" },
  initialeTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 16 },
  compteNom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  compteDetail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  retirer: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12, paddingHorizontal: 4 },
  ajouter: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.2)" },
  ajouterTxt: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  note: { color: "rgba(255,255,255,0.4)", fontFamily: fonts.inter, fontSize: 11, paddingHorizontal: 4 },
});
