import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, Text, TextInput, View } from "react-native";
import { Puces } from "@/components/pro/Commun";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { qs } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";
import {
  appelCR,
  BadgeCR,
  BoiteCR,
  BtnCR,
  dateCR,
  demanderVirement,
  fcfaCR,
  moisLongCR,
  nbCR,
  stylesCR,
  useActionsCR,
  useCR,
  VideCR,
} from "./Kit";

export type CreateurLigneCR = {
  profileId: string;
  nom: string | null;
  username: string | null;
  email: string | null;
  telephone: string | null;
  statut: string;
  motifStatut: string | null;
  code: string;
  operateurPaiement: string | null;
  telephonePaiement: string | null;
  banqueNom: string | null;
  beneficiaireNom: string | null;
  inscritLe: string;
  hotelsParraines: number;
  hotelsAbonnes: number;
  commissionsAValider: number;
  commissionsAPayer: number;
  commissionsPayees: number;
  vuesEligiblesMois: number;
  signalementsOuverts: number;
};

const STATUTS = [
  { cle: "", libelle: "Tous les statuts" },
  { cle: "en_attente", libelle: "En attente" },
  { cle: "actif", libelle: "Actifs" },
  { cle: "suspendu", libelle: "Suspendus" },
  { cle: "desactive", libelle: "Désactivés" },
];

/** Nom affiché : nom complet d'abord (règle voyageurs), le nom d'utilisateur sans « @ » en repli. */
export const nomCreateurCR = (nom: string | null | undefined, username: string | null | undefined) =>
  nom?.trim() || username?.replace(/^@/, "") || "—";

