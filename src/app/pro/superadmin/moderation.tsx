import { useQueryClient } from "@tanstack/react-query";
import { useVideoPlayer, VideoView } from "expo-video";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { deciderModerationSA, useModerationSA, type SignalementContenuSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROSE = "#FB7185";
const OR = "#EBA525";
type Filtre = "all" | "en_attente" | "traite";
type Action = "rejeter" | "masquer" | "supprimer";
const LIBELLE_ACTION: Record<Action, string> = { rejeter: "Conserver", masquer: "Masquer", supprimer: "Supprimer" };

/**
 * Centre de modération — portage de web/app/superadmin/moderation (PRD-08) :
 * vidéos et commentaires signalés, décision (conserver / masquer / supprimer)
 * avec motif inscrit au journal d'audit.
 */
export default function SuperadminModeration() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useModerationSA();
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [decision, setDecision] = useState<{ rep: SignalementContenuSA; action: Action } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const reports = useMemo(() => q.data?.reports ?? [], [q.data]);
  const stats = q.data?.stats ?? { enAttente: 0, masques: 0, supprimes: 0, total: 0 };
  const filtres = useMemo(
    () => reports.filter((r) => (filtre === "all" ? true : filtre === "en_attente" ? r.statut === "en_attente" : r.statut !== "en_attente")),
    [reports, filtre],
  );

  return (
    <EcranSuperadmin titre="Modération" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View style={{ gap: 6 }}>
          <View style={styles.badgeEntete}>
            <Icon name="shield" size={13} color={ROSE} />
            <Text style={styles.badgeEnteteTexte}><Tr>Centre de Modération 360° · PRD-08</Tr></Text>
          </View>
          <Text style={styles.h1}>
            <Tr>{"Modération des Contenus &"}</Tr> <Text style={{ color: ROSE }}><Tr>{"Signalements"}</Tr></Text>
          </Text>
          <Text style={styles.sous}>
            <Tr>{"Surveillez les vidéos et avis signalés, appliquez des décisions en 1 clic et protégez l'intégrité de la plateforme."}</Tr>
          </Text>
        </View>

        {message ? (
          <Pressable onPress={() => setMessage(null)} style={[styles.toast, message.ok ? styles.toastOk : styles.toastErreur]}>
            <Icon name={message.ok ? "check-circle" : "error"} size={18} color={message.ok ? "#34D399" : ROSE} />
            <Text style={[styles.toastTexte, { color: message.ok ? "#A7F3D0" : "#FECDD3" }]}>{message.texte}</Text>
          </Pressable>
        ) : null}

        {q.data?.erreurChargement ? (
          <View style={styles.alerte}>
            <Icon name="error" size={18} color="#FBBF24" />
            <Text style={[styles.toastTexte, { color: "#FCD34D" }]}>
              <Tr>{"Impossible de charger les signalements pour le moment. Réessayez dans quelques instants."}</Tr>
            </Text>
          </View>
        ) : null}

        <View style={styles.kpis}>
          <Kpi libelle="En attente d'examen" valeur={stats.enAttente} sous="Action requise" couleur={ROSE} />
          <Kpi libelle="Contenus Masqués" valeur={stats.masques} sous="Retirés du feed" couleur={OR} />
          <Kpi libelle="Supprimés Définitivement" valeur={stats.supprimes} sous="Purge de contenu" couleur={colors.white} />
        </View>

        <Puces<Filtre>
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { cle: "all", libelle: "Tous", nombre: reports.length },
            { cle: "en_attente", libelle: "En Attente", nombre: stats.enAttente },
            { cle: "traite", libelle: "Traités", nombre: reports.length - stats.enAttente },
          ]}
        />

        {filtres.length === 0 ? (
          <View style={styles.vide}>
            <Icon name="verified" size={40} color="#34D399" />
            <Text style={styles.videTitre}><Tr>{"Aucun signalement dans cette vue"}</Tr></Text>
            <Text style={styles.sous}><Tr>{"Tous les contenus sont conformes et validés."}</Tr></Text>
          </View>
        ) : (
          filtres.map((rep) => <Carte key={rep.id} rep={rep} onDecider={(action) => setDecision({ rep, action })} />)
        )}
      </ScrollView>

      {decision ? (
        <FeuilleDecision
          rep={decision.rep}
          action={decision.action}
          onClose={() => setDecision(null)}
          onApplique={(texte) => {
            setDecision(null);
            setMessage({ ok: true, texte });
            qc.invalidateQueries({ queryKey: ["superadmin", "moderation"] });
          }}
          onErreur={(texte) => setMessage({ ok: false, texte: T(texte) })}
        />
      ) : null}
    </EcranSuperadmin>
  );
}

