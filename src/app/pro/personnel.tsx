import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  DEPARTEMENTS,
  PRESENCES,
  TYPES_TACHE,
  heure,
  joursSemaine,
  lundiDe,
  performanceDe,
  presenceDe,
  useActionsPersonnel,
  useEnregistrerCase,
  useEquipe,
  usePlanning,
  type Employe,
  type FormulaireEmploye,
  type Planning,
  type StatutTache,
  type Tache,
} from "@/hooks/pro-personnel";
import { alerte } from "@/lib/alerte";
import { hrefWeb } from "@/lib/espaces";
import { dateCourte, dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Donnees = NonNullable<ReturnType<typeof useEquipe>["data"]>;
type Onglet = "equipe" | "planning" | "taches";

const STATUTS_TACHE: Record<StatutTache, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: colors.otelixRed },
  en_cours: { libelle: "En cours", couleur: "#3B82F6" },
  terminee: { libelle: "Terminée", couleur: colors.success },
};
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);
const nomComplet = (e: Pick<Employe, "prenom" | "nom">) => `${e.prenom} ${e.nom}`.trim();

/**
 * Personnel (web/app/admin/personnel) : équipe et présence réelle du jour,
 * planning de la semaine, tâches de l'équipe.
 */
export default function PersonnelScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const equipe = useEquipe(hotelId);
  const [onglet, setOnglet] = useState<Onglet>("equipe");
  const [fiche, setFiche] = useState<{ employe?: Employe } | null>(null);
  const [nouvelleTache, setNouvelleTache] = useState(false);

  return (
    <EcranHotel
      titre="Personnel"
      chargement={chargement || (Boolean(hotelId) && equipe.isLoading)}
      hotelId={hotelId}
      erreur={equipe.isError}
      onReessayer={() => { equipe.refetch(); }}
      droite={
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable
            onPress={() => router.push(hrefWeb("/admin/personnel", "Badge QR") as never)}
            hitSlop={10}
            accessibilityLabel={Tauto("Badge QR")}
            style={styles.rond}
          >
            <Icon name="qr-code" size={20} />
          </Pressable>
          {onglet !== "planning" ? (
            <Pressable
              onPress={() => (onglet === "taches" ? setNouvelleTache(true) : setFiche({}))}
              hitSlop={10}
              accessibilityLabel={Tauto(onglet === "taches" ? "Nouvelle tâche" : "Ajouter un membre")}
              style={styles.rond}
            >
              <Icon name={onglet === "taches" ? "add-task" : "person-add"} size={20} />
            </Pressable>
          ) : null}
        </View>
      }
    >
      {equipe.data ? (
        onglet === "equipe" ? (
          <OngletEquipe donnees={equipe.data} onglet={<Onglets valeur={onglet} onChange={setOnglet} />} onOuvrir={(e) => setFiche({ employe: e })} refetch={() => { equipe.refetch(); }} rafraichit={equipe.isRefetching} bas={insets.bottom} />
        ) : onglet === "planning" ? (
          <OngletPlanning donnees={equipe.data} hotelId={hotelId} onglet={<Onglets valeur={onglet} onChange={setOnglet} />} bas={insets.bottom} />
        ) : (
          <OngletTaches donnees={equipe.data} hotelId={hotelId} onglet={<Onglets valeur={onglet} onChange={setOnglet} />} refetch={() => { equipe.refetch(); }} rafraichit={equipe.isRefetching} bas={insets.bottom} />
        )
      ) : null}

      {fiche && equipe.data ? <FicheEmploye employe={fiche.employe} donnees={equipe.data} hotelId={hotelId} onClose={() => setFiche(null)} /> : null}
      {nouvelleTache && equipe.data ? <NouvelleTache donnees={equipe.data} hotelId={hotelId} onClose={() => setNouvelleTache(false)} /> : null}
    </EcranHotel>
  );
}

function Onglets({ valeur, onChange }: { valeur: Onglet; onChange: (v: Onglet) => void }) {
  return (
    <Puces
      valeur={valeur}
      onChange={onChange}
      options={[
        { cle: "equipe" as const, libelle: "Équipe" },
        { cle: "planning" as const, libelle: "Planning" },
        { cle: "taches" as const, libelle: "Tâches" },
      ]}
    />
  );
}

