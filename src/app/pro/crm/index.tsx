import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { NouvelleCampagne } from "@/components/pro/EnvoisCrm";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { NIVEAUX, progressionNiveau, useCrm, type Campagne, type ClientCrm, type Niveau } from "@/hooks/pro-crm";
import { dateCourte, dateHeure, fcfa, moisAnnee } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Onglet = "clients" | "stats" | "historique" | "campagnes";
type Donnees = NonNullable<ReturnType<typeof useCrm>["data"]>;

const revenu = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M FCFA` : fcfa(v));

/**
 * CRM (web/app/admin/crm) : fiches clients et fidélité, statistiques,
 * historique des nouveaux clients et campagnes email.
 */
export default function CrmScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const crm = useCrm(hotelId);
  const [onglet, setOnglet] = useState<Onglet>("clients");
  const [campagne, setCampagne] = useState(false);

  const onglets = (
    <Puces
      valeur={onglet}
      onChange={setOnglet}
      options={[
        { cle: "clients" as const, libelle: "Clients", nombre: crm.data?.clients.length },
        { cle: "stats" as const, libelle: "Statistiques" },
        { cle: "historique" as const, libelle: "Historique" },
        { cle: "campagnes" as const, libelle: "Campagnes", nombre: crm.data?.campagnes.length },
      ]}
    />
  );
  const commun = { bas: insets.bottom, entete: onglets, rafraichit: crm.isRefetching, refetch: () => { crm.refetch(); } };

  return (
    <EcranHotel
      titre="CRM"
      chargement={chargement || (Boolean(hotelId) && crm.isLoading)}
      hotelId={hotelId}
      erreur={crm.isError}
      onReessayer={() => { crm.refetch(); }}
      droite={
        <Pressable onPress={() => setCampagne(true)} hitSlop={10} accessibilityLabel={Tauto("Nouvelle campagne")} style={styles.rond}>
          <Icon name="campaign" size={20} />
        </Pressable>
      }
    >
      {crm.data ? (
        onglet === "clients" ? <Clients donnees={crm.data} {...commun} />
        : onglet === "stats" ? <Statistiques donnees={crm.data} {...commun} />
        : onglet === "historique" ? <Historique donnees={crm.data} {...commun} />
        : <Campagnes donnees={crm.data} {...commun} />
      ) : null}
      {campagne && crm.data ? (
        <NouvelleCampagne clients={crm.data.clients} contact={crm.data.contact} hotelId={hotelId} onClose={() => setCampagne(false)} />
      ) : null}
    </EcranHotel>
  );
}

type PropsOnglet = { donnees: Donnees; bas: number; entete: ReactNode; rafraichit: boolean; refetch: () => void };

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function PastilleNiveau({ niveau }: { niveau: Niveau }) {
  const n = NIVEAUX[niveau] ?? NIVEAUX.standard;
  return <Pastille libelle={n.libelle} couleur={n.couleur} />;
}

/* ───────────────────────── Clients ───────────────────────── */

function Clients({ donnees, bas, entete, rafraichit, refetch }: PropsOnglet) {
  const { Tauto } = useT();
  const [recherche, setRecherche] = useState("");
  const [niveau, setNiveau] = useState<"all" | Niveau>("all");
  const { clients } = donnees;
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return clients.filter(
      (c) =>
        (!q || `${c.prenom} ${c.nom}`.toLowerCase().includes(q) || (c.ville ?? "").toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q)) &&
        (niveau === "all" || c.tier === niveau),
    );
  }, [clients, recherche, niveau]);
  const nb = (n: Niveau) => clients.filter((c) => c.tier === n).length;

  return (
    <FlatList
      data={liste}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      keyboardShouldPersistTaps="handled"
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {entete}
          <Field label="Rechercher un client…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
          <Puces
            valeur={niveau}
            onChange={setNiveau}
            options={[
              { cle: "all" as const, libelle: "Tous", nombre: clients.length },
              ...(Object.keys(NIVEAUX) as Niveau[]).map((n) => ({ cle: n, libelle: NIVEAUX[n].libelle, nombre: nb(n) })),
            ]}
          />
        </View>
      }
      ListEmptyComponent={
        <Text style={stylesPro.vide}>
          <Tr>{clients.length ? "Aucun client trouvé." : "Les clients apparaîtront ici après leurs premières réservations."}</Tr>
        </Text>
      }
      renderItem={({ item: c }) => <CarteClient client={c} Tauto={Tauto} />}
    />
  );
}

function CarteClient({ client: c, Tauto }: { client: ClientCrm; Tauto: (t: string) => string }) {
  const prog = progressionNiveau(c);
  return (
    <Pressable onPress={() => router.push(`/pro/crm/${c.id}` as never)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
      <View style={stylesPro.ligne}>
        <View style={{ flex: 1 }}>
          <Text style={stylesPro.titre}>{`${c.prenom} ${c.nom}`.trim()}</Text>
          <Text style={stylesPro.petit}>{[c.ville, c.pays].filter(Boolean).join(", ") || c.email}</Text>
        </View>
        <PastilleNiveau niveau={c.tier} />
      </View>
      <View style={stylesPro.ligne}>
        <Text style={stylesPro.detail}>{c.nb_sejours} {Tauto(c.nb_sejours > 1 ? "séjours" : "séjour")}</Text>
        <Text style={stylesPro.titre}>{fcfa(c.depenses_totales)}</Text>
      </View>
      {prog ? (
        <>
          <View style={styles.jauge}><View style={[styles.jaugePleine, { width: `${prog.pct}%`, backgroundColor: NIVEAUX[prog.suivant].couleur }]} /></View>
          <Text style={stylesPro.petit}>{Tauto("Vers")} {NIVEAUX[prog.suivant].libelle} · {prog.pct}%</Text>
        </>
      ) : null}
    </Pressable>
  );
}

/* ───────────────────────── Statistiques ───────────────────────── */

function Statistiques({ donnees, bas, entete, rafraichit, refetch }: PropsOnglet) {
  const { clients } = donnees;
  const total = clients.reduce((s, c) => s + c.depenses_totales, 0);
  const top = clients.slice(0, 10);
  return (
    <FlatList
      data={top}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {entete}
          <View style={styles.kpis}>
            <Kpi libelle="Clients" valeur={String(clients.length)} />
            <Kpi libelle="Revenus générés" valeur={revenu(total)} couleur={NIVEAUX.gold.couleur} />
          </View>
          <View style={stylesPro.carte}>
            <Text style={stylesPro.titre}><Tr>{"Répartition par niveau"}</Tr></Text>
            {(Object.keys(NIVEAUX) as Niveau[]).map((n) => {
              const nb = clients.filter((c) => c.tier === n).length;
              const pct = clients.length ? Math.round((nb / clients.length) * 100) : 0;
              return (
                <View key={n} style={{ gap: 4 }}>
                  <View style={stylesPro.ligne}>
                    <Text style={stylesPro.detail}>{NIVEAUX[n].libelle}</Text>
                    <Text style={stylesPro.petit}>{nb} · {pct}%</Text>
                  </View>
                  <View style={styles.jauge}><View style={[styles.jaugePleine, { width: `${pct}%`, backgroundColor: NIVEAUX[n].couleur }]} /></View>
                </View>
              );
            })}
          </View>
          <Text style={stylesPro.section}><Tr>{"Top clients par dépenses"}</Tr></Text>
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune donnée"}</Tr></Text>}
      renderItem={({ item: c, index }) => (
        <Pressable onPress={() => router.push(`/pro/crm/${c.id}` as never)} style={[stylesPro.carte, stylesPro.ligne]}>
          <Text style={styles.rang}>{index + 1}</Text>
          <View style={{ flex: 1 }}>
            <Text style={stylesPro.titre}>{`${c.prenom} ${c.nom}`.trim()}</Text>
            <Text style={stylesPro.petit}>{NIVEAUX[c.tier]?.libelle}</Text>
          </View>
          <Text style={stylesPro.titre}>{fcfa(c.depenses_totales)}</Text>
        </Pressable>
      )}
    />
  );
}

/* ───────────────────────── Historique ───────────────────────── */

type Granularite = "jour" | "mois" | "annee";

function Historique({ donnees, bas, entete, rafraichit, refetch }: PropsOnglet) {
  const [gran, setGran] = useState<Granularite>("mois");
  const lignes = useMemo(() => {
    const cle = (iso: string) => (gran === "mois" ? iso.slice(0, 7) : gran === "annee" ? iso.slice(0, 4) : iso.slice(0, 10));
    const acc: Record<string, { cle: string; nb: number; ca: number } & Record<Niveau, number>> = {};
    for (const c of donnees.clients) {
      const k = cle(c.created_at);
      acc[k] ??= { cle: k, nb: 0, ca: 0, platinum: 0, gold: 0, standard: 0 };
      acc[k].nb++;
      acc[k].ca += c.depenses_totales;
      if (c.tier in NIVEAUX) acc[k][c.tier]++;
    }
    return Object.values(acc).sort((a, b) => b.cle.localeCompare(a.cle));
  }, [donnees.clients, gran]);
  const libelle = (k: string) => (gran === "annee" ? k : gran === "mois" ? moisAnnee(`${k}-01`) : dateCourte(k));

  return (
    <FlatList
      data={lignes}
      keyExtractor={(l) => l.cle}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {entete}
          <Puces
            valeur={gran}
            onChange={setGran}
            options={[
              { cle: "jour" as const, libelle: "Jour" },
              { cle: "mois" as const, libelle: "Mois" },
              { cle: "annee" as const, libelle: "Année" },
            ]}
          />
          <Text style={stylesPro.section}><Tr>{"Nouveaux clients"}</Tr></Text>
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune donnée"}</Tr></Text>}
      renderItem={({ item: l }) => (
        <View style={stylesPro.carte}>
          <View style={stylesPro.ligne}>
            <Text style={stylesPro.titre}>{libelle(l.cle)}</Text>
            <Text style={stylesPro.titre}>{l.nb}</Text>
          </View>
          <Text style={stylesPro.petit}>
            {(Object.keys(NIVEAUX) as Niveau[]).map((n) => `${NIVEAUX[n].libelle} ${l[n]}`).join(" · ")}
          </Text>
          <Text style={stylesPro.detail}>{fcfa(l.ca)}</Text>
        </View>
      )}
    />
  );
}

/* ───────────────────────── Campagnes ───────────────────────── */

function Campagnes({ donnees, bas, entete, rafraichit, refetch }: PropsOnglet) {
  const { Tauto } = useT();
  const { campagnes } = donnees;
  const envoyes = campagnes.reduce((s, c) => s + c.nb_succes, 0);
  const tentes = campagnes.reduce((s, c) => s + c.nb_succes + c.nb_echecs, 0);
  const emails = campagnes.reduce((s, c) => s + c.nb_destinataires_email, 0);
  const ouverts = campagnes.reduce((s, c) => s + c.nb_ouvertures, 0);
  const audience = (c: Campagne) =>
    c.audience === "all" ? Tauto("Tous les clients") : c.audience === "individuel" ? Tauto("Client") : NIVEAUX[c.audience as Niveau]?.libelle ?? c.audience;

  return (
    <FlatList
      data={campagnes}
      keyExtractor={(c) => c.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {entete}
          <View style={styles.kpis}>
            <Kpi libelle="Campagnes envoyées" valeur={String(campagnes.length)} />
            <Kpi libelle="Taux de succès" valeur={tentes ? `${Math.round((envoyes / tentes) * 100)}%` : "—"} couleur={colors.success} />
            <Kpi libelle="Taux d'ouverture (email)" valeur={emails ? `${Math.round((ouverts / emails) * 100)}%` : "—"} />
          </View>
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune campagne envoyée"}</Tr></Text>}
      renderItem={({ item: c }) => (
        <View style={stylesPro.carte}>
          <View style={stylesPro.ligne}>
            <Text style={[stylesPro.titre, { flex: 1 }]} numberOfLines={1}>{c.nom || Tauto("Sans nom")}</Text>
            <Text style={stylesPro.petit}>{c.canal === "both" ? "SMS + Email" : c.canal.toUpperCase()}</Text>
          </View>
          <Text style={stylesPro.petit}>{audience(c)} · {dateHeure(c.created_at)}</Text>
          <Text style={stylesPro.detail}>
            {c.nb_destinataires} {Tauto("destinataire(s)")} · {c.nb_succes} {Tauto("succès")}
            {c.nb_echecs ? ` · ${c.nb_echecs} ${Tauto("échec(s)")}` : ""}
            {c.nb_destinataires_email ? ` · ${c.nb_ouvertures}/${c.nb_destinataires_email} ${Tauto("lu")}` : ""}
          </Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 10, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  jauge: { height: 4, borderRadius: 2, backgroundColor: colors.white10, overflow: "hidden" },
  jaugePleine: { height: 4 },
  rang: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 18, width: 26 },
});
