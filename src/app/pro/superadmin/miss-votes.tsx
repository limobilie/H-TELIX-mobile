import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, Puces } from "@/components/pro/Commun";
import { CarteSA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import {
  exporterVotesMiss,
  OPERATEURS_VOTE,
  sessionMissPerdue,
  STATUTS_VOTE,
  useChangerStatutVote,
  useJetonMissWe,
  useStatsMiss,
  useVotesMiss,
  type StatutVote,
  type VoteMiss,
} from "@/hooks/superadmin-miss-votes";
import { alerte } from "@/lib/alerte";
import { dateHeure, fcfa, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const LOGO = require("../../../../assets/images/misswe-logo.jpg");
const OR = "#d4af37";
type Onglet = "votes" | "stats";
type Filtre = StatutVote | "";

/**
 * Votes Miss Wê (superadmin) : vérifier les paiements Mobile Money déclarés
 * par les votantes, confirmer ou refuser, suivre le classement. Les données
 * sont celles du site misswe.ci (via le relais OTELIX), connexion avec le
 * compte admin Miss Wê.
 */
export default function SuperadminMissVotes() {
  const { Tauto } = useT();
  const session = useJetonMissWe();
  const [onglet, setOnglet] = useState<Onglet>("votes");

  if (!session.pret) return <EcranSuperadmin titre="Votes Miss Wê" chargement erreur={null} onReessayer={() => {}}>{null}</EcranSuperadmin>;
  if (!session.jeton) return <ConnexionMissWe onConnecter={session.connecter} />;

  return (
    <EcranSuperadmin titre="Votes Miss Wê" chargement={false} erreur={null} onReessayer={() => {}}>
      <View style={styles.entete}>
        <Puces
          options={[
            { cle: "votes" as const, libelle: "Votes" },
            { cle: "stats" as const, libelle: "Statistiques" },
          ]}
          valeur={onglet}
          onChange={setOnglet}
        />
        <Text style={styles.compte} numberOfLines={1}>
          {Tauto("Connecté en tant que")} {session.email} ·{" "}
          <Text style={{ color: OR }} onPress={() => { session.deconnecter(); }}>{Tauto("Se déconnecter")}</Text>
        </Text>
      </View>
      {onglet === "votes" ? (
        <ListeVotes jeton={session.jeton} onSessionPerdue={session.deconnecter} />
      ) : (
        <Statistiques jeton={session.jeton} onSessionPerdue={session.deconnecter} />
      )}
    </EcranSuperadmin>
  );
}

/* ───────────────────────── Connexion ───────────────────────── */

function ConnexionMissWe({ onConnecter }: { onConnecter: (email: string, password: string) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  const valider = async () => {
    if (!email.trim() || !password) return;
    setEnvoi(true);
    setErreur("");
    try {
      await onConnecter(email, password);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Connexion impossible.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <EcranSuperadmin titre="Votes Miss Wê" chargement={false} erreur={null} onReessayer={() => {}}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 32 }}>
        <View style={styles.carteConnexion}>
          <Image source={LOGO} style={styles.logo} contentFit="cover" />
          <Text style={styles.titreOr}><Tr>{"Espace admin Miss Wê"}</Tr></Text>
          <Text style={styles.texteClair}>
            <Tr>{"Les votes sont gérés par le site misswe.ci. Connectez-vous avec le compte admin Miss Wê (session valable 12 h)."}</Tr>
          </Text>
        </View>
        <Field label="E-mail admin Miss Wê" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Mot de passe" value={password} onChangeText={setPassword} secure onSubmitEditing={valider} />
        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <Button label="Se connecter" icon="login" loading={envoi} disabled={!email.trim() || !password} onPress={valider} />
      </ScrollView>
    </EcranSuperadmin>
  );
}

/* ───────────────────────── Liste des votes ───────────────────────── */

function ListeVotes({ jeton, onSessionPerdue }: { jeton: string; onSessionPerdue: () => void }) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const [filtre, setFiltre] = useState<Filtre>("pending");
  const [page, setPage] = useState(1);
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState("");
  const [export_, setExport] = useState(false);
  const q = useVotesMiss(jeton, { statut: filtre, page, q: recherche });
  const changer = useChangerStatutVote(jeton);

  useEffect(() => {
    if (sessionMissPerdue(q.error)) onSessionPerdue();
  }, [q.error, onSessionPerdue]);

  const exporter = async () => {
    setExport(true);
    try {
      await exporterVotesMiss(jeton);
    } catch (e) {
      if (sessionMissPerdue(e)) onSessionPerdue();
      else alerte("Export impossible", e instanceof Error ? e.message : undefined);
    } finally {
      setExport(false);
    }
  };

  const demander = (v: VoteMiss, statut: StatutVote) => {
    const verbe = statut === "success" ? "Confirmer" : statut === "failed" ? "Refuser" : "Remettre en attente";
    const preuve = v.referenceOperateur
      ? `${OPERATEURS_VOTE[v.operateur ?? ""] ?? v.operateur ?? ""} · ${Tauto("réf.")} ${v.referenceOperateur}`
      : `N° ${v.transactionId}`;
    alerte(
      `${Tauto(verbe)} ${Tauto("ce vote ?")}`,
      `${fcfa(v.montant)} · ${v.nombreVotes} ${Tauto("voix pour")} ${v.candidate.prenom} ${v.candidate.nom}\n${preuve}\n\n${Tauto(
        statut === "success"
          ? "Vérifiez d'abord le relevé Mobile Money : un vote confirmé crée les commissions des partenaires."
          : "Si le vote était confirmé, les commissions des partenaires sont annulées (ligne négative).",
      )}`,
      [
        { text: "Annuler", style: "cancel" },
        {
          text: verbe,
          style: statut === "success" ? "default" : "destructive",
          onPress: () =>
            changer.mutate(
              { id: v.id, statut },
              {
                onError: (e) => {
                  if (sessionMissPerdue(e)) onSessionPerdue();
                  else alerte("Mise à jour impossible", e instanceof Error ? e.message : undefined);
                },
              },
            ),
        },
      ],
    );
  };

  const d = q.data;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
    >
      <Puces
        options={[
          { cle: "pending" as Filtre, libelle: "En attente" },
          { cle: "success" as Filtre, libelle: "Confirmés" },
          { cle: "failed" as Filtre, libelle: "Refusés" },
          { cle: "" as Filtre, libelle: "Tous" },
        ]}
        valeur={filtre}
        onChange={(v) => { setFiltre(v); setPage(1); }}
      />
      <Field
        label="Rechercher"
        placeholder="Référence SMS ou téléphone"
        value={saisie}
        onChangeText={setSaisie}
        autoCapitalize="characters"
        returnKeyType="search"
        onSubmitEditing={() => { setRecherche(saisie); setPage(1); }}
      />
      <Button label="Exporter en CSV (Excel)" icon="download" variant="secondary" loading={export_} onPress={exporter} />

      {q.isLoading ? (
        <Text style={styles.vide}><Tr>{"Chargement…"}</Tr></Text>
      ) : q.isError && !sessionMissPerdue(q.error) ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.erreur}>{q.error instanceof Error ? q.error.message : Tauto("Chargement impossible.")}</Text>
          <Button label="Réessayer" variant="secondary" onPress={() => { q.refetch(); }} />
        </View>
      ) : d && d.votes.length ? (
        <>
          <Text style={styles.petit}>{nombre(d.total)} {Tauto(d.total > 1 ? "votes" : "vote")}</Text>
          {d.votes.map((v) => (
            <CarteVote key={v.id} v={v} enCours={changer.isPending && changer.variables?.id === v.id} onStatut={(s) => demander(v, s)} />
          ))}
          {d.pages > 1 ? (
            <View style={styles.pagination}>
              <Button label="Précédent" variant="ghost" disabled={page <= 1} onPress={() => setPage((p) => p - 1)} />
              <Text style={styles.petit}>{page} / {d.pages}</Text>
              <Button label="Suivant" variant="ghost" disabled={page >= d.pages} onPress={() => setPage((p) => p + 1)} />
            </View>
          ) : null}
        </>
      ) : (
        <Text style={styles.vide}><Tr>{"Aucun vote pour ce filtre."}</Tr></Text>
      )}
    </ScrollView>
  );
}

