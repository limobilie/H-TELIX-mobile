import { useT } from "@/providers/LangProvider";
import { useMemo, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, ORDRE_CHAMBRE, Pastille, Puces, STATUTS_CHAMBRE, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useActionsMenage, useChambres, useHotelPro, useMenage, type Chambre, type StatutChambre, type TicketMenage } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { dateHeure } from "@/lib/format";
import { colors } from "@/theme";

const STATUTS_TICKET: Record<TicketMenage["statut"], { libelle: string; couleur: string }> = {
  ouvert: { libelle: "Ouvert", couleur: colors.otelixRed },
  en_cours: { libelle: "En cours", couleur: colors.amber },
  resolu: { libelle: "Résolu", couleur: colors.success },
  ferme: { libelle: "Fermé", couleur: colors.white50 },
};

/**
 * Ménage (web/app/admin/menage) : chambres à nettoyer, fin de nettoyage,
 * attribution au personnel en service aujourd'hui, et demandes de ménage
 * des clients. Temps réel.
 */
export default function MenageScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const chambres = useChambres(hotelId);
  const menage = useMenage(hotelId);
  const { terminer, assigner, resoudre } = useActionsMenage(hotelId);
  const [onglet, setOnglet] = useState<"chambres" | "demandes">("chambres");
  const [filtre, setFiltre] = useState<StatutChambre | "tous">("nettoyage");
  const [aAssigner, setAAssigner] = useState<Chambre | null>(null);

  const liste = useMemo(
    () => (chambres.data ?? []).filter((c) => filtre === "tous" || c.statut === filtre),
    [chambres.data, filtre],
  );
  const tickets = menage.data?.tickets ?? [];
  const ouverts = tickets.filter((t) => t.statut === "ouvert" || t.statut === "en_cours").length;
  const numero = (id: string | null) => (chambres.data ?? []).find((c) => c.id === id)?.numero;
  const erreurAction = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

  const entete = (
    <View style={{ gap: 10, marginBottom: 4 }}>
      <Puces
        valeur={onglet}
        onChange={setOnglet}
        options={[
          { cle: "chambres" as const, libelle: "Chambres" },
          { cle: "demandes" as const, libelle: "Demandes clients", nombre: ouverts },
        ]}
      />
      {onglet === "chambres" ? (
        <Puces
          valeur={filtre}
          onChange={setFiltre}
          options={[
            ...ORDRE_CHAMBRE.map((s) => ({ cle: s, libelle: STATUTS_CHAMBRE[s].libelle, nombre: (chambres.data ?? []).filter((c) => c.statut === s).length })),
            { cle: "tous" as const, libelle: "Toutes" },
          ]}
        />
      ) : null}
    </View>
  );

  return (
    <EcranHotel
      titre="Ménage"
      chargement={chargement || (Boolean(hotelId) && (chambres.isLoading || menage.isLoading))}
      hotelId={hotelId}
      erreur={chambres.isError || menage.isError}
      onReessayer={() => { chambres.refetch(); menage.refetch(); }}
    >
      {onglet === "chambres" ? (
        <FlatList
          data={liste}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={chambres.isRefetching}
          onRefresh={() => { chambres.refetch(); menage.refetch(); }}
          ListHeaderComponent={entete}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{filtre === "nettoyage" ? "Aucune chambre à nettoyer." : "Aucune chambre."}</Tr></Text>}
          renderItem={({ item: c }) => {
            const s = STATUTS_CHAMBRE[c.statut] ?? STATUTS_CHAMBRE.libre;
            const enCours = terminer.isPending && terminer.variables?.id === c.id;
            return (
              <View style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}><Tr>{"Chambre"}</Tr> {c.numero}</Text>
                  <Pastille libelle={s.libelle} couleur={s.couleur} />
                </View>
                <Text style={stylesPro.detail}>
                  {c.type.replace(/_/g, " ")}{c.etage !== null ? ` · ${T("étage")} ${c.etage}` : ""}
                </Text>
                {c.statut === "nettoyage" ? (
                  <View style={stylesPro.actions}>
                    <Button
                      label="Nettoyage terminé"
                      icon="check"
                      loading={enCours}
                      onPress={() => terminer.mutate(c, { onError: erreurAction })}
                      style={{ flex: 1 }}
                    />
                    <Button label="Assigner" icon="person-add" variant="secondary" onPress={() => setAAssigner(c)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={menage.isRefetching}
          onRefresh={() => { menage.refetch(); }}
          ListHeaderComponent={entete}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune demande de ménage."}</Tr></Text>}
          renderItem={({ item: t }) => {
            const s = STATUTS_TICKET[t.statut] ?? STATUTS_TICKET.ouvert;
            const lieu = numero(t.chambre_id) ? `Chambre ${numero(t.chambre_id)}` : t.zone ?? "";
            return (
              <View style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{lieu || t.type}</Text>
                  <Pastille libelle={s.libelle} couleur={s.couleur} />
                </View>
                <Text style={stylesPro.detail}>{t.description}</Text>
                {t.notes ? <Text style={stylesPro.petit}>{t.notes}</Text> : null}
                <Text style={stylesPro.petit}>{dateHeure(t.created_at)}</Text>
                {t.statut === "ouvert" || t.statut === "en_cours" ? (
                  <Button
                    label="Marquer comme résolu"
                    icon="check-circle"
                    loading={resoudre.isPending && resoudre.variables === t.id}
                    onPress={() => resoudre.mutate(t.id, { onError: erreurAction })}
                  />
                ) : null}
              </View>
            );
          }}
        />
      )}

      {aAssigner ? (
        <Sheet visible onClose={() => setAAssigner(null)} title={`Nettoyage chambre ${aAssigner.numero}`} subtitle="Personnel en service aujourd'hui" icon="cleaning-services">
          {(menage.data?.enService ?? []).length === 0 ? (
            <Text style={stylesPro.detail}>
              <Tr>{"Aucun employé n'est pointé en service pour le moment. Seul le personnel présent peut recevoir une tâche."}</Tr>
            </Text>
          ) : (
            menage.data!.enService.map((p) => (
              <Choice
                key={p.id}
                brut
                label={`${p.prenom} ${p.nom}`.trim()}
                detail={[p.role, p.departement].filter(Boolean).join(" · ") || undefined}
                icon="person"
                selected={false}
                disabled={assigner.isPending}
                onPress={() =>
                  assigner.mutate(
                    { chambre: aAssigner, personnelId: p.id },
                    {
                      onSuccess: () => { setAAssigner(null); alerte("Tâche assignée", `${p.prenom} a été prévenu(e).`); },
                      onError: erreurAction,
                    },
                  )
                }
              />
            ))
          )}
          {assigner.isPending ? <Text style={stylesPro.petit}><Tr>{"Assignation…"}</Tr></Text> : null}
          <Pressable onPress={() => setAAssigner(null)} style={{ alignSelf: "center", padding: 8 }}>
            <Text style={stylesPro.detail}><Tr>{"Annuler"}</Tr></Text>
          </Pressable>
        </Sheet>
      ) : null}
    </EcranHotel>
  );
}
