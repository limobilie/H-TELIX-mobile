import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  PRIORITES,
  SUITE_TICKET,
  TYPES_PANNE,
  useActionsMaintenance,
  useMaintenance,
  type StatutTicket,
  type TicketMaintenance,
} from "@/hooks/pro-equipe";
import { alerte } from "@/lib/alerte";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS: Record<StatutTicket, { libelle: string; couleur: string }> = {
  ouvert: { libelle: "Ouvert", couleur: colors.otelixRed },
  en_cours: { libelle: "En cours", couleur: colors.amber },
  resolu: { libelle: "Résolu", couleur: colors.success },
  ferme: { libelle: "Fermé", couleur: colors.white50 },
};
const COULEUR_PRIORITE: Record<string, string> = { critique: "#EF4444", haute: "#F87171", moyenne: colors.otelixRed, basse: colors.white50 };

type Donnees = NonNullable<ReturnType<typeof useMaintenance>["data"]>;

/**
 * Maintenance (web/app/admin/maintenance) : tickets de panne, avancement,
 * technicien en service, création d'un ticket. Une chambre signalée passe
 * en maintenance et redevient libre quand le ticket est résolu.
 */
export default function MaintenanceScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const maint = useMaintenance(hotelId);
  const { modifier } = useActionsMaintenance(hotelId);
  const [filtre, setFiltre] = useState<StatutTicket | "actifs" | "tous">("actifs");
  const [edition, setEdition] = useState<TicketMaintenance | null>(null);
  const [creation, setCreation] = useState(false);

  const tickets = useMemo(() => {
    const t = maint.data?.tickets ?? [];
    if (filtre === "tous") return t;
    if (filtre === "actifs") return t.filter((x) => x.statut === "ouvert" || x.statut === "en_cours");
    return t.filter((x) => x.statut === filtre);
  }, [maint.data, filtre]);
  const nb = (s: StatutTicket) => (maint.data?.tickets ?? []).filter((t) => t.statut === s).length;
  const lieu = (t: TicketMaintenance) => {
    const ch = maint.data?.chambres.find((c) => c.id === t.chambre_id);
    return ch ? `Chambre ${ch.numero}` : t.zone ?? "Zone commune";
  };
  const erreur = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

  return (
    <EcranHotel
      titre="Maintenance"
      chargement={chargement || (Boolean(hotelId) && maint.isLoading)}
      hotelId={hotelId}
      erreur={maint.isError}
      onReessayer={() => { maint.refetch(); }}
      droite={
        <Pressable onPress={() => setCreation(true)} hitSlop={10} accessibilityLabel={T("Signaler une panne")} style={styles.rond}>
          <Icon name="add" size={22} />
        </Pressable>
      }
    >
      <FlatList
        data={tickets}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
        refreshing={maint.isRefetching}
        onRefresh={() => { maint.refetch(); }}
        ListHeaderComponent={
          <Puces
            valeur={filtre}
            onChange={setFiltre}
            options={[
              { cle: "actifs" as const, libelle: "Actifs", nombre: nb("ouvert") + nb("en_cours") },
              ...(Object.keys(STATUTS) as StatutTicket[]).map((s) => ({ cle: s, libelle: STATUTS[s].libelle, nombre: nb(s) })),
              { cle: "tous" as const, libelle: "Tous" },
            ]}
          />
        }
        ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun ticket."}</Tr></Text>}
        renderItem={({ item: t }) => {
          const s = STATUTS[t.statut] ?? STATUTS.ouvert;
          const suite = SUITE_TICKET[t.statut];
          const enCours = modifier.isPending && modifier.variables?.ticket.id === t.id;
          return (
            <Pressable onPress={() => setEdition(t)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
              <View style={stylesPro.ligne}>
                <Text style={stylesPro.titre}>{t.type} · {lieu(t)}</Text>
                <Pastille libelle={s.libelle} couleur={s.couleur} />
              </View>
              <Text style={stylesPro.detail}>{t.description}</Text>
              <View style={stylesPro.ligne}>
                <Text style={[stylesPro.petit, { color: COULEUR_PRIORITE[t.priorite] ?? colors.white50 }]}>
                  <Tr>{"Priorité"}</Tr> {t.priorite}
                </Text>
                <Text style={stylesPro.petit}>{dateHeure(t.created_at)}</Text>
              </View>
              {t.technicien_nom ? <Text style={stylesPro.petit}><Tr>{"Technicien"}</Tr> : {t.technicien_nom}</Text> : null}
              {suite ? (
                <Button
                  label={`Passer à : ${STATUTS[suite].libelle}`}
                  icon="arrow-forward"
                  variant="secondary"
                  loading={enCours}
                  onPress={() => modifier.mutate({ ticket: t, statut: suite }, { onError: erreur })}
                />
              ) : null}
            </Pressable>
          );
        }}
      />

      {edition && maint.data ? <EditionTicket ticket={edition} donnees={maint.data} hotelId={hotelId} onClose={() => setEdition(null)} /> : null}
      {creation && maint.data ? <NouveauTicket donnees={maint.data} hotelId={hotelId} onClose={() => setCreation(false)} /> : null}
    </EcranHotel>
  );
}