function CarteVote({ v, enCours, onStatut }: { v: VoteMiss; enCours: boolean; onStatut: (s: StatutVote) => void }) {
  const { Tauto } = useT();
  const st = STATUTS_VOTE[v.statut] ?? { libelle: v.statut, couleur: colors.white50 };
  return (
    <View style={styles.carte}>
      <View style={styles.ligne}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.nom} numberOfLines={1}>{v.candidate.prenom} {v.candidate.nom}</Text>
          <Text style={styles.petit}>{dateHeure(v.createdAt)}</Text>
        </View>
        <Pastille libelle={st.libelle} couleur={st.couleur} />
      </View>
      <View style={styles.ligne}>
        <Text style={styles.montant}>{fcfa(v.montant)}</Text>
        <Text style={[styles.montant, { color: OR }]}>{v.nombreVotes} {Tauto(v.nombreVotes > 1 ? "voix" : "voix")}</Text>
      </View>
      <Info icone="phone" texte={v.telephone} />
      {v.referenceOperateur ? (
        <Info icone="receipt-long" texte={`${OPERATEURS_VOTE[v.operateur ?? ""] ?? v.operateur ?? ""} · ${v.referenceOperateur}`} />
      ) : (
        <Info icone="tag" texte={v.transactionId} />
      )}
      <View style={styles.actions}>
        {v.statut !== "success" ? (
          <Button label="Confirmer" icon="check" loading={enCours} onPress={() => onStatut("success")} style={{ flex: 1 }} />
        ) : null}
        {v.statut !== "failed" ? (
          <Button label="Refuser" icon="close" variant="secondary" disabled={enCours} onPress={() => onStatut("failed")} style={{ flex: 1 }} />
        ) : null}
        {v.statut !== "pending" ? (
          <Button label="En attente" icon="undo" variant="ghost" disabled={enCours} onPress={() => onStatut("pending")} style={{ flex: 1 }} />
        ) : null}
      </View>
    </View>
  );
}

