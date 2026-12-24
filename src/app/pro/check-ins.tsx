import { useT } from "@/providers/LangProvider";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import {
  MOYENS_PAIEMENT,
  photosDemande,
  useActionsCheckins,
  useChambres,
  useCheckins,
  useHotelPro,
  type DemandeBorne,
  type DossierResa,
} from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { hrefWeb } from "@/lib/espaces";
import { dateCourte, fcfa } from "@/lib/format";
import { colors, fonts } from "@/theme";

type EtatDossier = "a_verifier" | "valide" | "rejete" | "incomplet";
const ETATS_DOSSIER: Record<EtatDossier, { libelle: string; couleur: string }> = {
  a_verifier: { libelle: "À vérifier", couleur: colors.otelixRed },
  valide: { libelle: "Validé", couleur: colors.success },
  rejete: { libelle: "Rejeté", couleur: colors.white50 },
  incomplet: { libelle: "Incomplet", couleur: colors.amber },
};
const ETATS_DEMANDE: Record<DemandeBorne["statut"], { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: colors.otelixRed },
  approuve: { libelle: "Approuvé", couleur: colors.success },
  rejete: { libelle: "Rejeté", couleur: colors.white50 },
};

/** État d'un dossier en ligne (verifStatut du web). */
function etatDossier(d: DossierResa): EtatDossier {
  if (!d.complet) return "incomplet";
  if (d.checkin_verifie === "valide") return "valide";
  if (d.checkin_verifie === "rejete") return "rejete";
  return "a_verifier";
}

