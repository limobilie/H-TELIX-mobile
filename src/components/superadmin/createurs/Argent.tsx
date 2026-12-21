import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Puces } from "@/components/pro/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { ApiError, apiPartagerFichier, qs } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";
import { ChampDate } from "./Global";
import {
  API_CR,
  appelCR,
  BadgeCR,
  BoiteCR,
  BtnCR,
  dateCR,
  dateValideCR,
  demanderVirement,
  fcfaCR,
  moisCourtCR,
  moisLongCR,
  nbCR,
  NoteCR,
  stylesCR,
  useActionsCR,
  useCR,
  VideCR,
} from "./Kit";

const dateOuVide = (s: string) => (dateValideCR(s) ? s : "");

/* ─────────────── Commissions ─────────────── */

type Commission = {
  id: string;
  encaisse_at: string;
  createur: string | null;
  hotel: string | null;
  plan: string;
  periode_facturation: string | null;
  montant_encaisse: number;
  taux_pct: number;
  montant_du: number;
  statut: string;
  motif: string | null;
  reference_paiement: string | null;
};

export function OngletCommissions() {
  const { T } = useT();
  const { occupe, executer, demander } = useActionsCR();
  const [statut, setStatut] = useState("en_attente");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const chemin = `/commissions${qs({ statut, du: dateOuVide(du), au: dateOuVide(au) })}`;
  const q = useCR<{ commissions?: Commission[] }>(chemin);
  const lignes = q.data?.commissions;
  // La sélection ne vaut que pour la liste affichée (le web la vide à chaque rechargement).
  const sel = useMemo(() => new Set([...selection].filter((id) => lignes?.some((r) => r.id === id))), [selection, lignes]);
  const total = (lignes ?? []).filter((r) => sel.has(r.id)).reduce((s, r) => s + Number(r.montant_du), 0);

  const basculer = (id: string) =>
    setSelection((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const agir = async (action: string) => {
    const ids = [...sel];
    if (!ids.length) return;
    let motif: string | null = null;
    if (action === "suspendre" || action === "annuler") {
      motif = await demander({ titre: "Motif", multiligne: true });
      if (!motif) return;
    }
    if (await executer(() => appelCR("/commissions", "PATCH", { ids, action, motif }), `${ids.length} commission(s) : ${action}.`)) {
      setSelection(new Set());
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Puces
        valeur={statut}
        onChange={(v) => { setStatut(v); setSelection(new Set()); }}
        options={[
          { cle: "", libelle: "Tous" },
          { cle: "en_attente", libelle: "En attente" },
          { cle: "validee", libelle: "Validées" },
          { cle: "en_attente_paiement", libelle: "En paiement" },
          { cle: "payee", libelle: "Payées" },
          { cle: "suspendue", libelle: "Suspendues" },
          { cle: "annulee", libelle: "Annulées" },
        ]}
      />
      <View style={stylesCR.rang}>
        <ChampDate libelle="Du" valeur={du} onChange={setDu} />
        <ChampDate libelle="Au" valeur={au} onChange={setAu} />
      </View>
      <BoiteCR>
        <View style={{ gap: 8 }}>
          <View style={stylesCR.entre}>
            <Pressable
              disabled={!lignes?.length}
              onPress={() => setSelection(sel.size === (lignes?.length ?? 0) ? new Set() : new Set((lignes ?? []).map((r) => r.id)))}
              style={[stylesCR.rang, { gap: 6 }]}
            >
              <Icon name={lignes?.length && sel.size === lignes.length ? "check-box" : "check-box-outline-blank"} size={20} color={colors.white70} />
              <Text style={stylesCR.detail}><Tr>{"Tout sélectionner"}</Tr></Text>
            </Pressable>
            {sel.size > 0 ? <Text style={stylesCR.detail}>{sel.size} {T("sélectionnée(s)")} · {fcfaCR(total)}</Text> : null}
          </View>
          <View style={stylesCR.rang}>
            <BtnCR libelle="Valider" ton="ok" desactive={occupe || !sel.size} onPress={() => agir("valider")} />
            <BtnCR libelle="Suspendre" desactive={occupe || !sel.size} onPress={() => agir("suspendre")} />
            <BtnCR libelle="Reprendre" desactive={occupe || !sel.size} onPress={() => agir("reprendre")} />
            <BtnCR libelle="Annuler" ton="danger" desactive={occupe || !sel.size} onPress={() => agir("annuler")} />
          </View>
        </View>
      </BoiteCR>
      {!lignes || lignes.length === 0 ? (
        <VideCR texte={!lignes && q.isLoading ? "Chargement…" : "Aucune commission."} />
      ) : (
        lignes.map((r) => {
          const coche = sel.has(r.id);
          return (
            <Pressable key={r.id} onPress={() => basculer(r.id)}>
              <BoiteCR>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Icon name={coche ? "check-box" : "check-box-outline-blank"} size={22} color={coche ? colors.otelixRed : colors.white50} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={stylesCR.entre}>
                      <Text style={[stylesCR.nom, { flex: 1 }]} numberOfLines={1}>{r.createur || "—"}</Text>
                      <Text style={stylesCR.montant}>{fcfaCR(r.montant_du)}</Text>
                    </View>
                    <Text style={stylesCR.detail}>
                      {r.hotel || "—"} · {r.plan}
                      {r.periode_facturation ? ` · ${r.periode_facturation}` : ""}
                    </Text>
                    <Text style={stylesCR.detail}>
                      {T("Encaissé le")} {dateCR(r.encaisse_at)} · {fcfaCR(r.montant_encaisse)} × {r.taux_pct} %
                    </Text>
                    <View style={stylesCR.rang}>
                      <BadgeCR s={r.statut} />
                      {r.reference_paiement ? <Text style={stylesCR.mono}>{r.reference_paiement}</Text> : null}
                    </View>
                    {r.motif ? <Text style={stylesCR.petit}>{r.motif}</Text> : null}
                  </View>
                </View>
              </BoiteCR>
            </Pressable>
          );
        })
      )}
      <NoteCR texte="Le paiement des commissions validées se fait depuis l'onglet Créateurs (« Payer commissions »), en un virement Mobile Money par créateur." />
    </View>
  );
}

/* ─────────────── Périodes & relevés ─────────────── */

type Periode = { id: string | null; debut: string; libelle: string; statut: string; terminee: boolean };
type Releve = {
  id: string;
  createur_id: string;
  createur: string | null;
  createurStatut: string | null;
  operateur: string | null;
  mois_detail: { mois: string; statut: string; nb_privilege: number; nb_prestige: number }[] | null;
  vues_eligibles: number;
  taux_vue_fcfa: number;
  montant_calcule: number;
  corrections: number;
  motif_correction: string | null;
  montant_final: number;
  statut: string;
  motif: string | null;
  paye_at: string | null;
  virement: { rib?: string | null; banque?: string | null; titulaire?: string | null } | null;
};
type Verification = {
  periode: string;
  conforme: boolean;
  releves: number;
  ecarts: { createurId: string; mois: string | null; champ: string; stocke: unknown; recalcule: unknown }[];
};

export function OngletPeriodes() {
  const { T } = useT();
  const { occupe, executer, demander, confirmer } = useActionsCR();
  const [courante, setCourante] = useState<Periode | null>(null);
  const [verif, setVerif] = useState<Verification | null>(null);
  const q = useCR<{ periodes?: Periode[]; releves?: Releve[] }>(`/periodes${courante?.id ? `?periode=${courante.id}` : ""}`);
  const periodes = q.data?.periodes;
  const releves = q.data?.releves ?? [];

  const verifier = async (p: Periode) => {
    setVerif(null);
    await executer(async () => setVerif(await appelCR<Verification>("/periodes", "POST", { verifier: p.id })), "Vérification terminée.");
  };
  const cloturer = async (p: Periode) => {
    if (!(await confirmer("Clôturer la période", `Clôturer ${p.libelle} ? Les mois seront figés et les relevés générés. Action définitive.`))) return;
    let pid: string | null = null;
    const ok = await executer(async () => {
      const r = await appelCR<{ periodeId: string }>("/periodes", "POST", { debut: p.debut });
      pid = r.periodeId;
    }, "Période clôturée, relevés générés.");
    if (ok) setCourante({ ...p, id: pid, statut: "cloturee" });
  };
  const releve = async (r: Releve, action: string) => {
    const body: Record<string, unknown> = { id: r.id, action };
    if (action === "suspendre" || action === "rejeter") {
      const motif = await demander({ titre: "Motif (visible par le créateur)", multiligne: true });
      if (!motif) return;
      body.motif = motif;
    }
    if (action === "corriger") {
      const v = await demander({
        titre: "Correction en FCFA",
        message: "Négative pour retirer, ex. -2000.",
        defaut: String(r.corrections || 0),
        clavier: "numbers-and-punctuation",
      });
      if (v === null) return;
      if (!Number.isFinite(Number(v))) return;
      body.corrections = Number(v);
      const motif = await demander({ titre: "Motif de la correction", multiligne: true });
      if (!motif) return;
      body.motif = motif;
    }
    if (action === "payer") {
      if (r.virement) {
        const reference = await demanderVirement(demander, r.montant_final, r.virement);
        if (!reference) return;
        await executer(() => appelCR("/paiements", "POST", { kind: "releve", id: r.id, mode: "virement", reference }), "Relevé marqué payé par virement.");
        return;
      }
      if (!(await confirmer("Payer le relevé", `Envoyer ${fcfaCR(r.montant_final)} à ${r.createur ?? "ce créateur"} par Mobile Money (Jèko) ?`))) return;
      await executer(() => appelCR("/paiements", "POST", { kind: "releve", id: r.id }), "Paiement initié.");
      return;
    }
    await executer(() => appelCR("/releves", "PATCH", body), "Relevé mis à jour.");
  };

  return (
    <View style={{ gap: 12 }}>
      <BoiteCR titre="Périodes">
        {!periodes ? (
          <VideCR texte={q.isLoading ? "Chargement…" : "Aucune période."} />
        ) : periodes.length === 0 ? (
          <VideCR texte="Aucune période." />
        ) : (
          periodes.map((p) => {
            const active = courante?.debut === p.debut;
            return (
              <View key={p.debut} style={[stylesCR.ligne, active && { backgroundColor: "rgba(255,255,255,0.04)" }]}>
                <Pressable onPress={() => { setCourante(p); setVerif(null); }} style={stylesCR.entre}>
                  <Text style={[stylesCR.nom, { flex: 1 }, active && { color: colors.otelixRed }]}>{p.libelle}</Text>
                  <BadgeCR s={p.statut} />
                </Pressable>
                {!p.terminee ? <Text style={stylesCR.petit}><Tr>{"en cours"}</Tr></Text> : null}
                <View style={stylesCR.rang}>
                  {p.statut === "ouverte" && p.terminee ? <BtnCR libelle="Clôturer" ton="principal" desactive={occupe} onPress={() => cloturer(p)} /> : null}
                  {p.statut === "cloturee" && p.id ? <BtnCR libelle="Vérifier le calcul" desactive={occupe} onPress={() => verifier(p)} /> : null}
                  <BtnCR libelle="Voir les relevés" onPress={() => { setCourante(p); setVerif(null); }} />
                </View>
              </View>
            );
          })
        )}
      </BoiteCR>

      {verif ? (
        <View
          style={{
            gap: 6,
            padding: 14,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: verif.conforme ? "rgba(16,185,129,0.6)" : "rgba(245,158,11,0.6)",
            backgroundColor: verif.conforme ? "rgba(16,185,129,0.12)" : "rgba(245,158,11,0.12)",
          }}
        >
          <Text style={stylesCR.nom}>
            {verif.periode} :{" "}
            {verif.conforme
              ? `${T("recalcul identique pour les")} ${verif.releves} ${T("relevé(s)")} ✓`
              : `${verif.ecarts.length} ${T("écart(s) sur")} ${verif.releves} ${T("relevé(s)")}`}
          </Text>
          {!verif.conforme ? (
            <>
              <NoteCR texte="Un écart vient en général d'un changement après la clôture (vidéo suspendue, parrainage refusé ou remboursé). Les relevés ne sont pas modifiés : corrigez-les si nécessaire." />
              {verif.ecarts.slice(0, 100).map((e, i) => (
                <Text key={i} style={stylesCR.detail}>
                  {releves.find((r) => r.createur_id === e.createurId)?.createur || e.createurId.slice(0, 8)} · {e.mois ? moisCourtCR(e.mois) : T("relevé")} · {e.champ} :{" "}
                  {T("figé")} {String(e.stocke)} → {T("recalculé")} {String(e.recalcule)}
                </Text>
              ))}
            </>
          ) : null}
        </View>
      ) : null}

      {!courante ? (
        <VideCR texte="Sélectionnez une période." />
      ) : courante.statut !== "cloturee" ? (
        <VideCR texte="Période non clôturée : les relevés sont générés à la clôture (après la fin de la période)." />
      ) : releves.length === 0 ? (
        <VideCR texte={q.isFetching ? "Chargement…" : "Aucun relevé."} />
      ) : (
        releves.map((r) => (
          <BoiteCR key={r.id}>
            <View style={{ gap: 5 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>{r.createur || "—"}</Text>
                <BadgeCR s={r.statut} />
              </View>
              <Text style={stylesCR.petit}>{r.createurStatut} · {r.operateur || "—"}</Text>
              {(r.mois_detail ?? []).map((m) => (
                <Text key={m.mois} style={stylesCR.detail}>
                  {moisLongCR(m.mois)} : {m.statut === "atteint" ? "✓" : "✗"} {m.nb_privilege}P/{m.nb_prestige}Pr
                </Text>
              ))}
              <Text style={stylesCR.detail}>
                {T("Vues retenues")} : {nbCR(r.vues_eligibles)} × {r.taux_vue_fcfa} · {T("Calculé")} : {fcfaCR(r.montant_calcule)}
              </Text>
              {Number(r.corrections) !== 0 ? (
                <Text style={stylesCR.detail}>
                  {T("Correction")} : {fcfaCR(r.corrections)}
                  {r.motif_correction ? ` — ${r.motif_correction}` : ""}
                </Text>
              ) : null}
              <Text style={stylesCR.montant}>{T("Final")} : {fcfaCR(r.montant_final)}</Text>
              {r.motif ? <Text style={stylesCR.petit}>{r.motif}</Text> : null}
              {r.paye_at ? <Text style={stylesCR.petit}>{T("Payé le")} {dateCR(r.paye_at)}</Text> : null}
              <View style={[stylesCR.rang, { paddingTop: 4 }]}>
                {["en_attente_validation", "suspendu"].includes(r.statut) ? <BtnCR libelle="Valider" ton="ok" desactive={occupe} onPress={() => releve(r, "valider")} /> : null}
                {["en_attente_validation", "suspendu"].includes(r.statut) ? <BtnCR libelle="Corriger" desactive={occupe} onPress={() => releve(r, "corriger")} /> : null}
                {["en_attente_validation", "valide"].includes(r.statut) ? <BtnCR libelle="Suspendre" desactive={occupe} onPress={() => releve(r, "suspendre")} /> : null}
                {["en_attente_validation", "suspendu", "valide"].includes(r.statut) ? (
                  <BtnCR libelle="Rejeter" ton="danger" desactive={occupe} onPress={() => releve(r, "rejeter")} />
                ) : null}
                {r.statut === "rejete" ? <BtnCR libelle="Reprendre" desactive={occupe} onPress={() => releve(r, "reprendre")} /> : null}
                {r.statut === "valide" && Number(r.montant_final) > 0 ? (
                  <BtnCR libelle={r.virement ? "Payé par virement" : "Payer"} ton="principal" desactive={occupe} onPress={() => releve(r, "payer")} />
                ) : null}
              </View>
            </View>
          </BoiteCR>
        ))
      )}
    </View>
  );
}

/* ─────────────── Paramètres versionnés ─────────────── */

const LIBELLES: Record<string, string> = {
  taux_vue_fcfa: "Rémunération par vue éligible (FCFA)",
  objectif_privilege: "Objectif mensuel — hôtels Privilège",
  objectif_prestige: "Objectif mensuel — hôtels Prestige",
  taux_commission_pct: "Commission de parrainage (%)",
  duree_commission_mois: "Durée des commissions (mois)",
  reduction_bienvenue_pct: "Réduction de bienvenue (%)",
  duree_periode_mois: "Durée d'une période (mois)",
  vue_duree_min_s: "Durée minimale d'une vue (s)",
  vues_par_viewer_par_jour: "Vues rémunérées / personne / vidéo / jour",
  seuil_rafale_par_heure: "Seuil de rafale (vues / heure / IP)",
};

type Parametres = { champs: Record<string, unknown>; historique: ({ id: string; effet_at: string } & Record<string, unknown>)[] };

export function OngletParametres() {
  const q = useCR<Parametres>("/parametres");
  if (!q.data) return <VideCR texte={q.isLoading ? "Chargement…" : "Paramètres indisponibles."} />;
  // Le formulaire repart de la dernière version à chaque rechargement (clé = version).
  return <FormulaireParametres key={q.data.historique[0]?.id ?? "vide"} data={q.data} />;
}

function FormulaireParametres({ data }: { data: Parametres }) {
  const { T } = useT();
  const { occupe, executer, confirmer } = useActionsCR();
  const champs = Object.keys(data.champs);
  const [form, setForm] = useState<Record<string, string>>(() => {
    const dernier = data.historique[0] ?? {};
    return Object.fromEntries(champs.map((k) => [k, String((dernier as Record<string, unknown>)[k] ?? "")]));
  });
  const [effetJour, setEffetJour] = useState("");
  const [effetHeure, setEffetHeure] = useState("");

  const enregistrer = async () => {
    if (!(await confirmer("Nouvelle version", "Enregistrer une nouvelle version des paramètres ? Elle ne s'applique qu'à partir de sa date d'effet (aucun effet rétroactif)."))) return;
    const body: Record<string, unknown> = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)]));
    if (dateValideCR(effetJour)) {
      const heure = /^\d{2}:\d{2}$/.test(effetHeure) ? effetHeure : "00:00";
      body.effet_at = new Date(`${effetJour}T${heure}`).toISOString();
    }
    await executer(() => appelCR("/parametres", "POST", body), "Nouvelle version des paramètres enregistrée.");
  };

  return (
    <View style={{ gap: 12 }}>
      <BoiteCR>
        <View style={{ gap: 12 }}>
          {champs.map((k) => (
            <View key={k} style={{ gap: 4 }}>
              <Text style={stylesCR.nom}><Tr>{LIBELLES[k] || k}</Tr></Text>
              <TextInput
                value={form[k] ?? ""}
                onChangeText={(v) => setForm((f) => ({ ...f, [k]: v.replace(",", ".") }))}
                keyboardType="decimal-pad"
                style={stylesCR.champ}
              />
            </View>
          ))}
          <Text style={stylesCR.nom}><Tr>{"Date d'effet (vide = immédiat)"}</Tr></Text>
          <View style={stylesCR.rang}>
            <ChampDate libelle="Jour" valeur={effetJour} onChange={setEffetJour} />
            <View style={{ flex: 1, minWidth: 100, gap: 4 }}>
              <Text style={stylesCR.petit}><Tr>{"Heure"}</Tr></Text>
              <TextInput
                value={effetHeure}
                onChangeText={(v) => setEffetHeure(v.replace(/[^\d:]/g, "").slice(0, 5))}
                placeholder="HH:MM"
                placeholderTextColor={colors.white50}
                keyboardType="numbers-and-punctuation"
                style={stylesCR.champ}
              />
            </View>
          </View>
          <BtnCR libelle="Enregistrer une nouvelle version" ton="principal" desactive={occupe} onPress={enregistrer} />
        </View>
      </BoiteCR>
      <BoiteCR titre="Historique des versions">
        {data.historique.length === 0 ? (
          <VideCR texte="Aucune version." />
        ) : (
          data.historique.map((h) => (
            <View key={h.id} style={stylesCR.ligne}>
              <Text style={stylesCR.nom}>{T("Effet")} : {new Date(h.effet_at).toLocaleString("fr-FR")}</Text>
              <Text style={stylesCR.detail}>{champs.map((k) => `${k.replace(/_/g, " ")} : ${String(h[k] ?? "—")}`).join(" · ")}</Text>
            </View>
          ))
        )}
      </BoiteCR>
    </View>
  );
}

/* ─────────────── Exports CSV ─────────────── */

const TYPES_EXPORT: [string, string][] = [
  ["createurs", "Créateurs"],
  ["commissions", "Commissions"],
  ["releves", "Relevés de vues"],
  ["parrainages", "Parrainages"],
  ["vues", "Vues (détail)"],
  ["audit", "Journal d'audit"],
  ["contestations", "Contestations"],
  ["propositions", "Hôtels proposés"],
];

export function OngletExports() {
  const { T } = useT();
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const exporter = async (type: string) => {
    setEnCours(type);
    setErreur(null);
    try {
      await apiPartagerFichier(`${API_CR}/export${qs({ type, du: dateOuVide(du), au: dateOuVide(au), statut: statut.trim() })}`, {
        nomFichier: `otelix-createur-${type}-${new Date().toISOString().slice(0, 10)}`,
        mime: "text/csv",
        extension: "csv",
        uti: "public.comma-separated-values-text",
      });
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de l'export."));
    } finally {
      setEnCours(null);
    }
  };

  return (
    <BoiteCR>
      <View style={{ gap: 12 }}>
        <View style={stylesCR.rang}>
          <ChampDate libelle="Du" valeur={du} onChange={setDu} />
          <ChampDate libelle="Au" valeur={au} onChange={setAu} />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={stylesCR.petit}><Tr>{"Statut (optionnel)"}</Tr></Text>
          <TextInput
            value={statut}
            onChangeText={setStatut}
            placeholder={T("ex. payee")}
            placeholderTextColor={colors.white50}
            autoCapitalize="none"
            style={stylesCR.champ}
          />
        </View>
        <View style={stylesCR.rang}>
          {TYPES_EXPORT.map(([k, l]) => (
            <BtnCR key={k} libelle={enCours === k ? "…" : `${T(l)} (CSV)`} desactive={enCours !== null} onPress={() => exporter(k)} />
          ))}
        </View>
        {erreur ? <Text style={stylesCR.erreur}>{erreur}</Text> : null}
        <NoteCR texte="Fichiers CSV séparés par « ; », compatibles Excel. Le téléphone propose ensuite de les partager ou de les enregistrer." />
      </View>
    </BoiteCR>
  );
}