/* ───────────────────────── Équipe ───────────────────────── */

function OngletEquipe({ donnees, onglet, onOuvrir, refetch, rafraichit, bas }: {
  donnees: Donnees; onglet: ReactNode; onOuvrir: (e: Employe) => void; refetch: () => void; rafraichit: boolean; bas: number;
}) {
  const { Tauto } = useT();
  const [recherche, setRecherche] = useState("");
  const { employes, pointages } = donnees;
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return employes.filter((s) => !q || nomComplet(s).toLowerCase().includes(q) || s.role.toLowerCase().includes(q) || s.departement.toLowerCase().includes(q));
  }, [employes, recherche]);
  const enService = employes.filter((e) => presenceDe(e, pointages) === "en_service").length;
  const absents = employes.filter((e) => ["conge", "suspendu", "absent"].includes(presenceDe(e, pointages))).length;
  const moyenne = employes.length ? Math.round(employes.reduce((s, e) => s + performanceDe(e.id, pointages), 0) / employes.length) : 0;

  return (
    <FlatList
      data={liste}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      keyboardShouldPersistTaps="handled"
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {onglet}
          <View style={styles.kpis}>
            <Kpi libelle="Effectif" valeur={String(employes.length)} />
            <Kpi libelle="En service" valeur={String(enService)} couleur={colors.success} />
            <Kpi libelle="Congé / Absent" valeur={String(absents)} couleur={absents ? colors.otelixRed : undefined} />
            <Kpi libelle="Performance" valeur={`${moyenne}%`} />
          </View>
          <Field label="Rechercher…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun employé enregistré"}</Tr></Text>}
      renderItem={({ item: e }) => {
        const p = PRESENCES[presenceDe(e, pointages)];
        const perf = performanceDe(e.id, pointages);
        return (
          <Pressable onPress={() => onOuvrir(e)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
            <View style={stylesPro.ligne}>
              <View style={{ flex: 1 }}>
                <Text style={stylesPro.titre}>{nomComplet(e)}</Text>
                <Text style={stylesPro.petit}>{e.role} · {Tauto(e.departement)}</Text>
              </View>
              <Pastille libelle={p.libelle} couleur={p.couleur} />
            </View>
            <View style={stylesPro.ligne}>
              <Text style={stylesPro.petit}>
                {e.shift_debut && e.shift_fin ? `${heure(e.shift_debut)} – ${heure(e.shift_fin)}` : Tauto("Horaire non défini")}
              </Text>
              <Text style={stylesPro.petit}><Tr>{"Performance (30j)"}</Tr> {perf}%</Text>
            </View>
            <View style={styles.jauge}><View style={[styles.jaugePleine, { width: `${perf}%` }]} /></View>
            {e.telephone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${e.telephone}`)} hitSlop={6} style={styles.tel}>
                <Icon name="call" size={16} color={colors.white70} />
                <Text style={stylesPro.petit}>{e.telephone}</Text>
              </Pressable>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]}>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Options({ valeurs, valeur, onChange, libelle }: { valeurs: string[]; valeur: string; onChange: (v: string) => void; libelle?: (v: string) => string }) {
  const { Tauto } = useT();
  return (
    <View style={styles.options}>
      {valeurs.map((v) => (
        <Pressable key={v} onPress={() => onChange(v)} style={[styles.option, valeur === v && styles.optionActive]}>
          <Text style={[styles.optionTexte, valeur === v && { color: colors.white }]}>{Tauto(libelle ? libelle(v) : v)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function FicheEmploye({ employe, donnees, hotelId, onClose }: { employe?: Employe; donnees: Donnees; hotelId: string | null; onClose: () => void }) {
  const { enregistrer, supprimer } = useActionsPersonnel(hotelId);
  const vide: FormulaireEmploye = {
    nom: "", prenom: "", email: "", telephone: "", role: "", departement: "Front Office",
    shift_debut: donnees.horaires.debut, shift_fin: donnees.horaires.fin, code_pin: "",
  };
  const [form, setForm] = useState<FormulaireEmploye>(() =>
    employe
      ? {
          nom: employe.nom, prenom: employe.prenom, email: employe.email ?? "", telephone: employe.telephone ?? "",
          role: employe.role, departement: employe.departement,
          shift_debut: heure(employe.shift_debut), shift_fin: heure(employe.shift_fin), code_pin: employe.code_pin ?? "",
        }
      : vide,
  );
  const set = <K extends keyof FormulaireEmploye>(k: K, v: FormulaireEmploye[K]) => setForm((f) => ({ ...f, [k]: v }));
  const complet = Boolean(form.nom.trim() && form.prenom.trim() && form.role.trim());
  const pinChange = Boolean(employe) && form.code_pin.length === 4 && form.code_pin !== (employe?.code_pin ?? "");
  const departements = DEPARTEMENTS.includes(form.departement) ? DEPARTEMENTS : [form.departement, ...DEPARTEMENTS];

  const sauver = (fermer: boolean) =>
    enregistrer.mutate(
      { employe, form },
      { onSuccess: () => (fermer ? onClose() : setForm(vide)), onError: erreur },
    );

  const confirmerSuppression = () => {
    if (!employe) return;
    alerte("Supprimer cet employé ?", "Cette action est irréversible.", [
      { text: "Annuler", style: "cancel" },
      { text: "Supprimer", style: "destructive", onPress: () => supprimer.mutate(employe.id, { onSuccess: onClose, onError: erreur }) },
    ]);
  };

  return (
    <Sheet visible onClose={onClose} title={employe ? `Modifier ${nomComplet(employe)}` : "Ajouter un membre"} icon="person">
      <View style={styles.deux}>
        <View style={{ flex: 1 }}><Field label="Prénom *" value={form.prenom} onChangeText={(v) => set("prenom", v)} /></View>
        <View style={{ flex: 1 }}><Field label="Nom *" value={form.nom} onChangeText={(v) => set("nom", v)} /></View>
      </View>
      {!employe ? (
        <>
          <Field label="Email" value={form.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" placeholder="email@exemple.com" />
          <Field label="Téléphone" value={form.telephone} onChangeText={(v) => set("telephone", v)} keyboardType="phone-pad" />
        </>
      ) : null}
      <Field label="Poste / Rôle *" value={form.role} onChangeText={(v) => set("role", v)} placeholder="Réceptionniste, Femme de chambre…" />
      <Text style={stylesPro.section}><Tr>{"Département"}</Tr></Text>
      <Options valeurs={departements} valeur={form.departement} onChange={(v) => set("departement", v)} />
      <View style={styles.deux}>
        <View style={{ flex: 1 }}><Field label="Heure début" value={form.shift_debut} onChangeText={(v) => set("shift_debut", v)} placeholder="08:00" keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 1 }}><Field label="Heure fin" value={form.shift_fin} onChangeText={(v) => set("shift_fin", v)} placeholder="17:00" keyboardType="numbers-and-punctuation" /></View>
      </View>
      <Field
        label="Code PIN (4 chiffres — pour la borne employé)"
        value={form.code_pin}
        onChangeText={(v) => set("code_pin", v.replace(/\D/g, "").slice(0, 4))}
        keyboardType="number-pad"
        maxLength={4}
      />
      {pinChange ? <Text style={stylesPro.petit}><Tr>{"Nouveau PIN : le téléphone sera redemandé à la prochaine connexion."}</Tr></Text> : null}

      {!employe ? (
        <Button label="Ajouter un autre" icon="add" variant="secondary" loading={enregistrer.isPending} disabled={!complet} onPress={() => sauver(false)} />
      ) : null}
      <Button label={employe ? "Enregistrer" : "Ajouter"} icon="check" loading={enregistrer.isPending} disabled={!complet} onPress={() => sauver(true)} />
      {employe ? <Button label="Supprimer" icon="delete" variant="secondary" loading={supprimer.isPending} onPress={confirmerSuppression} /> : null}
    </Sheet>
  );
}

/* ───────────────────────── Planning ───────────────────────── */

function OngletPlanning({ donnees, hotelId, onglet, bas }: { donnees: Donnees; hotelId: string | null; onglet: ReactNode; bas: number }) {
  const { Tauto } = useT();
  const [lundi, setLundi] = useState(() => lundiDe());
  const jours = joursSemaine(lundi);
  const [indexJour, setIndexJour] = useState(() => (new Date().getDay() + 6) % 7);
  const jour = jours[indexJour];
  const planning = usePlanning(hotelId, lundi);
  const [edition, setEdition] = useState<{ employe: Employe; existant?: Planning } | null>(null);

  const decaler = (semaines: number) => {
    const d = new Date(`${lundi}T12:00:00`);
    setLundi(lundiDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + semaines * 7)));
  };
  const cellule = (e: Employe) => {
    const p = (planning.data ?? []).find((x) => x.personnel_id === e.id && x.date === jour);
    if (p) return { repos: p.repos, debut: heure(p.shift_debut), fin: heure(p.shift_fin), modifie: true, existant: p };
    if (!e.shift_debut || !e.shift_fin) return null;
    return { repos: false, debut: heure(e.shift_debut), fin: heure(e.shift_fin), modifie: false, existant: undefined };
  };
  const estCetteSemaine = lundi === lundiDe();

  return (
    <>
    <FlatList
      data={donnees.employes}
      keyExtractor={(e) => e.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      refreshing={planning.isRefetching}
      onRefresh={() => { planning.refetch(); }}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {onglet}
          <View style={stylesPro.ligne}>
            <Pressable onPress={() => decaler(-1)} hitSlop={10} style={styles.rond} accessibilityLabel={Tauto("Précédent")}>
              <Icon name="chevron-left" size={22} />
            </Pressable>
            <Pressable onPress={() => setLundi(lundiDe())} disabled={estCetteSemaine}>
              <Text style={stylesPro.titre}>{dateCourte(jours[0])} – {dateCourte(jours[6])}</Text>
              {!estCetteSemaine ? <Text style={[stylesPro.petit, { textAlign: "center" }]}><Tr>{"Semaine actuelle"}</Tr></Text> : null}
            </Pressable>
            <Pressable onPress={() => decaler(1)} hitSlop={10} style={styles.rond} accessibilityLabel={Tauto("Suivant")}>
              <Icon name="chevron-right" size={22} />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {jours.map((j, i) => (
              <Pressable key={j} onPress={() => setIndexJour(i)} style={[styles.jour, i === indexJour && styles.optionActive]}>
                <Text style={[styles.optionTexte, i === indexJour && { color: colors.white }]}>{Tauto(JOURS[i])}</Text>
                <Text style={[styles.jourNum, i === indexJour && { color: colors.white }]}>{j.slice(8, 10)}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {planning.isError ? <Text style={stylesPro.vide}><Tr>{"Impossible de charger le planning."}</Tr></Text> : null}
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun employé à planifier"}</Tr></Text>}
      renderItem={({ item: e }) => {
        const c = cellule(e);
        return (
          <Pressable
            onPress={() => setEdition({ employe: e, existant: c?.existant })}
            disabled={planning.isLoading}
            style={({ pressed }) => [stylesPro.carte, stylesPro.ligne, pressed && { opacity: 0.7 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={stylesPro.titre}>{nomComplet(e)}</Text>
              <Text style={stylesPro.petit}>{Tauto(e.departement)}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={[styles.shift, c?.repos && { color: colors.white50 }]}>
                {!c ? "—" : c.repos ? Tauto("Repos") : `${c.debut} – ${c.fin}`}
              </Text>
              {c ? <Text style={[stylesPro.petit, c.modifie && { color: colors.otelixRed }]}><Tr>{c.modifie ? "Horaire modifié" : "Horaire par défaut"}</Tr></Text> : null}
            </View>
          </Pressable>
        );
      }}
    />
    {edition ? (
      <EditionCase employe={edition.employe} existant={edition.existant} date={jour} hotelId={hotelId} onClose={() => setEdition(null)} />
    ) : null}
    </>
  );
}

function EditionCase({ employe, existant, date, hotelId, onClose }: { employe: Employe; existant?: Planning; date: string; hotelId: string | null; onClose: () => void }) {
  const enregistrer = useEnregistrerCase(hotelId);
  const [repos, setRepos] = useState(existant?.repos ?? false);
  const [debut, setDebut] = useState(heure(existant?.shift_debut ?? employe.shift_debut) || "08:00");
  const [fin, setFin] = useState(heure(existant?.shift_fin ?? employe.shift_fin) || "17:00");
  return (
    <Sheet visible onClose={onClose} title="Modifier le shift" subtitle={`${nomComplet(employe)} · ${dateCourte(date)}`} icon="event">
      <View style={stylesPro.ligne}>
        <Text style={stylesPro.titre}><Tr>{"Repos"}</Tr></Text>
        <Switch value={repos} onValueChange={setRepos} trackColor={{ true: colors.otelixRed }} />
      </View>
      {!repos ? (
        <View style={styles.deux}>
          <View style={{ flex: 1 }}><Field label="Heure début" value={debut} onChangeText={setDebut} keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><Field label="Heure fin" value={fin} onChangeText={setFin} keyboardType="numbers-and-punctuation" /></View>
        </View>
      ) : null}
      <Button
        label="Enregistrer"
        icon="check"
        loading={enregistrer.isPending}
        onPress={() => enregistrer.mutate({ existant, personnelId: employe.id, date, repos, debut, fin }, { onSuccess: onClose, onError: erreur })}
      />
    </Sheet>
  );
}

/* ───────────────────────── Tâches ───────────────────────── */

type Periode = "jour" | "semaine" | "mois" | "tout";

function debutPeriode(p: Periode): Date | null {
  const n = new Date();
  if (p === "tout") return null;
  if (p === "jour") return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (p === "semaine") return new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7));
  return new Date(n.getFullYear(), n.getMonth(), 1);
}

function OngletTaches({ donnees, hotelId, onglet, refetch, rafraichit, bas }: {
  donnees: Donnees; hotelId: string | null; onglet: ReactNode; refetch: () => void; rafraichit: boolean; bas: number;
}) {
  const { Tauto } = useT();
  const { statutTache } = useActionsPersonnel(hotelId);
  const [periode, setPeriode] = useState<Periode>("tout");
  const [filtre, setFiltre] = useState<StatutTache | "toutes">("toutes");
  const depuis = debutPeriode(periode);
  const dans = (iso: string | null) => !depuis || (iso ? new Date(iso) >= depuis : false);
  const { taches, employes } = donnees;
  const compte = (s: StatutTache) => taches.filter((t) => t.statut === s && dans(s === "terminee" ? t.terminee_at : t.created_at)).length;
  const liste = taches.filter((t) => filtre === "toutes" || t.statut === filtre);
  const assigne = (t: Tache) => {
    const e = employes.find((x) => x.id === t.personnel_id);
    return e ? nomComplet(e) : Tauto("Non assignée");
  };

  return (
    <FlatList
      data={liste}
      keyExtractor={(t) => t.id}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {onglet}
          <Text style={stylesPro.petit}><Tr>{"Statistiques sur"}</Tr> :</Text>
          <Puces
            valeur={periode}
            onChange={setPeriode}
            options={[
              { cle: "jour" as const, libelle: "Aujourd'hui" },
              { cle: "semaine" as const, libelle: "Cette semaine" },
              { cle: "mois" as const, libelle: "Ce mois" },
              { cle: "tout" as const, libelle: "Tout" },
            ]}
          />
          <View style={styles.kpis}>
            {(Object.keys(STATUTS_TACHE) as StatutTache[]).map((s) => (
              <Kpi key={s} libelle={s === "terminee" ? "Terminées" : STATUTS_TACHE[s].libelle} valeur={String(compte(s))} couleur={STATUTS_TACHE[s].couleur} />
            ))}
          </View>
          <Puces
            valeur={filtre}
            onChange={setFiltre}
            options={[
              { cle: "toutes" as const, libelle: "Toutes" },
              { cle: "en_attente" as const, libelle: "En attente" },
              { cle: "en_cours" as const, libelle: "En cours" },
              { cle: "terminee" as const, libelle: "Terminées" },
            ]}
          />
        </View>
      }
      ListEmptyComponent={
        <Text style={stylesPro.vide}>
          <Tr>{taches.length ? "Aucune tâche." : "Aucune tâche créée"}</Tr>
        </Text>
      }
      renderItem={({ item: t }) => {
        const s = STATUTS_TACHE[t.statut] ?? STATUTS_TACHE.en_attente;
        const enCours = statutTache.isPending && statutTache.variables?.id === t.id;
        return (
          <View style={stylesPro.carte}>
            <View style={stylesPro.ligne}>
              <Text style={[stylesPro.titre, { flex: 1 }]}>{t.titre}</Text>
              <Pastille libelle={s.libelle} couleur={s.couleur} />
            </View>
            <Text style={stylesPro.petit}>
              {Tauto(t.type)} · {assigne(t)}{t.priorite === "urgente" ? ` · ${Tauto("Urgente")}` : ""}
            </Text>
            {t.notes ? <Text style={stylesPro.detail}>{t.notes}</Text> : null}
            <Text style={stylesPro.petit}><Tr>{"Créé le"}</Tr> {dateHeure(t.created_at)}</Text>
            {t.statut === "en_attente" ? (
              <Button label="Démarrer" icon="play-arrow" variant="secondary" loading={enCours}
                onPress={() => statutTache.mutate({ id: t.id, statut: "en_cours" }, { onError: erreur })} />
            ) : t.statut === "en_cours" ? (
              <Button label="Fait" icon="task-alt" loading={enCours}
                onPress={() => statutTache.mutate({ id: t.id, statut: "terminee" }, { onError: erreur })} />
            ) : null}
          </View>
        );
      }}
    />
  );
}

function NouvelleTache({ donnees, hotelId, onClose }: { donnees: Donnees; hotelId: string | null; onClose: () => void }) {
  const { creerTache } = useActionsPersonnel(hotelId);
  const [titre, setTitre] = useState("");
  const [type, setType] = useState(TYPES_TACHE[0]);
  const [priorite, setPriorite] = useState<"normale" | "urgente">("normale");
  const [personnelId, setPersonnelId] = useState("");
  const [notes, setNotes] = useState("");
  return (
    <Sheet visible onClose={onClose} title="Nouvelle tâche" icon="add-task">
      <Field label="Titre *" value={titre} onChangeText={setTitre} placeholder="Ex : Nettoyer la chambre 12" />
      <Text style={stylesPro.section}><Tr>{"Type"}</Tr></Text>
      <Options valeurs={TYPES_TACHE} valeur={type} onChange={setType} />
      <Text style={stylesPro.section}><Tr>{"Priorité"}</Tr></Text>
      <Options valeurs={["normale", "urgente"]} valeur={priorite} onChange={(v) => setPriorite(v as "normale" | "urgente")} libelle={(v) => (v === "urgente" ? "Urgente" : "Normale")} />
      <Text style={stylesPro.section}><Tr>{"Assigné à"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Pressable onPress={() => setPersonnelId("")} style={[styles.option, personnelId === "" && styles.optionActive]}>
          <Text style={[styles.optionTexte, personnelId === "" && { color: colors.white }]}><Tr>{"Non assignée"}</Tr></Text>
        </Pressable>
        {donnees.employes.filter((e) => e.statut === "actif").map((e) => (
          <Pressable key={e.id} onPress={() => setPersonnelId(e.id)} style={[styles.option, personnelId === e.id && styles.optionActive]}>
            <Text style={[styles.optionTexte, personnelId === e.id && { color: colors.white }]}>{nomComplet(e)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Instructions spécifiques…" />
      <Button
        label="Créer la tâche"
        icon="add"
        loading={creerTache.isPending}
        disabled={!titre.trim()}
        onPress={() => creerTache.mutate({ titre, type, priorite, personnelId, notes }, { onSuccess: onClose, onError: erreur })}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 10, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  jauge: { height: 4, borderRadius: 2, backgroundColor: colors.white10, overflow: "hidden" },
  jaugePleine: { height: 4, backgroundColor: colors.otelixRed },
  tel: { flexDirection: "row", alignItems: "center", gap: 6 },
  deux: { flexDirection: "row", gap: 10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  jour: { width: 52, paddingVertical: 8, borderRadius: 14, alignItems: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  jourNum: { color: colors.white, fontFamily: fonts.interBold, fontSize: 16 },
  shift: { color: colors.white, fontFamily: fonts.interBold, fontSize: 15 },
});