function Info({ icone, texte }: { icone: IconName; texte: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icone} size={15} color={colors.white50} />
      <Text style={styles.infoTexte} selectable numberOfLines={1}>{texte}</Text>
    </View>
  );
}

/* ───────────────────────── Statistiques ───────────────────────── */

function Statistiques({ jeton, onSessionPerdue }: { jeton: string; onSessionPerdue: () => void }) {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const q = useStatsMiss(jeton);

  useEffect(() => {
    if (sessionMissPerdue(q.error)) onSessionPerdue();
  }, [q.error, onSessionPerdue]);

  if (q.isLoading) return <Text style={styles.vide}><Tr>{"Chargement…"}</Tr></Text>;
  if (q.isError || !q.data) {
    return (
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={styles.erreur}>{q.error instanceof Error ? q.error.message : Tauto("Chargement impossible.")}</Text>
        <Button label="Réessayer" variant="secondary" onPress={() => { q.refetch(); }} />
      </View>
    );
  }
  const { stats, classement } = q.data;
  const max7 = Math.max(1, ...stats.last7Days.map((j) => j.count));
  const maxVoix = Math.max(1, ...classement.map((c) => c._count.votes));

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
    >
      <View style={styles.kpis}>
        <Kpi icone="how-to-vote" libelle="Voix confirmées" valeur={nombre(stats.confirmed)} couleur={OR} />
        <Kpi icone="today" libelle="Voix aujourd'hui" valeur={nombre(stats.todayVotes)} couleur="#10B981" />
        <Kpi icone="hourglass-empty" libelle="Votes en attente" valeur={nombre(stats.pending)} couleur="#F59E0B" />
        <Kpi icone="payments" libelle="Revenus confirmés" valeur={fcfa(stats.revenus)} couleur="#10B981" />
        <Kpi icone="receipt-long" libelle="Paiements déclarés" valeur={nombre(stats.total)} couleur={colors.white} />
        <Kpi icone="block" libelle="Votes refusés" valeur={nombre(stats.failed)} couleur="#EF4444" />
      </View>

      <CarteSA titre="Voix confirmées · 7 derniers jours">
        {stats.last7Days.map((j) => (
          <View key={j.date} style={{ gap: 4 }}>
            <View style={styles.ligne}>
              <Text style={styles.petit}>{j.date.slice(8, 10)}/{j.date.slice(5, 7)}</Text>
              <Text style={styles.petit}>{nombre(j.count)}</Text>
            </View>
            <View style={styles.barreFond}><View style={[styles.barre, { width: `${Math.round((j.count / max7) * 100)}%` }]} /></View>
          </View>
        ))}
      </CarteSA>

      <CarteSA titre="Classement des candidates">
        {classement.length ? (
          classement.map((c, i) => (
            <View key={c.id} style={{ gap: 4 }}>
              <View style={styles.ligne}>
                <Text style={styles.nom} numberOfLines={1}>{i + 1}. {c.prenom} {c.nom}</Text>
                <Text style={[styles.nom, { color: OR }]}>{nombre(c._count.votes)} {Tauto("voix")}</Text>
              </View>
              <View style={styles.barreFond}><View style={[styles.barre, { width: `${Math.round((c._count.votes / maxVoix) * 100)}%` }]} /></View>
              <Text style={styles.petit}>{fcfa(c.revenus)}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.petit}><Tr>{"Aucune candidate active."}</Tr></Text>
        )}
      </CarteSA>

      <CarteSA titre="Répartition des montants confirmés">
        {stats.montants.map((m) => (
          <View key={m.montant} style={styles.ligne}>
            <Text style={styles.infoTexte}>{fcfa(m.montant)}</Text>
            <Text style={styles.nom}>{nombre(m.count)}</Text>
          </View>
        ))}
      </CarteSA>
      <Text style={styles.petit}><Tr>{"Seuls les votes confirmés comptent dans les classements et les statistiques."}</Tr></Text>
    </ScrollView>
  );
}