/** Onglet « Créateurs » — GET/PATCH /api/superadmin/createurs, paiement des commissions. */
export function OngletCreateurs({ statutInitial }: { statutInitial?: string }) {
  const { T } = useT();
  const { occupe, executer, demander, confirmer } = useActionsCR();
  const [statut, setStatut] = useState(statutInitial && STATUTS.some((s) => s.cle === statutInitial) ? statutInitial : "");
  const [recherche, setRecherche] = useState("");
  const q = useCR<{ createurs?: CreateurLigneCR[] }>(`${qs({ statut, q: recherche.trim() })}`);
  const lignes = q.data?.createurs;

  const agir = async (profileId: string, action: string) => {
    let motif: string | null = null;
    if (action === "suspendre" || action === "desactiver") {
      motif = await demander({ titre: "Motif (visible par le créateur)", multiligne: true });
      if (!motif) return;
    }
    await executer(() => appelCR("", "PATCH", { profileId, action, motif }), "Statut du créateur mis à jour.");
  };

  const payer = async (c: CreateurLigneCR) => {
    if (c.operateurPaiement === "virement") {
      const reference = await demanderVirement(demander, c.commissionsAPayer, {
        rib: c.telephonePaiement,
        banque: c.banqueNom,
        titulaire: c.beneficiaireNom || c.nom,
      });
      if (!reference) return;
      await executer(
        () => appelCR("/paiements", "POST", { kind: "commissions", createurId: c.profileId, mode: "virement", reference }),
        "Commissions marquées payées par virement.",
      );
      return;
    }
    if (!(await confirmer("Payer les commissions", `Envoyer ${fcfaCR(c.commissionsAPayer)} de commissions validées par Mobile Money (Jèko) ?`))) return;
    await executer(() => appelCR("/paiements", "POST", { kind: "commissions", createurId: c.profileId }), "Paiement des commissions initié.");
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={[stylesCR.champ, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
        <Icon name="search" size={18} color={colors.white50} />
        <TextInput
          value={recherche}
          onChangeText={setRecherche}
          placeholder={T("Nom, nom d'utilisateur, e-mail, code…")}
          placeholderTextColor={colors.white50}
          autoCapitalize="none"
          style={{ flex: 1, color: colors.white }}
        />
      </View>
      <Puces valeur={statut} onChange={setStatut} options={STATUTS} />

      {!lignes ? (
        <VideCR texte={q.isLoading ? "Chargement…" : "Aucun créateur."} />
      ) : lignes.length === 0 ? (
        <VideCR texte="Aucun créateur." />
      ) : (
        lignes.map((c) => (
          <BoiteCR key={c.profileId}>
            <Pressable onPress={() => router.push(`/pro/superadmin/createur/${c.profileId}` as never)} style={{ gap: 4 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]} numberOfLines={1}>{nomCreateurCR(c.nom, c.username)}</Text>
                <BadgeCR s={c.statut} />
              </View>
              <Text style={stylesCR.detail} numberOfLines={1}>
                {c.email || c.telephone || ""} · {dateCR(c.inscritLe)}
              </Text>
              {c.motifStatut ? <Text style={stylesCR.petit}>{c.motifStatut}</Text> : null}
            </Pressable>
            <View style={[stylesCR.ligne, { gap: 4 }]}>
              <Text style={stylesCR.detail}>
                {T("Code")} : <Text style={stylesCR.mono}>{c.code}</Text> · {T("Vues éligibles (mois)")} : {nbCR(c.vuesEligiblesMois)}
              </Text>
              <Text style={stylesCR.detail}>
                {T("Hôtels")} : {c.hotelsAbonnes} / {c.hotelsParraines}
                {c.signalementsOuverts > 0 ? <Text style={{ color: colors.error }}>  · {c.signalementsOuverts} ⚠</Text> : null}
              </Text>
              <Text style={stylesCR.detail}>
                {T("À valider")} : {fcfaCR(c.commissionsAValider)} · {T("À payer")} : <Text style={stylesCR.montant}>{fcfaCR(c.commissionsAPayer)}</Text>
              </Text>
              <Text style={stylesCR.petit}>{T("Payées")} : {fcfaCR(c.commissionsPayees)}</Text>
            </View>
            <View style={[stylesCR.rang, { paddingTop: 6 }]}>
              {c.statut === "en_attente" || c.statut === "actif" ? (
                <BtnCR libelle="Suspendre" ton="danger" desactive={occupe} onPress={() => agir(c.profileId, "suspendre")} />
              ) : null}
              {c.statut === "suspendu" || c.statut === "desactive" ? (
                <BtnCR libelle="Réactiver" ton="ok" desactive={occupe} onPress={() => agir(c.profileId, "reactiver")} />
              ) : null}
              {c.statut !== "desactive" ? <BtnCR libelle="Désactiver" desactive={occupe} onPress={() => agir(c.profileId, "desactiver")} /> : null}
              {c.commissionsAPayer > 0 && c.statut === "actif" ? (
                <BtnCR
                  libelle={c.operateurPaiement === "virement" ? "Payé par virement" : "Payer commissions"}
                  ton="principal"
                  desactive={occupe}
                  onPress={() => payer(c)}
                />
              ) : null}
              <BtnCR libelle="Fiche" onPress={() => router.push(`/pro/superadmin/createur/${c.profileId}` as never)} />
            </View>
          </BoiteCR>
        ))
      )}
    </View>
  );
}

/* ── Fiche créateur ─────────────────────────────────────────────── */

type Fiche = {
  createur: {
    statut: string;
    code_parrainage: string;
    created_at: string;
    valide_at: string | null;
    operateur_paiement: string | null;
    telephone_paiement: string | null;
    banque_nom: string | null;
    beneficiaire_nom: string | null;
    profile: { nom: string | null; prenom: string | null; username: string | null } | null;
  };
  mois: {
    mois: string;
    nbPrivilege: number;
    objectifPrivilege: number;
    nbPrestige: number;
    objectifPrestige: number;
    vuesEligibles: number;
    statut: string;
    fige: boolean;
    montantRetenu: number;
  }[];
  videos: {
    id: string;
    videoUrl: string | null;
    title: string | null;
    caption: string | null;
    category: string | null;
    vuesTotales: number;
    vuesEligibles: number;
    vuesExclues: number;
    vuesEnAttente: number;
    createdAt: string;
    remunerationSuspendue: boolean;
    remunerationMotif: string | null;
  }[];
  parrainages: {
    id: string;
    statut: string;
    plan_initial: string | null;
    premier_paiement_at: string | null;
    commission_fin_at: string | null;
    bienvenue_appliquee: boolean;
    motif: string | null;
    hotel: { nom: string | null; ville: string | null } | null;
  }[];
  releves: { id: string; montant_final: number; statut: string; createur_periodes: { libelle: string } | null }[];
  signalements: { id: string; created_at: string; type: string; statut: string }[];
  audit: { id: string; created_at: string; action: string; details: { motif?: string } | null }[];
};

/** Contenu de la fiche (drawer FicheCreateur du web) — GET /api/superadmin/createurs?id=… */
export function FicheCreateurCR({ id }: { id: string }) {
  const { T } = useT();
  const { occupe, executer, demander } = useActionsCR();
  const q = useCR<Fiche>(`?id=${id}`);
  const f = q.data;

  if (q.error) return <Text style={stylesCR.erreur}>{q.error instanceof Error ? q.error.message : T("Erreur")}</Text>;
  if (!f) return <VideCR texte="Chargement…" />;
  const c = f.createur;
  const nom = nomCreateurCR([c.profile?.prenom, c.profile?.nom].filter(Boolean).join(" "), c.profile?.username);

  const video = async (v: Fiche["videos"][number]) => {
    const suspendue = !v.remunerationSuspendue;
    const motif = suspendue ? await demander({ titre: "Motif de suspension de la rémunération de cette vidéo", multiligne: true }) : null;
    if (suspendue && !motif) return;
    await executer(
      () => appelCR("/videos", "PATCH", { videoId: v.id, suspendue, motif }),
      suspendue ? "Rémunération de la vidéo suspendue." : "Rémunération rétablie.",
    );
  };
  const parrainage = async (p: Fiche["parrainages"][number], statut: string) => {
    const motif = await demander({ titre: `Motif du passage en « ${statut.replace(/_/g, " ")} »`, multiligne: true });
    if (!motif) return;
    await executer(() => appelCR("/parrainages", "PATCH", { id: p.id, statut, motif }), "Parrainage mis à jour.");
  };

  return (
    <View style={{ gap: 14 }}>
      <BoiteCR>
        <View style={{ gap: 6 }}>
          <View style={stylesCR.entre}>
            <Text style={[stylesCR.nom, { flex: 1, fontSize: 17 }]}>{nom}</Text>
            <BadgeCR s={c.statut} />
          </View>
          <Text style={stylesCR.detail}>{T("Code")} : <Text style={stylesCR.mono}>{c.code_parrainage}</Text></Text>
          <Text style={stylesCR.detail}>
            {T("Inscrit le")} {dateCR(c.created_at)}
            {c.valide_at ? ` · ${T("validé le")} ${dateCR(c.valide_at)}` : ""}
          </Text>
          <Text style={stylesCR.detail}>
            {T("Paiement")} : {c.operateur_paiement === "virement" ? T("Virement bancaire") : c.operateur_paiement || "—"} · {c.telephone_paiement || "—"}
            {c.banque_nom ? ` (${c.banque_nom})` : ""}
          </Text>
          <Text style={stylesCR.detail}>{T("Bénéficiaire")} : {c.beneficiaire_nom || "—"}</Text>
        </View>
      </BoiteCR>

      <BoiteCR titre="Objectifs mensuels">
        {f.mois.length === 0 ? (
          <VideCR texte="Aucun mois." />
        ) : (
          f.mois.map((m) => (
            <View key={m.mois} style={stylesCR.ligne}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { textTransform: "capitalize" }]}>{moisLongCR(m.mois)}{m.fige ? " 🔒" : ""}</Text>
                <BadgeCR s={m.statut} />
              </View>
              <Text style={stylesCR.detail}>
                {T("Privilège")} {m.nbPrivilege}/{m.objectifPrivilege} · {T("Prestige")} {m.nbPrestige}/{m.objectifPrestige} · {nbCR(m.vuesEligibles)} {T("vues élig.")}
              </Text>
              <Text style={stylesCR.detail}>{T("Retenu")} : {fcfaCR(m.montantRetenu)}</Text>
            </View>
          ))
        )}
      </BoiteCR>

      <BoiteCR titre={`${T("Vidéos")} (${f.videos.length})`}>
        {f.videos.length === 0 ? (
          <VideCR texte="Aucune vidéo." />
        ) : (
          f.videos.map((v) => (
            <View key={v.id} style={stylesCR.ligne}>
              <Pressable disabled={!v.videoUrl} onPress={() => v.videoUrl && Linking.openURL(v.videoUrl)}>
                <Text style={[stylesCR.nom, v.videoUrl ? { textDecorationLine: "underline" } : null]} numberOfLines={2}>
                  {v.title || v.caption || T("Sans titre")}
                  {v.category ? ` · ${v.category}` : ""}
                </Text>
              </Pressable>
              <Text style={stylesCR.detail}>
                {nbCR(v.vuesTotales)} {T("vues")} · {nbCR(v.vuesEligibles)} {T("élig.")} · {nbCR(v.vuesExclues)} {T("excl.")} · {nbCR(v.vuesEnAttente)} {T("en vérif.")} · {dateCR(v.createdAt)}
              </Text>
              {v.remunerationSuspendue ? <Text style={stylesCR.erreur}>{T("Suspendue")} : {v.remunerationMotif}</Text> : null}
              <View style={stylesCR.rang}>
                <BtnCR
                  libelle={v.remunerationSuspendue ? "Rétablir" : "Suspendre rémunération"}
                  ton={v.remunerationSuspendue ? "ok" : "danger"}
                  desactive={occupe}
                  onPress={() => video(v)}
                />
              </View>
            </View>
          ))
        )}
      </BoiteCR>

      <BoiteCR titre={`${T("Hôtels parrainés")} (${f.parrainages.length})`}>
        {f.parrainages.length === 0 ? (
          <VideCR texte="Aucun." />
        ) : (
          f.parrainages.map((p) => (
            <View key={p.id} style={stylesCR.ligne}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>
                  {p.hotel?.nom || T("Hôtel")}
                  {p.hotel?.ville ? ` (${p.hotel.ville})` : ""}
                </Text>
                <BadgeCR s={p.statut} />
              </View>
              <Text style={stylesCR.detail}>
                {T("Formule")} {p.plan_initial || "—"} · {T("1er paiement")} {dateCR(p.premier_paiement_at)} · {T("commissions jusqu'au")} {dateCR(p.commission_fin_at)} ·{" "}
                {T("−% bienvenue")} {p.bienvenue_appliquee ? T("appliqué") : T("non")}
                {p.motif ? ` · ${p.motif}` : ""}
              </Text>
              <View style={stylesCR.rang}>
                {p.statut !== "abonne" && p.premier_paiement_at ? (
                  <BtnCR libelle="Confirmer (vérifié)" ton="ok" desactive={occupe} onPress={() => parrainage(p, "abonne")} />
                ) : null}
                {p.statut !== "fraude_suspectee" ? <BtnCR libelle="Mettre en vérification" desactive={occupe} onPress={() => parrainage(p, "fraude_suspectee")} /> : null}
                {p.statut !== "refuse" ? <BtnCR libelle="Refuser" ton="danger" desactive={occupe} onPress={() => parrainage(p, "refuse")} /> : null}
                {p.statut !== "annule" ? <BtnCR libelle="Annulé" desactive={occupe} onPress={() => parrainage(p, "annule")} /> : null}
                {p.statut !== "rembourse" ? <BtnCR libelle="Remboursé" desactive={occupe} onPress={() => parrainage(p, "rembourse")} /> : null}
              </View>
            </View>
          ))
        )}
      </BoiteCR>

      <BoiteCR titre="Relevés">
        {f.releves.length === 0 ? (
          <VideCR texte="Aucun relevé." />
        ) : (
          f.releves.map((r) => (
            <View key={r.id} style={[stylesCR.ligne, stylesCR.entre]}>
              <Text style={[stylesCR.detail, { flex: 1 }]}>{r.createur_periodes?.libelle ?? "—"}</Text>
              <Text style={stylesCR.montant}>{fcfaCR(r.montant_final)}</Text>
              <BadgeCR s={r.statut} />
            </View>
          ))
        )}
      </BoiteCR>

      <BoiteCR titre="Signalements">
        {f.signalements.length === 0 ? (
          <VideCR texte="Aucun." />
        ) : (
          f.signalements.map((s) => (
            <View key={s.id} style={[stylesCR.ligne, stylesCR.entre]}>
              <Text style={[stylesCR.detail, { flex: 1 }]}>{dateCR(s.created_at)} · {s.type.replace(/_/g, " ")}</Text>
              <BadgeCR s={s.statut} />
            </View>
          ))
        )}
      </BoiteCR>

      <BoiteCR titre="Journal d'audit">
        {f.audit.length === 0 ? (
          <VideCR texte="Aucune entrée." />
        ) : (
          f.audit.map((a) => (
            <Text key={a.id} style={[stylesCR.mono, { paddingVertical: 4 }]}>
              {new Date(a.created_at).toLocaleString("fr-FR")} — {a.action} {a.details?.motif ? `(${a.details.motif})` : ""}
            </Text>
          ))
        )}
      </BoiteCR>
      <Text style={stylesCR.petit}><Tr>{"Tirez vers le bas pour actualiser."}</Tr></Text>
    </View>
  );
}
