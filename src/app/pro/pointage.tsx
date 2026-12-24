import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useMemo, useRef, useState } from "react";
import { FlatList, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { lireBadge, statutArrivee, usePointage, usePointer, type Employe, type Pointage, type StatutPointage } from "@/hooks/pro-equipe";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS: Record<StatutPointage, { libelle: string; couleur: string }> = {
  present: { libelle: "Présent", couleur: "#10B981" },
  retard: { libelle: "En retard", couleur: "#C9943A" },
  absent: { libelle: "Absent", couleur: "#EF4444" },
  parti: { libelle: "Parti", couleur: colors.white50 },
};
const DEPARTEMENTS = ["Tous", "Front Office", "Ménage", "Restauration", "Maintenance", "Sécurité", "Stock"];

function heure(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Pointage du personnel (web/app/admin/pointage) : présences du jour en
 * temps réel, pointage manuel et scan du badge QR « OTELIX-STAFF:<id> » avec
 * la caméra du téléphone (arrivée, ou départ si l'employé est déjà arrivé).
 */
export default function PointageScreen() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const { chargement, hotelId } = useHotelPro();
  const donnees = usePointage(hotelId);
  const pointer = usePointer(hotelId);
  const [departement, setDepartement] = useState("Tous");
  const [recherche, setRecherche] = useState("");
  const [choisi, setChoisi] = useState<Employe | null>(null);
  const [scanner, setScanner] = useState(false);
  const [badge, setBadge] = useState<Employe | null>(null);

  const pointageDe = (id: string) => donnees.data?.pointages.find((p) => p.personnel_id === id);
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return (donnees.data?.personnel ?? []).filter(
      (e) => (departement === "Tous" || e.departement === departement) && (!q || `${e.prenom} ${e.nom} ${e.role ?? ""}`.toLowerCase().includes(q)),
    );
  }, [donnees.data, departement, recherche]);

  // Mêmes compteurs que le web : un retardataire compte aussi comme présent.
  const pts = donnees.data?.pointages ?? [];
  const presents = pts.filter((p) => p.statut === "present" || p.statut === "retard").length;
  const retards = pts.filter((p) => p.statut === "retard").length;
  const partis = pts.filter((p) => p.statut === "parti").length;
  const absents = (donnees.data?.personnel.length ?? 0) - pts.filter((p) => ["present", "retard", "parti"].includes(p.statut)).length;

  const enregistrer = (e: Employe, statut: StatutPointage, apres?: () => void) =>
    pointer.mutate(
      { personnelId: e.id, statut, existant: pointageDe(e.id) },
      { onSuccess: apres, onError: (err) => alerte("Pointage impossible", err instanceof Error ? err.message : undefined) },
    );

  const surBadge = (contenu: string) => {
    const id = lireBadge(contenu);
    const e = id ? donnees.data?.personnel.find((x) => x.id === id) : undefined;
    if (!e) return false;
    setScanner(false);
    setBadge(e);
    return true;
  };

  return (
    <EcranHotel
      titre="Pointage"
      chargement={chargement || (Boolean(hotelId) && donnees.isLoading)}
      hotelId={hotelId}
      erreur={donnees.isError}
      onReessayer={() => { donnees.refetch(); }}
      droite={
        <Pressable onPress={() => setScanner(true)} hitSlop={10} accessibilityLabel={T("Scanner un badge")} style={styles.rond}>
          <Icon name="qr-code-scanner" size={22} />
        </Pressable>
      }
    >
      <FlatList
        data={liste}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={donnees.isRefetching}
        onRefresh={() => { donnees.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            <View style={styles.compteurs}>
              <Compteur valeur={presents} libelle="Présents" couleur={STATUTS.present.couleur} />
              <Compteur valeur={retards} libelle="Retards" couleur={STATUTS.retard.couleur} />
              <Compteur valeur={Math.max(0, absents)} libelle="Absents" couleur={STATUTS.absent.couleur} />
              <Compteur valeur={partis} libelle="Partis" couleur={STATUTS.parti.couleur} />
            </View>
            <Button label="Scanner un badge" icon="qr-code-scanner" onPress={() => setScanner(true)} />
            <TextInput
              value={recherche}
              onChangeText={setRecherche}
              placeholder={T("Rechercher…")}
              placeholderTextColor={colors.white50}
              style={styles.recherche}
            />
            <Puces valeur={departement} onChange={setDepartement} options={DEPARTEMENTS.map((d) => ({ cle: d, libelle: d }))} />
          </View>
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun employé actif."}</Tr></Text>}
        renderItem={({ item: e }) => {
          const p = pointageDe(e.id);
          const s = p ? STATUTS[p.statut] : null;
          return (
            <Pressable onPress={() => setChoisi(e)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.titre}>{`${e.prenom} ${e.nom}`.trim()}</Text>
                {s ? <Pastille libelle={s.libelle} couleur={s.couleur} /> : <Pastille libelle="Non pointé" couleur={colors.white50} />}
              </View>
              <Text style={stylesPro.detail}>{[e.role, e.departement].filter(Boolean).join(" · ")}</Text>
              <Text style={stylesPro.petit}>
                <Tr>{"Arrivée"}</Tr> {heure(p?.heure_arrivee ?? null)} · <Tr>{"Départ"}</Tr> {heure(p?.heure_depart ?? null)}
                {e.shift_debut ? ` · ${e.shift_debut.slice(0, 5)}–${(e.shift_fin ?? "").slice(0, 5)}` : ""}
              </Text>
            </Pressable>
          );
        }}
      />

      {choisi ? (
        <Sheet visible onClose={() => setChoisi(null)} title={`${choisi.prenom} ${choisi.nom}`.trim()} subtitle={choisi.role ?? undefined} icon="badge">
          {(Object.keys(STATUTS) as StatutPointage[]).map((st) => (
            <Button
              key={st}
              label={STATUTS[st].libelle}
              variant={pointageDe(choisi.id)?.statut === st ? "primary" : "secondary"}
              loading={pointer.isPending && pointer.variables?.statut === st}
              disabled={pointer.isPending}
              onPress={() => enregistrer(choisi, st, () => setChoisi(null))}
            />
          ))}
        </Sheet>
      ) : null}

      {badge && donnees.data ? (
        <ConfirmationBadge
          employe={badge}
          pointage={pointageDe(badge.id)}
          statutPropose={statutArrivee(badge, donnees.data.debutService, donnees.data.tolerance)}
          enCours={pointer.isPending}
          onClose={() => setBadge(null)}
          onValider={(st) => enregistrer(badge, st, () => { setBadge(null); alerte("Pointage enregistré", `${badge.prenom} · ${STATUTS[st].libelle}`); })}
        />
      ) : null}

      {scanner ? <ScannerBadge onClose={() => setScanner(false)} onScan={surBadge} /> : null}
    </EcranHotel>
  );
}

function Compteur({ valeur, libelle, couleur }: { valeur: number; libelle: string; couleur: string }) {
  return (
    <View style={styles.compteur}>
      <Text style={[styles.compteurValeur, { color: couleur }]}>{valeur}</Text>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

/** Après le scan : arrivée (présent / en retard calculé) ou départ (déjà arrivé et pas reparti). */
function ConfirmationBadge({
  employe,
  pointage,
  statutPropose,
  enCours,
  onClose,
  onValider,
}: {
  employe: Employe;
  pointage?: Pointage;
  statutPropose: StatutPointage;
  enCours: boolean;
  onClose: () => void;
  onValider: (s: StatutPointage) => void;
}) {
  const depart = Boolean(pointage?.heure_arrivee && !pointage.heure_depart);
  const [statut, setStatut] = useState<StatutPointage>(statutPropose);
  return (
    <Sheet visible onClose={onClose} title={`${employe.prenom} ${employe.nom}`.trim()} subtitle={depart ? "Départ" : "Arrivée"} icon="badge">
      {depart ? (
        <>
          <Text style={stylesPro.detail}><Tr>{"Arrivé(e) à"}</Tr> {heure(pointage!.heure_arrivee)}.</Text>
          <Button label="Enregistrer le départ" icon="logout" loading={enCours} onPress={() => onValider("parti")} />
        </>
      ) : (
        <>
          <View style={stylesPro.actions}>
            {(["present", "retard"] as StatutPointage[]).map((s) => (
              <Button key={s} label={STATUTS[s].libelle} variant={statut === s ? "primary" : "secondary"} onPress={() => setStatut(s)} style={{ flex: 1 }} />
            ))}
          </View>
          <Button label="Enregistrer l'arrivée" icon="login" loading={enCours} onPress={() => onValider(statut)} />
        </>
      )}
    </Sheet>
  );
}

/** Caméra plein écran : lit les badges OTELIX-STAFF. */
function ScannerBadge({ onClose, onScan }: { onClose: () => void; onScan: (contenu: string) => boolean }) {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const [permission, demander] = useCameraPermissions();
  const [message, setMessage] = useState<string | null>(null);
  // Le lecteur renvoie le même code plusieurs fois par seconde.
  const dernier = useRef<{ code: string; t: number } | null>(null);

  const lire = (r: BarcodeScanningResult) => {
    if (!r.data) return;
    const maintenant = Date.now();
    if (dernier.current && dernier.current.code === r.data && maintenant - dernier.current.t < 2500) return;
    dernier.current = { code: r.data, t: maintenant };
    if (!onScan(r.data)) setMessage(lireBadge(r.data) ? "Badge inconnu dans cet établissement." : "Ce QR code n'est pas un badge OTELIX.");
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.camera}>
        {permission?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={lire} />
        ) : (
          <View style={styles.permission}>
            <Text style={styles.aide}><Tr>{"Autorisez la caméra pour scanner les badges du personnel."}</Tr></Text>
            <Button
              label={permission && !permission.canAskAgain ? "Ouvrir les réglages" : "Autoriser la caméra"}
              onPress={() => (permission && !permission.canAskAgain ? Linking.openSettings() : demander())}
            />
          </View>
        )}
        <View style={[styles.hautCamera, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} style={styles.rond} accessibilityLabel={T("Fermer")}>
            <Icon name="close" size={22} />
          </Pressable>
        </View>
        <View style={[styles.basCamera, { paddingBottom: insets.bottom + 24 }]} pointerEvents="none">
          <View style={styles.cadre} />
          <Text style={styles.aide}><Tr>{message ?? "Placez le badge de l'employé dans le cadre"}</Tr></Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  compteurs: { flexDirection: "row", gap: 8 },
  compteur: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  compteurValeur: { fontFamily: fonts.syneExtraBold, fontSize: 22 },
  recherche: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.white10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
  },
  camera: { flex: 1, backgroundColor: colors.black },
  permission: { flex: 1, justifyContent: "center", padding: 24, gap: 16 },
  hautCamera: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 16 },
  basCamera: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center", gap: 20 },
  cadre: { width: 240, height: 240, borderRadius: 24, borderWidth: 3, borderColor: colors.white, marginBottom: 40 },
  aide: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 15, textAlign: "center", paddingHorizontal: 24 },
});