function nuitsEntre(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

/**
 * Check-ins (web/app/admin/check-ins), deux sources :
 *  - dossiers d'arrivée des réservations en ligne (pièce d'identité +
 *    visage) à valider ou rejeter — le client est prévenu par email ;
 *  - demandes faites sur la borne de l'hôtel, approuvées en attribuant des
 *    chambres libres et un moyen de paiement.
 * La facture imprimable reste sur la page du site.
 */
export default function CheckinsScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const donnees = useCheckins(hotelId);
  const [source, setSource] = useState<"dossiers" | "borne">("dossiers");
  const [filtreDossier, setFiltreDossier] = useState<EtatDossier | "tous">("a_verifier");
  const [filtreDemande, setFiltreDemande] = useState<DemandeBorne["statut"] | "tous">("en_attente");
  const [dossier, setDossier] = useState<DossierResa | null>(null);
  const [demande, setDemande] = useState<DemandeBorne | null>(null);

  const dossiers = useMemo(
    () => (donnees.data?.dossiers ?? []).filter((d) => filtreDossier === "tous" || etatDossier(d) === filtreDossier),
    [donnees.data, filtreDossier],
  );
  const demandes = useMemo(
    () => (donnees.data?.demandes ?? []).filter((d) => filtreDemande === "tous" || d.statut === filtreDemande),
    [donnees.data, filtreDemande],
  );
  const nbDossiers = (e: EtatDossier) => (donnees.data?.dossiers ?? []).filter((d) => etatDossier(d) === e).length;
  const nbDemandes = (s: DemandeBorne["statut"]) => (donnees.data?.demandes ?? []).filter((d) => d.statut === s).length;

  const entete = (
    <View style={{ gap: 10, marginBottom: 4 }}>
      <Puces
        valeur={source}
        onChange={setSource}
        options={[
          { cle: "dossiers" as const, libelle: "Réservations en ligne", nombre: nbDossiers("a_verifier") },
          { cle: "borne" as const, libelle: "Borne", nombre: nbDemandes("en_attente") },
        ]}
      />
      {source === "dossiers" ? (
        <Puces
          valeur={filtreDossier}
          onChange={setFiltreDossier}
          options={[
            ...(Object.keys(ETATS_DOSSIER) as EtatDossier[]).map((e) => ({ cle: e, libelle: ETATS_DOSSIER[e].libelle, nombre: nbDossiers(e) })),
            { cle: "tous" as const, libelle: "Tous" },
          ]}
        />
      ) : (
        <Puces
          valeur={filtreDemande}
          onChange={setFiltreDemande}
          options={[
            ...(Object.keys(ETATS_DEMANDE) as DemandeBorne["statut"][]).map((s) => ({ cle: s, libelle: ETATS_DEMANDE[s].libelle, nombre: nbDemandes(s) })),
            { cle: "tous" as const, libelle: "Toutes" },
          ]}
        />
      )}
    </View>
  );

  const commun = {
    contentContainerStyle: { padding: 16, gap: 10, paddingBottom: insets.bottom + 32 },
    refreshing: donnees.isRefetching,
    onRefresh: () => { donnees.refetch(); },
    ListHeaderComponent: entete,
  };

  return (
    <EcranHotel
      titre="Check-ins"
      chargement={chargement || (Boolean(hotelId) && donnees.isLoading)}
      hotelId={hotelId}
      erreur={donnees.isError}
      onReessayer={() => { donnees.refetch(); }}
    >
      {source === "dossiers" ? (
        <FlatList
          {...commun}
          data={dossiers}
          keyExtractor={(d) => d.id}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun dossier."}</Tr></Text>}
          renderItem={({ item: d }) => {
            const e = ETATS_DOSSIER[etatDossier(d)];
            return (
              <Pressable onPress={() => setDossier(d)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{`${d.prenom} ${d.nom}`.trim()}</Text>
                  <Pastille libelle={e.libelle} couleur={e.couleur} />
                </View>
                <Text style={stylesPro.detail}>{d.chambre}</Text>
                <Text style={stylesPro.petit}>{dateCourte(d.date_arrivee)} → {dateCourte(d.date_depart)}</Text>
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          {...commun}
          data={demandes}
          keyExtractor={(d) => d.id}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune demande."}</Tr></Text>}
          renderItem={({ item: d }) => {
            const e = ETATS_DEMANDE[d.statut] ?? ETATS_DEMANDE.en_attente;
            return (
              <Pressable onPress={() => setDemande(d)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{`${d.prenom} ${d.nom}`.trim()}</Text>
                  <Pastille libelle={e.libelle} couleur={e.couleur} />
                </View>
                <Text style={stylesPro.detail}>
                  {d.nb_chambres ?? 1} {T("ch. ·") + " "} {d.nb_personnes_par_chambre ?? 1} <Tr>pers./ch.</Tr>
                  {d.date_arrivee ? ` · ${dateCourte(d.date_arrivee)} → ${dateCourte(d.date_depart)}` : ""}
                </Text>
                {d.montant_paye ? <Text style={stylesPro.petit}>{fcfa(d.montant_paye)} · {d.facture_ref}</Text> : null}
              </Pressable>
            );
          }}
        />
      )}

      {dossier ? <FicheDossier dossier={dossier} hotelId={hotelId} onClose={() => setDossier(null)} /> : null}
      {demande ? <FicheDemande demande={demande} hotelId={hotelId} onClose={() => setDemande(null)} /> : null}
    </EcranHotel>
  );
}

/* ───────────── Photos d'identité (agrandissement au toucher) ───────────── */

function Photos({ photos }: { photos: { url: string; libelle: string }[] }) {
  const { T } = useT();
  const [grande, setGrande] = useState<string | null>(null);
  if (!photos.length) return <Text style={stylesPro.detail}><Tr>{"Aucune photo envoyée."}</Tr></Text>;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {photos.map((p) => (
          <Pressable key={p.url} onPress={() => setGrande(p.url)} style={{ gap: 4 }}>
            <Image source={{ uri: p.url }} style={styles.vignette} contentFit="cover" />
            <Text style={stylesPro.petit}><Tr>{p.libelle}</Tr></Text>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={Boolean(grande)} transparent animationType="fade" onRequestClose={() => setGrande(null)}>
        <Pressable style={styles.visionneuse} onPress={() => setGrande(null)} accessibilityLabel={T("Fermer")}>
          {grande ? <Image source={{ uri: grande }} style={{ width: "100%", height: "80%" }} contentFit="contain" /> : null}
          <Icon name="close" size={28} />
        </Pressable>
      </Modal>
    </>
  );
}

function Info({ libelle, valeur }: { libelle: string; valeur: string | null | undefined }) {
  if (!valeur) return null;
  return (
    <View style={stylesPro.ligne}>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
      <Text style={[stylesPro.detail, { flexShrink: 1, textAlign: "right" }]}>{valeur}</Text>
    </View>
  );
}

/* ───────────── Dossier d'une réservation en ligne ───────────── */

function FicheDossier({ dossier: d, hotelId, onClose }: { dossier: DossierResa; hotelId: string | null; onClose: () => void }) {
  const { verifier } = useActionsCheckins(hotelId);
  const [motif, setMotif] = useState("");
  const [rejet, setRejet] = useState(false);
  const etat = etatDossier(d);

  const agir = (action: "valider" | "rejeter") =>
    verifier.mutate(
      { reservationId: d.id, action, motif: motif.trim() || undefined },
      {
        onSuccess: () => { onClose(); alerte(action === "valider" ? "Dossier validé" : "Dossier rejeté", action === "rejeter" ? "Le client a été prévenu par email." : undefined); },
        onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined),
      },
    );

  return (
    <Sheet visible onClose={onClose} title={`${d.prenom} ${d.nom}`.trim()} subtitle={d.chambre} icon="how-to-reg">
      <Pastille libelle={ETATS_DOSSIER[etat].libelle} couleur={ETATS_DOSSIER[etat].couleur} />
      <Info libelle="Séjour" valeur={`${dateCourte(d.date_arrivee)} → ${dateCourte(d.date_depart)}`} />
      <Info libelle="Heure d'arrivée" valeur={d.heure_arrivee?.slice(0, 5)} />
      <Info libelle="Téléphone" valeur={d.telephone} />
      <Info libelle="Email" valeur={d.email} />
      <Info libelle="N° de pièce" valeur={d.cni_numero} />
      <Info libelle="Expiration" valeur={d.cni_expiration ? dateCourte(d.cni_expiration) : null} />
      {d.checkin_rejet_motif ? <Info libelle="Motif du rejet" valeur={d.checkin_rejet_motif} /> : null}
      <Photos photos={d.photos} />

      {etat === "incomplet" ? (
        <Text style={stylesPro.detail}><Tr>{"Le client n'a pas encore envoyé sa pièce d'identité et sa photo de face."}</Tr></Text>
      ) : rejet ? (
        <View style={{ gap: 10 }}>
          <Field label="Motif du rejet (envoyé au client)" value={motif} onChangeText={setMotif} multiline />
          <Button label="Confirmer le rejet" icon="close" loading={verifier.isPending} disabled={!motif.trim()} onPress={() => agir("rejeter")} />
          <Button label="Retour" variant="secondary" onPress={() => setRejet(false)} />
        </View>
      ) : (
        <View style={stylesPro.actions}>
          {etat !== "valide" ? <Button label="Valider" icon="check" loading={verifier.isPending} onPress={() => agir("valider")} style={{ flex: 1 }} /> : null}
          {etat !== "rejete" ? <Button label="Rejeter" variant="secondary" disabled={verifier.isPending} onPress={() => setRejet(true)} style={{ flex: 1 }} /> : null}
        </View>
      )}
    </Sheet>
  );
}

/* ───────────── Demande de la borne ───────────── */

function FicheDemande({ demande: d, hotelId, onClose }: { demande: DemandeBorne; hotelId: string | null; onClose: () => void }) {
  const { T } = useT();
  const { approuver, rejeterDemande } = useActionsCheckins(hotelId);
  const chambres = useChambres(hotelId);
  const [etape, setEtape] = useState<"fiche" | "approuver">("fiche");
  const [choisies, setChoisies] = useState<string[]>([]);
  const [nuits, setNuits] = useState(Math.max(1, nuitsEntre(d.date_arrivee, d.date_depart)));
  const [moyen, setMoyen] = useState(d.moyen_paiement ?? "");
  const [transaction, setTransaction] = useState("");
  const [notes, setNotes] = useState(d.notes_admin ?? "");

  const libres = (chambres.data ?? []).filter((c) => c.statut === "libre");
  const total = libres.filter((c) => choisies.includes(c.id)).reduce((s, c) => s + (c.tarif_nuit ?? 0) * nuits, 0);
  const assignees = (chambres.data ?? []).filter((c) => d.chambres_assignees?.includes(c.id));
  const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);
  const basculer = (id: string) => setChoisies((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  const valider = () =>
    approuver.mutate(
      { demande: d, chambres: libres.filter((c) => choisies.includes(c.id)), nuits, moyenPaiement: moyen, numeroTransaction: transaction.trim(), notes: notes.trim() },
      {
        onSuccess: () => {
          onClose();
          alerte("Check-in approuvé", "La facture est disponible sur la page Check-ins du site.", [
            { text: "Plus tard", style: "cancel" },
            { text: "Voir la facture", onPress: () => router.push(hrefWeb("/admin/check-ins", "Check-ins") as never) },
          ]);
        },
        onError: erreur,
      },
    );

  const rejeter = () =>
    alerte("Rejeter la demande ?", undefined, [
      { text: "Retour", style: "cancel" },
      { text: "Rejeter", style: "destructive", onPress: () => rejeterDemande.mutate({ id: d.id, notes: notes.trim() }, { onSuccess: onClose, onError: erreur }) },
    ]);

  return (
    <Sheet visible onClose={onClose} title={`${d.prenom} ${d.nom}`.trim()} subtitle="Demande faite sur la borne" icon="tablet-android">
      {etape === "fiche" ? (
        <>
          <Pastille libelle={ETATS_DEMANDE[d.statut].libelle} couleur={ETATS_DEMANDE[d.statut].couleur} />
          <Info libelle="Séjour" valeur={d.date_arrivee ? `${dateCourte(d.date_arrivee)} → ${dateCourte(d.date_depart)}` : null} />
          <Info libelle="Chambres demandées" valeur={`${d.nb_chambres ?? 1} · ${d.nb_personnes_par_chambre ?? 1} pers./ch.`} />
          <Info libelle="Téléphone" valeur={d.telephone} />
          <Info libelle="Email" valeur={d.email} />
          <Info libelle="Nationalité" valeur={d.nationalite} />
          <Info libelle="N° de pièce" valeur={d.cni_numero} />
          <Info libelle="Expiration" valeur={d.cni_expiration ? dateCourte(d.cni_expiration) : null} />
          {d.statut === "approuve" ? (
            <>
              <Info libelle="Chambres attribuées" valeur={assignees.map((c) => c.numero).join(", ") || "—"} />
              <Info libelle="Montant payé" valeur={d.montant_paye ? fcfa(d.montant_paye) : null} />
              <Info libelle="Paiement" valeur={MOYENS_PAIEMENT.find((m) => m.id === d.moyen_paiement)?.libelle ?? d.moyen_paiement} />
              <Info libelle="Facture" valeur={d.facture_ref} />
            </>
          ) : null}
          <Info libelle="Notes" valeur={d.notes_admin} />
          <Photos photos={photosDemande(d)} />

          {d.statut === "en_attente" ? (
            <View style={stylesPro.actions}>
              <Button label="Approuver" icon="check" onPress={() => setEtape("approuver")} style={{ flex: 1 }} />
              <Button label="Rejeter" variant="secondary" loading={rejeterDemande.isPending} onPress={rejeter} style={{ flex: 1 }} />
            </View>
          ) : d.statut === "approuve" ? (
            <Button label="Voir la facture" icon="receipt-long" variant="secondary" onPress={() => { onClose(); router.push(hrefWeb("/admin/check-ins", "Check-ins") as never); }} />
          ) : null}
        </>
      ) : (
        <>
          <Text style={stylesPro.section}><Tr>{"Chambres libres"}</Tr></Text>
          {chambres.isLoading ? (
            <Text style={stylesPro.detail}><Tr>{"Chargement…"}</Tr></Text>
          ) : libres.length === 0 ? (
            <Text style={stylesPro.detail}><Tr>{"Aucune chambre libre pour le moment."}</Tr></Text>
          ) : (
            libres.map((c) => (
              <Choice
                key={c.id}
                brut
                label={`Ch. ${c.numero} · ${c.type.replace(/_/g, " ")}`}
                right={c.tarif_nuit ? fcfa(c.tarif_nuit) : undefined}
                detail={c.capacite ? `${c.capacite} pers.` : undefined}
                icon="bed"
                selected={choisies.includes(c.id)}
                onPress={() => basculer(c.id)}
              />
            ))
          )}

          <Text style={stylesPro.section}><Tr>{"Nombre de nuits"}</Tr></Text>
          <View style={styles.compteur}>
            <Pressable onPress={() => setNuits((n) => Math.max(1, n - 1))} style={styles.rond} accessibilityLabel={T("Moins")}><Icon name="remove" size={20} /></Pressable>
            <Text style={styles.nuits}>{nuits}</Text>
            <Pressable onPress={() => setNuits((n) => n + 1)} style={styles.rond} accessibilityLabel={T("Plus")}><Icon name="add" size={20} /></Pressable>
          </View>

          <Text style={stylesPro.section}><Tr>{"Moyen de paiement"}</Tr></Text>
          {MOYENS_PAIEMENT.map((m) => (
            <Choice key={m.id} label={m.libelle} selected={moyen === m.id} onPress={() => setMoyen(m.id)} />
          ))}
          <Field label="N° de transaction (facultatif)" value={transaction} onChangeText={setTransaction} autoCapitalize="characters" />
          <Field label="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline />

          <Text style={styles.total}><Tr>{"Total"}</Tr> : {fcfa(total)}</Text>
          <Button label="Valider le check-in" icon="check" loading={approuver.isPending} disabled={!choisies.length || !moyen} onPress={valider} />
          <Button label="Retour" variant="secondary" onPress={() => setEtape("fiche")} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  vignette: { width: 110, height: 80, borderRadius: 10, backgroundColor: colors.card },
  visionneuse: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", alignItems: "center", justifyContent: "center", gap: 16 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 16 },
  rond: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  nuits: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22, minWidth: 30, textAlign: "center" },
  total: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
});
