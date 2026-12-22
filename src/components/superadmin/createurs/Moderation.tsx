import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { Puces } from "@/components/pro/Commun";
import { useT } from "@/providers/LangProvider";
import { appelCR, BadgeCR, BoiteCR, BtnCR, dateCR, nbCR, NoteCR, stylesCR, useActionsCR, useCR, VideCR } from "./Kit";

import { Tr } from "@/components/ui/Tr";
/* ─────────────── Signalements ─────────────── */

type Signalement = { id: string; created_at: string; type: string; createur: string | null; hotel: string | null; details: unknown; statut: string };

export function OngletSignalements() {
  const { T } = useT();
  const { occupe, executer, demander } = useActionsCR();
  const [statut, setStatut] = useState("ouvert");
  const q = useCR<{ signalements?: Signalement[] }>(`/signalements?statut=${statut}`);
  const lignes = q.data?.signalements;

  const traiter = async (id: string, s: string) => {
    const note = s === "ouvert" ? null : await demander({ titre: "Note de vérification (conservée dans le dossier)", multiligne: true });
    if (s !== "ouvert" && !note) return;
    await executer(() => appelCR("/signalements", "PATCH", { id, statut: s, note }), "Signalement mis à jour.");
  };

  return (
    <View style={{ gap: 12 }}>
      <Puces
        valeur={statut}
        onChange={setStatut}
        options={[
          { cle: "ouvert", libelle: "Ouverts" },
          { cle: "verifie", libelle: "Vérifiés" },
          { cle: "rejete", libelle: "Rejetés" },
          { cle: "tous", libelle: "Tous" },
        ]}
      />
      {!lignes || lignes.length === 0 ? (
        <VideCR texte={!lignes && q.isLoading ? "Chargement…" : "Aucun signalement."} />
      ) : (
        lignes.map((s) => (
          <BoiteCR key={s.id}>
            <View style={{ gap: 4 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>{s.type.replace(/_/g, " ")}</Text>
                <BadgeCR s={s.statut} />
              </View>
              <Text style={stylesCR.detail}>
                {dateCR(s.created_at)} · {T("Créateur")} : {s.createur || "—"} · {T("Hôtel")} : {s.hotel || "—"}
              </Text>
              {s.details ? <Text style={stylesCR.mono}>{JSON.stringify(s.details)}</Text> : null}
              <View style={[stylesCR.rang, { paddingTop: 6 }]}>
                {s.statut === "ouvert" ? (
                  <>
                    <BtnCR libelle="Fraude confirmée" ton="danger" desactive={occupe} onPress={() => traiter(s.id, "verifie")} />
                    <BtnCR libelle="Sans suite" ton="ok" desactive={occupe} onPress={() => traiter(s.id, "rejete")} />
                  </>
                ) : (
                  <BtnCR libelle="Rouvrir" desactive={occupe} onPress={() => traiter(s.id, "ouvert")} />
                )}
              </View>
            </View>
          </BoiteCR>
        ))
      )}
      <NoteCR texte="Aucune sanction automatique : confirmer une fraude n'agit pas seul. Suspendez ensuite le créateur, la vidéo ou le parrainage concerné depuis sa fiche." />
    </View>
  );
}

/* ─────────────── Vues en attente ─────────────── */

type GroupeVues = {
  createurId: string;
  videoId: string;
  createur: string | null;
  video: { video_url: string | null; caption: string | null } | null;
  nb: number;
  ids: string[];
  ipsDistinctes: number;
  jours: string[];
  motifs: Record<string, number>;
};

export function OngletVues() {
  const { T } = useT();
  const { occupe, executer, demander, confirmer } = useActionsCR();
  const q = useCR<{ groupes?: GroupeVues[] }>("/vues");
  const lignes = q.data?.groupes;

  const decider = async (g: GroupeVues, statut: "eligible" | "exclue") => {
    let motif: string | null = null;
    if (statut === "exclue") {
      motif = await demander({ titre: `Motif de l'exclusion de ${g.nb} vue(s) (visible par le créateur)`, multiligne: true });
      if (!motif) return;
    } else if (!(await confirmer("Valider les vues", `Valider ${g.nb} vue(s) comme légitimes ? Elles deviendront rémunérables.`))) return;
    await executer(() => appelCR("/vues", "PATCH", { ids: g.ids, statut, motif }), statut === "eligible" ? "Vues validées." : "Vues exclues.");
  };

  return (
    <View style={{ gap: 12 }}>
      {!lignes || lignes.length === 0 ? (
        <VideCR texte={!lignes && q.isLoading ? "Chargement…" : "Aucune vue en attente de vérification."} />
      ) : (
        lignes.map((g) => (
          <BoiteCR key={`${g.createurId}:${g.videoId}`}>
            <View style={{ gap: 4 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>{g.createur || "—"}</Text>
                <Text style={stylesCR.montant}>{nbCR(g.nb)} {T("vues")}</Text>
              </View>
              {g.video ? (
                <Pressable disabled={!g.video.video_url} onPress={() => g.video?.video_url && Linking.openURL(g.video.video_url)}>
                  <Text style={[stylesCR.detail, { textDecorationLine: "underline" }]} numberOfLines={1}>{g.video.caption || T("Vidéo")}</Text>
                </Pressable>
              ) : null}
              <Text style={stylesCR.detail}>{T("IP distinctes")} : {g.ipsDistinctes} · {T("Jours")} : {g.jours.join(", ")}</Text>
              <Text style={stylesCR.petit}>
                {Object.entries(g.motifs).map(([k, v]) => `${k.replace(/_/g, " ")} (${v})`).join(", ")}
              </Text>
              <View style={[stylesCR.rang, { paddingTop: 6 }]}>
                <BtnCR libelle="Légitimes" ton="ok" desactive={occupe} onPress={() => decider(g, "eligible")} />
                <BtnCR libelle="Exclure" ton="danger" desactive={occupe} onPress={() => decider(g, "exclue")} />
              </View>
            </View>
          </BoiteCR>
        ))
      )}
      <NoteCR texte="Peu d'IP distinctes pour beaucoup de vues = signe de trafic artificiel. Pour une période déjà clôturée, la correction se fait sur le relevé." />
    </View>
  );
}

/* ─────────────── Contestations ─────────────── */

type Contestation = {
  id: string;
  createur: string | null;
  objet_type: string;
  objet_id: string | null;
  created_at: string;
  statut: string;
  message: string;
  reponse: string | null;
};

export function OngletContestations() {
  const { occupe, executer, demander } = useActionsCR();
  const [statut, setStatut] = useState("a_traiter");
  const q = useCR<{ contestations?: Contestation[] }>(`/contestations?statut=${statut}`);
  const lignes = q.data?.contestations;

  const traiter = async (c: Contestation, s: string) => {
    const reponse = s === "en_cours" ? null : await demander({ titre: "Réponse au créateur (visible et notifiée)", multiligne: true });
    if (s !== "en_cours" && !reponse) return;
    await executer(() => appelCR("/contestations", "PATCH", { id: c.id, statut: s, reponse }), "Contestation mise à jour.");
  };

  return (
    <View style={{ gap: 12 }}>
      <Puces
        valeur={statut}
        onChange={setStatut}
        options={[
          { cle: "a_traiter", libelle: "À traiter" },
          { cle: "acceptee", libelle: "Acceptées" },
          { cle: "rejetee", libelle: "Rejetées" },
          { cle: "tous", libelle: "Toutes" },
        ]}
      />
      {!lignes || lignes.length === 0 ? (
        <VideCR texte={!lignes && q.isLoading ? "Chargement…" : "Aucune contestation."} />
      ) : (
        lignes.map((c) => (
          <BoiteCR key={c.id}>
            <View style={{ gap: 6 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>{c.createur || "—"}</Text>
                <BadgeCR s={c.statut} />
              </View>
              <Text style={stylesCR.detail}>
                {c.objet_type}
                {c.objet_id ? ` · ${String(c.objet_id).slice(0, 8)}` : ""} · {dateCR(c.created_at)}
              </Text>
              <Text style={stylesCR.texte}>{c.message}</Text>
              {c.reponse ? <Text style={stylesCR.detail}><Tr>Réponse :</Tr> {c.reponse}</Text> : null}
              {["ouverte", "en_cours"].includes(c.statut) ? (
                <View style={stylesCR.rang}>
                  {c.statut === "ouverte" ? <BtnCR libelle="Prendre en charge" desactive={occupe} onPress={() => traiter(c, "en_cours")} /> : null}
                  <BtnCR libelle="Accepter" ton="ok" desactive={occupe} onPress={() => traiter(c, "acceptee")} />
                  <BtnCR libelle="Rejeter" ton="danger" desactive={occupe} onPress={() => traiter(c, "rejetee")} />
                </View>
              ) : null}
            </View>
          </BoiteCR>
        ))
      )}
      <NoteCR texte="Accepter une contestation ne modifie aucun montant : appliquez la correction (relevé, commission, vues ou parrainage) depuis l'onglet concerné." />
    </View>
  );
}

/* ─────────────── Hôtels proposés (§5.2) ─────────────── */

type Proposition = {
  id: string;
  nom: string;
  ville: string | null;
  pays: string | null;
  createur: string | null;
  created_at: string;
  statut: string;
  adresse: string | null;
  contact_nom: string | null;
  telephone: string | null;
  email: string | null;
  commentaire: string | null;
  motif: string | null;
  hotel_id: string | null;
};

export function OngletPropositions() {
  const { T } = useT();
  const { occupe, executer, demander } = useActionsCR();
  const [statut, setStatut] = useState("a_traiter");
  const q = useCR<{ propositions?: Proposition[] }>(`/propositions?statut=${statut}`);
  const lignes = q.data?.propositions;

  const traiter = async (p: Proposition, s: string) => {
    const body: Record<string, unknown> = { id: p.id, statut: s };
    if (s === "refusee") {
      const motif = await demander({ titre: "Motif du refus (visible par le créateur)", multiligne: true });
      if (!motif) return;
      body.motif = motif;
    }
    if (s === "validee") {
      const h = await demander({
        titre: "Fiche hôtel correspondante",
        message: "Identifiant de la fiche hôtel OTELIX correspondante (laisser vide si la fiche n'existe pas encore).",
        defaut: p.hotel_id || "",
        optionnel: true,
      });
      if (h === null) return;
      if (h.trim()) body.hotelId = h.trim();
    }
    await executer(() => appelCR("/propositions", "PATCH", body), "Proposition mise à jour.");
  };

  return (
    <View style={{ gap: 12 }}>
      <Puces
        valeur={statut}
        onChange={setStatut}
        options={[
          { cle: "a_traiter", libelle: "À traiter" },
          { cle: "validee", libelle: "Validées" },
          { cle: "refusee", libelle: "Refusées" },
          { cle: "tous", libelle: "Toutes" },
        ]}
      />
      {!lignes || lignes.length === 0 ? (
        <VideCR texte={!lignes && q.isLoading ? "Chargement…" : "Aucun établissement proposé."} />
      ) : (
        lignes.map((p) => (
          <BoiteCR key={p.id}>
            <View style={{ gap: 5 }}>
              <View style={stylesCR.entre}>
                <Text style={[stylesCR.nom, { flex: 1 }]}>{p.nom}</Text>
                <BadgeCR s={p.statut} />
              </View>
              <Text style={stylesCR.detail}>
                {[p.ville, p.pays].filter(Boolean).join(", ")} · {T("par")} {p.createur || "—"} · {dateCR(p.created_at)}
              </Text>
              <Text style={stylesCR.detail}>{[p.adresse, p.contact_nom, p.telephone, p.email].filter(Boolean).join(" · ") || T("Aucune coordonnée")}</Text>
              {p.commentaire ? <Text style={stylesCR.texte}>{p.commentaire}</Text> : null}
              {p.motif ? <Text style={stylesCR.detail}>{T("Motif")} : {p.motif}</Text> : null}
              {p.hotel_id ? <Text style={stylesCR.detail}>{T("Fiche rattachée")} : <Text style={stylesCR.mono}>{p.hotel_id}</Text></Text> : null}
              {["proposee", "en_verification"].includes(p.statut) ? (
                <View style={stylesCR.rang}>
                  {p.statut === "proposee" ? <BtnCR libelle="Vérification en cours" desactive={occupe} onPress={() => traiter(p, "en_verification")} /> : null}
                  <BtnCR libelle="Valider" ton="ok" desactive={occupe} onPress={() => traiter(p, "validee")} />
                  <BtnCR libelle="Refuser" ton="danger" desactive={occupe} onPress={() => traiter(p, "refusee")} />
                </View>
              ) : null}
            </View>
          </BoiteCR>
        ))
      )}
      <NoteCR texte="Une proposition ne crée jamais de fiche hôtel : la fiche est créée par le parcours normal d'inscription hôtelière, puis rattachée ici." />
    </View>
  );
}
