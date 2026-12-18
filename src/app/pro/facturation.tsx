import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro, type StatutReservation } from "@/hooks/pro";
import {
  STATUTS_FACTURE,
  encaissee,
  totalFacture,
  useActionsFacturation,
  useFacturation,
  useRecu,
  type Facture,
} from "@/hooks/pro-facturation";
import { alerte } from "@/lib/alerte";
import { dateCourte, fcfa, moisAnnee } from "@/lib/format";
import { MOYENS_LABEL } from "@/lib/recu";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Donnees = NonNullable<ReturnType<typeof useFacturation>["data"]>;
const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

/**
 * Facturation (web/app/admin/facturation) : factures et reçus, charges
 * additionnelles, reçus libres, historique du chiffre encaissé.
 */
export default function FacturationScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const fact = useFacturation(hotelId);
  const [onglet, setOnglet] = useState<"factures" | "historique">("factures");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  const d = fact.data;
  const selection = d?.factures.find((f) => f.id === ouverte) ?? null;

  const onglets = (
    <Puces
      valeur={onglet}
      onChange={setOnglet}
      options={[
        { cle: "factures" as const, libelle: "Factures", nombre: d?.factures.length },
        { cle: "historique" as const, libelle: "Historique" },
      ]}
    />
  );

  return (
    <EcranHotel
      titre="Facturation"
      chargement={chargement || (Boolean(hotelId) && fact.isLoading)}
      hotelId={hotelId}
      erreur={fact.isError}
      onReessayer={() => { fact.refetch(); }}
      droite={
        <Pressable onPress={() => setNouvelle(true)} hitSlop={10} accessibilityLabel={Tauto("Nouvelle facture")} style={styles.rond}>
          <Icon name="add" size={22} />
        </Pressable>
      }
    >
      {d ? (
        onglet === "factures" ? (
          <ListeFactures donnees={d} entete={onglets} bas={insets.bottom} onOuvrir={setOuverte} rafraichit={fact.isRefetching} refetch={() => { fact.refetch(); }} />
        ) : (
          <Historique donnees={d} entete={onglets} bas={insets.bottom} rafraichit={fact.isRefetching} refetch={() => { fact.refetch(); }} />
        )
      ) : null}
      {selection && d ? <FicheFacture facture={selection} donnees={d} hotelId={hotelId} onClose={() => setOuverte(null)} /> : null}
      {nouvelle ? <NouvelleFacture hotelId={hotelId} onClose={() => setNouvelle(false)} /> : null}
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function ListeFactures({ donnees, entete, bas, onOuvrir, rafraichit, refetch }: {
  donnees: Donnees; entete: ReactNode; bas: number; onOuvrir: (id: string) => void; rafraichit: boolean; refetch: () => void;
}) {
  const { Tauto } = useT();
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<"all" | StatutReservation>("all");
  const { factures, charges } = donnees;
  const liste = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return factures.filter(
      (f) =>
        (!q || f.clientNom.toLowerCase().includes(q) || f.facNumero.toLowerCase().includes(q) || f.chambreInfo.toLowerCase().includes(q)) &&
        (filtre === "all" || f.statut === filtre),
    );
  }, [factures, recherche, filtre]);
  const encaisse = factures.filter((f) => encaissee(f.statut)).reduce((s, f) => s + totalFacture(f, charges), 0);
  const nb = (s: StatutReservation) => factures.filter((f) => f.statut === s).length;

  return (
    <FlatList
      data={liste}
      keyExtractor={(f) => `${f.source}-${f.id}`}
      contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: bas + 32 }}
      keyboardShouldPersistTaps="handled"
      refreshing={rafraichit}
      onRefresh={refetch}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {entete}
          <View style={styles.kpis}>
            <Kpi libelle="Revenus encaissés" valeur={fcfa(encaisse)} couleur={colors.success} />
          </View>
          <View style={styles.kpis}>
            <Kpi libelle="Confirmées" valeur={String(nb("confirmee") + nb("check_in"))} />
            <Kpi libelle="En attente" valeur={String(nb("en_attente"))} couleur={nb("en_attente") ? colors.otelixRed : undefined} />
          </View>
          <Field label="Rechercher par client, n° facture…" value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
          <Puces
            valeur={filtre}
            onChange={setFiltre}
            options={[
              { cle: "all" as const, libelle: "Tous statuts" },
              ...(["confirmee", "en_attente", "check_in", "check_out", "terminee"] as StatutReservation[]).map((s) => ({ cle: s, libelle: STATUTS_FACTURE[s].libelle, nombre: nb(s) })),
            ]}
          />
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{factures.length ? "Aucune facture trouvée." : "Aucune réservation enregistrée"}</Tr></Text>}
      renderItem={({ item: f }) => {
        const s = STATUTS_FACTURE[f.statut] ?? STATUTS_FACTURE.confirmee;
        return (
          <Pressable onPress={() => onOuvrir(f.id)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
            <View style={stylesPro.ligne}>
              <Text style={styles.numero}>{f.facNumero}</Text>
              <Pastille libelle={s.libelle} couleur={s.couleur} />
            </View>
            <Text style={stylesPro.titre}>{f.clientNom}</Text>
            <View style={stylesPro.ligne}>
              <Text style={[stylesPro.petit, { flex: 1 }]} numberOfLines={1}>
                {f.source === "libre" ? Tauto("Reçu ponctuel, hors réservation") : f.chambreInfo} · {dateCourte(f.created_at)}
              </Text>
              <Text style={stylesPro.titre}>{fcfa(totalFacture(f, charges))}</Text>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

type Granularite = "jour" | "mois" | "annee";

function Historique({ donnees, entete, bas, rafraichit, refetch }: { donnees: Donnees; entete: ReactNode; bas: number; rafraichit: boolean; refetch: () => void }) {
  const { Tauto } = useT();
  const [gran, setGran] = useState<Granularite>("jour");
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const cle = (iso: string) => (gran === "mois" ? iso.slice(0, 7) : gran === "annee" ? iso.slice(0, 4) : iso.slice(0, 10));
  const lignes = useMemo(() => {
    const acc: Record<string, { cle: string; nb: number; ca: number; attente: number }> = {};
    for (const f of donnees.factures) {
      const k = gran === "mois" ? f.created_at.slice(0, 7) : gran === "annee" ? f.created_at.slice(0, 4) : f.created_at.slice(0, 10);
      acc[k] ??= { cle: k, nb: 0, ca: 0, attente: 0 };
      acc[k].nb++;
      if (encaissee(f.statut)) acc[k].ca += totalFacture(f, donnees.charges);
      if (f.statut === "en_attente") acc[k].attente++;
    }
    return Object.values(acc).sort((a, b) => b.cle.localeCompare(a.cle));
  }, [donnees, gran]);
  const libelle = (k: string) => (gran === "annee" ? k : gran === "mois" ? moisAnnee(`${k}-01`) : dateCourte(k));
  const courant = cle(aujourdhui);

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
        </View>
      }
      ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune donnée"}</Tr></Text>}
      renderItem={({ item: l }) => (
        <View style={[stylesPro.carte, l.cle === courant && { borderColor: colors.otelixRed }]}>
          <View style={stylesPro.ligne}>
            <Text style={stylesPro.titre}>
              {libelle(l.cle)}
              {l.cle === courant ? ` · ${Tauto(gran === "jour" ? "Aujourd'hui" : gran === "mois" ? "Ce mois" : "Cette année")}` : ""}
            </Text>
            <Text style={[stylesPro.titre, { color: colors.success }]}>{fcfa(l.ca)}</Text>
          </View>
          <Text style={stylesPro.petit}>
            {l.nb} {Tauto("facture(s)")}{l.attente ? ` · ${l.attente} ${Tauto("en attente")}` : ""}
          </Text>
        </View>
      )}
    />
  );
}

function FicheFacture({ facture: f, donnees, hotelId, onClose }: { facture: Facture; donnees: Donnees; hotelId: string | null; onClose: () => void }) {
  const { T, Tauto, lang } = useT();
  const { ajouterCharge, supprimerCharge } = useActionsFacturation(hotelId);
  const recu = useRecu();
  const [label, setLabel] = useState("");
  const [montant, setMontant] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const charges = donnees.charges[f.id] ?? [];
  const html = () => recu.construire(f, charges, donnees.hotel, (t) => T(t), lang);
  const s = STATUTS_FACTURE[f.statut] ?? STATUTS_FACTURE.confirmee;
  const duree = f.modeFacturation === "heure" ? `${f.dureeHeures} h` : f.modeFacturation === "mensuel" ? Tauto("Mensuel") : `${f.nb_nuits} ${Tauto(f.nb_nuits > 1 ? "nuits" : "nuit")}`;

  return (
    <Sheet visible onClose={onClose} title={f.facNumero} subtitle={f.clientNom} icon="receipt-long">
      <View style={stylesPro.ligne}>
        <Pastille libelle={s.libelle} couleur={s.couleur} />
        <Text style={stylesPro.petit}>{dateCourte(f.created_at)}</Text>
      </View>
      <View style={stylesPro.carte}>
        <Ligne libelle={f.source === "libre" ? "Prestation" : "Hébergement"} valeur={f.chambreInfo} />
        {f.source !== "libre" ? <Ligne libelle="Séjour" valeur={`${dateCourte(f.date_arrivee)} · ${duree}`} /> : null}
        {f.clientTel ? <Ligne libelle="Téléphone" valeur={f.clientTel} /> : null}
        {f.clientEmail ? <Ligne libelle="Email" valeur={f.clientEmail} /> : null}
        <Ligne libelle="Paiement" valeur={f.moyen_paiement ? Tauto(MOYENS_LABEL[f.moyen_paiement] ?? f.moyen_paiement) : Tauto("Non renseigné")} />
        <Ligne libelle="Montant" valeur={fcfa(f.montant_total)} />
        {charges.length ? <Ligne libelle="Charges" valeur={fcfa(charges.reduce((x, c) => x + c.montant, 0))} /> : null}
        <View style={stylesPro.ligne}>
          <Text style={stylesPro.titre}><Tr>{"Total"}</Tr></Text>
          <Text style={[stylesPro.titre, { color: colors.success }]}>{fcfa(totalFacture(f, donnees.charges))}</Text>
        </View>
      </View>

      {f.source === "reservation" ? (
        <>
          <Text style={stylesPro.section}><Tr>{"Charges"}</Tr></Text>
          {charges.length ? (
            charges.map((c) => (
              <View key={c.id} style={stylesPro.ligne}>
                <Text style={[stylesPro.detail, { flex: 1 }]}>{c.label}</Text>
                <Text style={stylesPro.detail}>{fcfa(c.montant)}</Text>
                <Pressable
                  onPress={() => supprimerCharge.mutate(c.id, { onError: erreur })}
                  disabled={supprimerCharge.isPending}
                  hitSlop={8}
                  accessibilityLabel={Tauto("Retirer cette charge")}
                  style={{ marginLeft: 10 }}
                >
                  <Icon name="delete-outline" size={20} color={colors.otelixRed} />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={stylesPro.petit}><Tr>{"Aucune charge ajoutée"}</Tr></Text>
          )}
          <View style={styles.deux}>
            <View style={{ flex: 3 }}><Field label="Libellé (ex : Électricité)" value={label} onChangeText={setLabel} /></View>
            <View style={{ flex: 2 }}><Field label="Montant (FCFA)" value={montant} onChangeText={setMontant} keyboardType="numeric" /></View>
          </View>
          <Button
            label="Ajouter la charge"
            icon="add"
            variant="secondary"
            loading={ajouterCharge.isPending}
            disabled={!label.trim() || !montant.trim()}
            onPress={() => ajouterCharge.mutate({ reservationId: f.id, label, montant }, { onSuccess: () => { setLabel(""); setMontant(""); }, onError: erreur })}
          />
        </>
      ) : null}

      <Text style={stylesPro.section}><Tr>{"Reçu"}</Tr></Text>
      <View style={styles.deux}>
        <Button label="Imprimer le reçu" icon="print" variant="secondary" loading={recu.imprimer.isPending} onPress={() => recu.imprimer.mutate(html(), { onError: () => {} })} style={{ flex: 1 }} />
        <Button label="Partager (PDF)" icon="share" variant="secondary" loading={recu.partager.isPending} onPress={() => recu.partager.mutate({ html: html(), facNumero: f.facNumero }, { onError: erreur })} style={{ flex: 1 }} />
      </View>
      {email === null ? (
        <Button label="Envoyer par email" icon="email" onPress={() => setEmail(f.clientEmail ?? "")} />
      ) : (
        <>
          <Field label="Adresse email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Text style={stylesPro.petit}>{T("Le reçu {ref} sera envoyé en pièce jointe PDF, identique au reçu imprimable.", { ref: f.facNumero })}</Text>
          <Button
            label="Envoyer"
            icon="send"
            loading={recu.envoyer.isPending}
            disabled={!email.trim()}
            onPress={() =>
              recu.envoyer.mutate(
                { html: html(), email, facture: f, hotelNom: donnees.hotel.nom },
                { onSuccess: () => { alerte("Reçu envoyé par email !"); setEmail(null); }, onError: erreur },
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={stylesPro.ligne}>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
      <Text style={[stylesPro.detail, { flexShrink: 1, textAlign: "right" }]}>{valeur}</Text>
    </View>
  );
}

const VIDE = { clientNom: "", clientTel: "", clientEmail: "", description: "", montant: "", moyenPaiement: "" };

function NouvelleFacture({ hotelId, onClose }: { hotelId: string | null; onClose: () => void }) {
  const { Tauto } = useT();
  const { creerLibre } = useActionsFacturation(hotelId);
  const [f, setF] = useState(VIDE);
  const set = (k: keyof typeof VIDE, v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Sheet visible onClose={onClose} title="Nouvelle facture" subtitle="Reçu ponctuel, hors réservation" icon="receipt-long">
      <Field label="Nom du client" value={f.clientNom} onChangeText={(v) => set("clientNom", v)} placeholder="Ex : Jean Kouassi" />
      <Field label="Téléphone" value={f.clientTel} onChangeText={(v) => set("clientTel", v)} keyboardType="phone-pad" />
      <Field label="Adresse email" value={f.clientEmail} onChangeText={(v) => set("clientEmail", v)} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Description / motif" value={f.description} onChangeText={(v) => set("description", v)} placeholder="Ex : Pénalité annulation tardive" />
      <Field label="Montant (FCFA)" value={f.montant} onChangeText={(v) => set("montant", v)} keyboardType="numeric" />
      <Text style={stylesPro.section}><Tr>{"Moyen de paiement"}</Tr></Text>
      <View style={styles.options}>
        {[["", "Non renseigné"], ...Object.entries(MOYENS_LABEL)].map(([k, l]) => (
          <Pressable key={k || "aucun"} onPress={() => set("moyenPaiement", k)} style={[styles.option, f.moyenPaiement === k && styles.optionActive]}>
            <Text style={[styles.optionTexte, f.moyenPaiement === k && { color: colors.white }]}>{Tauto(l)}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        label="Créer la facture"
        icon="check"
        loading={creerLibre.isPending}
        disabled={!f.clientNom.trim() || !f.description.trim() || !f.montant.trim()}
        onPress={() => creerLibre.mutate(f, { onSuccess: onClose, onError: erreur })}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  numero: { color: colors.amber, fontFamily: fonts.interBold, fontSize: 13, letterSpacing: 0.5 },
  deux: { flexDirection: "row", gap: 10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