function Kpi({ libelle, valeur, sous, couleur }: { libelle: string; valeur: number; sous: string; couleur: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.kpiValeur, { color: couleur }]}>{valeur}</Text>
      <Text style={styles.kpiSous}><Tr>{sous}</Tr></Text>
    </View>
  );
}

function couleurStatut(s: string) {
  if (s === "en_attente") return "#FBBF24";
  if (s === "traite_masque") return "#D8B4FE";
  return "#34D399";
}

function Carte({ rep, onDecider }: { rep: SignalementContenuSA; onDecider: (a: Action) => void }) {
  const { T } = useT();
  const [video, setVideo] = useState(false);
  const c = couleurStatut(rep.statut);
  return (
    <View style={styles.carte}>
      <View style={styles.entre}>
        <View style={[styles.pastille, { backgroundColor: "rgba(244,63,94,0.12)", borderColor: "rgba(244,63,94,0.25)" }]}>
          <Text style={[styles.pastilleTexte, { color: ROSE }]}>{rep.content_type === "video" ? `🎬 ${T("Vidéo 20s")}` : `💬 ${T("Commentaire")}`}</Text>
        </View>
        <View style={[styles.pastille, { backgroundColor: `${c}1A`, borderColor: `${c}33` }]}>
          <Text style={[styles.pastilleTexte, { color: c }]}>{rep.statut}</Text>
        </View>
      </View>
      <Text style={styles.motif}>
        {T("Motif")} : <Text style={{ color: ROSE, textTransform: "capitalize" }}>{rep.motif.replace(/_/g, " ")}</Text>
      </Text>
      <Text style={styles.detail}>
        {T("Établissement")} : <Text style={{ color: colors.white, fontFamily: fonts.interSemiBold }}>{rep.hotel?.nom || T("Non spécifié")}</Text> ({rep.hotel?.ville || "—"})
      </Text>
      <View style={styles.citation}>
        <Text style={styles.citationTitre}><Tr>{"Détails du signalement :"}</Tr></Text>
        <Text style={styles.citationTexte}>« {rep.details || rep.comment_text || T("Contenu signalé par un voyageur.")} »</Text>
      </View>
      {rep.video_url ? (
        video ? (
          <Lecteur uri={rep.video_url} />
        ) : (
          <Pressable onPress={() => setVideo(true)} style={styles.lancer}>
            <Icon name="play-circle-outline" size={22} color={colors.white} />
            <Text style={styles.lancerTexte}><Tr>{"Voir la vidéo"}</Tr></Text>
          </Pressable>
        )
      ) : null}
      {rep.decision_notes ? <Text style={styles.detail}>{T("Décision")} : {rep.decision_notes}</Text> : null}
      {rep.statut === "en_attente" ? (
        <View style={styles.actions}>
          <Pressable onPress={() => onDecider("rejeter")} style={[styles.action, { backgroundColor: colors.white10 }]}>
            <Text style={styles.actionTexte}><Tr>{"Conserver"}</Tr></Text>
          </Pressable>
          <Pressable onPress={() => onDecider("masquer")} style={[styles.action, { backgroundColor: "rgba(235,165,37,0.2)", borderWidth: 1, borderColor: "rgba(235,165,37,0.3)" }]}>
            <Text style={[styles.actionTexte, { color: OR }]}><Tr>{"Masquer"}</Tr></Text>
          </Pressable>
          <Pressable onPress={() => onDecider("supprimer")} style={[styles.action, { backgroundColor: "#E11D48" }]}>
            <Text style={styles.actionTexte}><Tr>{"Supprimer"}</Tr></Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** Lecteur monté seulement à la demande (un seul lecteur actif par carte ouverte). */
function Lecteur({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={styles.video} contentFit="contain" nativeControls />;
}

function FeuilleDecision({
  rep,
  action,
  onClose,
  onApplique,
  onErreur,
}: {
  rep: SignalementContenuSA;
  action: Action;
  onClose: () => void;
  onApplique: (texte: string) => void;
  onErreur: (texte: string) => void;
}) {
  const { T } = useT();
  const [notes, setNotes] = useState("");
  const [occupe, setOccupe] = useState(false);

  const appliquer = async () => {
    setOccupe(true);
    try {
      await deciderModerationSA(rep.id, action, notes.trim());
      onApplique(`${T("Action")} « ${T(LIBELLE_ACTION[action])} » ${T("appliquée avec succès.")}`);
    } catch (e) {
      onErreur(e instanceof ApiError && e.status > 0 ? e.message : "Échec de l'application de la décision.");
      setOccupe(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={`${T("Confirmer la décision")} : ${T(LIBELLE_ACTION[action])}`} icon="gavel">
      <Text style={styles.kpiLibelle}><Tr>{"Motif de la décision (Journal d'audit) :"}</Tr></Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder={T("Ex: Contenu vérifié non conforme aux directives...")}
        placeholderTextColor={colors.white50}
        multiline
        style={styles.notes}
      />
      {action === "supprimer" && rep.content_type === "comment" ? (
        <Text style={styles.detail}><Tr>{"Le commentaire sera supprimé définitivement."}</Tr></Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label={occupe ? "Enregistrement..." : "Appliquer"} loading={occupe} onPress={appliquer} style={{ flex: 1, backgroundColor: "#E11D48" }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  badgeEntete: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(244,63,94,0.3)", backgroundColor: "rgba(244,63,94,0.1)" },
  badgeEnteteTexte: { color: ROSE, fontFamily: fonts.syneBold, fontSize: 10, letterSpacing: 0.5, textTransform: "uppercase" },
  h1: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 24 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19, textAlign: "left" },
  toast: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1 },
  toastOk: { backgroundColor: "rgba(16,185,129,0.1)", borderColor: "rgba(16,185,129,0.3)" },
  toastErreur: { backgroundColor: "rgba(244,63,94,0.1)", borderColor: "rgba(244,63,94,0.3)" },
  toastTexte: { flex: 1, fontFamily: fonts.interMedium, fontSize: 13 },
  alerte: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, backgroundColor: "rgba(245,158,11,0.1)", borderColor: "rgba(245,158,11,0.3)" },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "30%", minWidth: 140, padding: 14, gap: 2, borderRadius: 16, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white08 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 11, textTransform: "uppercase" },
  kpiValeur: { fontFamily: fonts.syneExtraBold, fontSize: 28 },
  kpiSous: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  vide: { alignItems: "center", gap: 6, padding: 32, borderRadius: 18, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white08 },
  videTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  carte: { gap: 10, padding: 16, borderRadius: 18, backgroundColor: "#12141F", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pastille: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  motif: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  citation: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: "#0B0C10", borderWidth: 1, borderColor: colors.white08 },
  citationTitre: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 10, textTransform: "uppercase" },
  citationTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, fontStyle: "italic", lineHeight: 19 },
  lancer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 44, borderRadius: 12, backgroundColor: "#000", borderWidth: 1, borderColor: colors.white08 },
  lancerTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  video: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: "#000" },
  actions: { flexDirection: "row", gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white08 },
  action: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 12 },
  actionTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 12 },
  notes: { minHeight: 90, textAlignVertical: "top", padding: 12, borderRadius: 12, backgroundColor: "#0B0C10", borderWidth: 1, borderColor: colors.white10, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
});