function Kpi({ icone, libelle, valeur, couleur }: { icone: IconName; libelle: string; valeur: string; couleur: string }) {
  return (
    <View style={styles.kpi}>
      <Icon name={icone} size={18} color={couleur} />
      <Text style={[styles.kpiValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  entete: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  compte: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  carteConnexion: { alignItems: "center", gap: 10, padding: 20, borderRadius: 20, backgroundColor: "#004225", borderWidth: 1, borderColor: "rgba(191,149,63,0.7)" },
  logo: { width: 72, height: 72, borderRadius: 36 },
  titreOr: { color: "#fcf6ba", fontFamily: fonts.syneBold, fontSize: 18 },
  texteClair: { color: "rgba(230,197,122,0.85)", fontFamily: fonts.inter, fontSize: 13, textAlign: "center" },
  erreur: { color: "#EF4444", fontFamily: fonts.interMedium, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginTop: 24 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  carte: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.white10 },
  ligne: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nom: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, flexShrink: 1 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  info: { flexDirection: "row", alignItems: "center", gap: 6 },
  infoTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, flexShrink: 1 },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { width: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { fontFamily: fonts.syneExtraBold, fontSize: 22 },
  barreFond: { height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  barre: { height: 6, borderRadius: 3, backgroundColor: OR },
});