/** Choix parmi des puces sur plusieurs lignes. */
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

function Techniciens({ donnees, valeur, onChange }: { donnees: Donnees; valeur: string; onChange: (v: string) => void }) {
  return (
    <>
      <Field label="Technicien (facultatif)" value={valeur} onChangeText={onChange} />
      {donnees.techniciens.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {donnees.techniciens.map((p) => {
            const nom = `${p.prenom} ${p.nom}`.trim();
            return (
              <Pressable key={p.id} onPress={() => onChange(nom)} style={[styles.option, valeur === nom && styles.optionActive]}>
                <Text style={[styles.optionTexte, valeur === nom && { color: colors.white }]}>{nom}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Text style={stylesPro.petit}><Tr>{"Aucun technicien pointé en service pour le moment."}</Tr></Text>
      )}
    </>
  );
}

function EditionTicket({ ticket, donnees, hotelId, onClose }: { ticket: TicketMaintenance; donnees: Donnees; hotelId: string | null; onClose: () => void }) {
  const { modifier } = useActionsMaintenance(hotelId);
  const [statut, setStatut] = useState<StatutTicket>(ticket.statut);
  const [notes, setNotes] = useState(ticket.notes ?? "");
  const [technicien, setTechnicien] = useState(ticket.technicien_nom ?? "");
  return (
    <Sheet visible onClose={onClose} title="Modifier le ticket" subtitle={`${ticket.type} · ${ticket.description.slice(0, 60)}`} icon="build">
      <Text style={stylesPro.section}><Tr>{"Statut"}</Tr></Text>
      <Options valeurs={Object.keys(STATUTS)} valeur={statut} onChange={(v) => setStatut(v as StatutTicket)} libelle={(v) => STATUTS[v as StatutTicket].libelle} />
      {ticket.chambre_id && (statut === "resolu" || statut === "ferme") ? (
        <Text style={stylesPro.petit}><Tr>{"La chambre redeviendra libre."}</Tr></Text>
      ) : null}
      <Techniciens donnees={donnees} valeur={technicien} onChange={setTechnicien} />
      <Field label="Notes (facultatif)" value={notes} onChangeText={setNotes} multiline />
      <Button
        label="Enregistrer"
        icon="check"
        loading={modifier.isPending}
        onPress={() =>
          modifier.mutate(
            { ticket, statut, notes, technicien },
            { onSuccess: onClose, onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
          )
        }
      />
    </Sheet>
  );
}

function NouveauTicket({ donnees, hotelId, onClose }: { donnees: Donnees; hotelId: string | null; onClose: () => void }) {
  const { T } = useT();
  const { creer } = useActionsMaintenance(hotelId);
  const [type, setType] = useState(TYPES_PANNE[0]);
  const [priorite, setPriorite] = useState("moyenne");
  const [chambreId, setChambreId] = useState<string>("");
  const [zone, setZone] = useState("");
  const [description, setDescription] = useState("");
  const [technicien, setTechnicien] = useState("");
  return (
    <Sheet visible onClose={onClose} title="Signaler une panne" icon="build">
      <Text style={stylesPro.section}><Tr>{"Type de panne"}</Tr></Text>
      <Options valeurs={TYPES_PANNE} valeur={type} onChange={setType} />
      <Text style={stylesPro.section}><Tr>{"Priorité"}</Tr></Text>
      <Options valeurs={PRIORITES} valeur={priorite} onChange={setPriorite} libelle={(v) => v.charAt(0).toUpperCase() + v.slice(1)} />
      <Text style={stylesPro.section}><Tr>{"Lieu"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Pressable onPress={() => setChambreId("")} style={[styles.option, chambreId === "" && styles.optionActive]}>
          <Text style={[styles.optionTexte, chambreId === "" && { color: colors.white }]}><Tr>{"Zone commune"}</Tr></Text>
        </Pressable>
        {donnees.chambres.map((c) => (
          <Pressable key={c.id} onPress={() => setChambreId(c.id)} style={[styles.option, chambreId === c.id && styles.optionActive]}>
            <Text style={[styles.optionTexte, chambreId === c.id && { color: colors.white }]}>{T("Ch.") + " "} {c.numero}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {chambreId ? (
        <Text style={stylesPro.petit}><Tr>{"La chambre passera en maintenance (plus réservable) jusqu'à la résolution."}</Tr></Text>
      ) : (
        <Field label="Zone (ex. piscine, hall)" value={zone} onChangeText={setZone} />
      )}
      <Field label="Description" value={description} onChangeText={setDescription} multiline />
      <Techniciens donnees={donnees} valeur={technicien} onChange={setTechnicien} />
      <Button
        label="Créer le ticket"
        icon="add"
        loading={creer.isPending}
        disabled={!description.trim()}
        onPress={() =>
          creer.mutate(
            { type, priorite, chambreId: chambreId || null, zone, description, technicien },
            { onSuccess: onClose, onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
