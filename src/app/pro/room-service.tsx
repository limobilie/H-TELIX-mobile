import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { FicheCarte } from "@/components/pro/FicheCarte";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { SUITE_COMMANDE, useActionsRestauration, useHotelPro, useRestauration, type Commande, type Plat, type StatutCommande } from "@/hooks/pro";
import { iconeCarte, useCommanderStaff } from "@/hooks/pro-carte";
import { alerte } from "@/lib/alerte";
import { dateHeure, fcfa } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const STATUTS: Record<StatutCommande, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: colors.amber },
  en_preparation: { libelle: "En préparation", couleur: colors.otelixRed },
  en_livraison: { libelle: "En livraison", couleur: "#3B82F6" },
  livre: { libelle: "Livré", couleur: colors.success },
  annule: { libelle: "Annulé", couleur: colors.white50 },
};
// Commande servie au restaurant : mêmes statuts, libellés de salle (web).
const STATUTS_SALLE: Partial<Record<StatutCommande, string>> = { en_livraison: "Prête à servir", livre: "Servie" };
const ACTION: Partial<Record<StatutCommande, string>> = { en_attente: "Préparer", en_preparation: "En livraison", en_livraison: "Livré" };
const ACTION_SALLE: Partial<Record<StatutCommande, string>> = { en_preparation: "Prête à servir", en_livraison: "Servie" };

type Filtre = StatutCommande | "actives" | "tout";

/**
 * Room service et restaurant (web/app/admin/restauration) : file des
 * commandes avec leur étape suivante, annulation, commande saisie par le
 * personnel, et gestion de la carte (plats, photos, disponibilité).
 */
export default function RoomServiceProScreen() {
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const resto = useRestauration(hotelId);
  const { statut, disponibilite } = useActionsRestauration(hotelId);
  const [onglet, setOnglet] = useState<"commandes" | "carte">("commandes");
  const [filtre, setFiltre] = useState<Filtre>("actives");
  const [fiche, setFiche] = useState<{ plat?: Plat } | null>(null);
  const [commander, setCommander] = useState(false);
  const { T, Tauto } = useT();

  const commandes = useMemo(() => {
    const toutes = resto.data?.commandes ?? [];
    if (filtre === "tout") return toutes;
    if (filtre === "actives") return toutes.filter((c) => c.statut !== "livre" && c.statut !== "annule");
    return toutes.filter((c) => c.statut === filtre);
  }, [resto.data, filtre]);

  const jour = new Date().toISOString().slice(0, 10);
  const caJour = (resto.data?.commandes ?? []).filter((c) => c.created_at.startsWith(jour) && c.statut === "livre").reduce((s, c) => s + c.montant_total, 0);
  const nbActives = (resto.data?.commandes ?? []).filter((c) => c.statut !== "livre" && c.statut !== "annule").length;
  const chambre = (id: string | null) => resto.data?.chambres.find((c) => c.id === id);
  const erreurAction = (e: unknown) => alerte("Action impossible", e instanceof Error ? e.message : undefined);

  const annuler = (c: Commande) =>
    alerte("Annuler la commande ?", undefined, [
      { text: "Retour", style: "cancel" },
      { text: "Annuler la commande", style: "destructive", onPress: () => statut.mutate({ id: c.id, statut: "annule" }, { onError: erreurAction }) },
    ]);

  return (
    <EcranHotel
      titre="Room service"
      chargement={chargement || (Boolean(hotelId) && resto.isLoading)}
      hotelId={hotelId}
      erreur={resto.isError}
      onReessayer={() => { resto.refetch(); }}
      droite={
        <Pressable
          onPress={() => (onglet === "carte" ? setFiche({}) : setCommander(true))}
          hitSlop={10}
          accessibilityLabel={Tauto(onglet === "carte" ? "Ajouter un plat" : "Nouvelle commande")}
          style={styles.rond}
        >
          <Icon name={onglet === "carte" ? "add" : "add-shopping-cart"} size={20} />
        </Pressable>
      }
    >
      {onglet === "commandes" ? (
        <FlatList
          data={commandes}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={resto.isRefetching}
          onRefresh={() => { resto.refetch(); }}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <Puces valeur={onglet} onChange={setOnglet} options={[{ cle: "commandes" as const, libelle: "Commandes", nombre: nbActives }, { cle: "carte" as const, libelle: "Carte" }]} />
              <Puces
                valeur={filtre}
                onChange={setFiltre}
                options={[
                  { cle: "actives" as const, libelle: "En cours" },
                  ...(["en_attente", "en_preparation", "en_livraison", "livre", "annule"] as StatutCommande[]).map((s) => ({ cle: s, libelle: STATUTS[s].libelle })),
                  { cle: "tout" as const, libelle: "Tout" },
                ]}
              />
              <Text style={stylesPro.detail}><Tr>{"Chiffre du jour (livré)"}</Tr> : {fcfa(caJour)}</Text>
            </View>
          }
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucune commande."}</Tr></Text>}
          renderItem={({ item: c }) => {
            const salle = c.lieu_service === "restaurant";
            const s = STATUTS[c.statut] ?? STATUTS.en_attente;
            const suite = SUITE_COMMANDE[c.statut];
            const libelleSuite = (salle && ACTION_SALLE[c.statut]) || ACTION[c.statut];
            const ch = chambre(c.chambre_id);
            const enCours = statut.isPending && statut.variables?.id === c.id;
            return (
              <View style={stylesPro.carte}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>
                    {salle ? <Tr>{"Restaurant"}</Tr> : null}
                    {salle && ch ? " · " : ""}
                    {ch ? `${T("Ch.")} ${ch.numero}` : ""}
                  </Text>
                  <Pastille libelle={(salle && STATUTS_SALLE[c.statut]) || s.libelle} couleur={s.couleur} />
                </View>
                {c.items.map((i, n) => (
                  <Text key={n} style={stylesPro.detail}>{i.quantite} × {i.nom} · {fcfa(i.prix * i.quantite)}</Text>
                ))}
                {c.notes ? <Text style={stylesPro.petit}>« {c.notes} »</Text> : null}
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{fcfa(c.montant_total)}</Text>
                  <Text style={stylesPro.petit}>{dateHeure(c.created_at)}</Text>
                </View>
                {suite || (c.statut !== "livre" && c.statut !== "annule") ? (
                  <View style={stylesPro.actions}>
                    {suite && libelleSuite ? (
                      <Button label={libelleSuite} icon="arrow-forward" loading={enCours} onPress={() => statut.mutate({ id: c.id, statut: suite }, { onError: erreurAction })} style={{ flex: 1 }} />
                    ) : null}
                    <Button label="Annuler" variant="secondary" disabled={enCours} onPress={() => annuler(c)} style={{ flex: 1 }} />
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      ) : (
        <FlatList
          data={resto.data?.plats ?? []}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={resto.isRefetching}
          onRefresh={() => { resto.refetch(); }}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <Puces valeur={onglet} onChange={setOnglet} options={[{ cle: "commandes" as const, libelle: "Commandes", nombre: nbActives }, { cle: "carte" as const, libelle: "Carte" }]} />
              <Text style={stylesPro.petit}><Tr>{"Un plat indisponible n'est plus proposé aux clients."}</Tr></Text>
            </View>
          }
          ListEmptyComponent={
            <View style={{ gap: 12 }}>
              <Text style={stylesPro.vide}><Tr>{"Aucun plat sur la carte."}</Tr></Text>
              <Button label="Ajouter un plat" icon="add" onPress={() => setFiche({})} />
            </View>
          }
          renderItem={({ item: p }) => (
            <Pressable onPress={() => setFiche({ plat: p })} style={({ pressed }) => [stylesPro.carte, styles.rangee, pressed && { opacity: 0.7 }]}>
              {p.photo_url ? (
                <Image source={{ uri: p.photo_url }} style={styles.vignette} contentFit="cover" />
              ) : (
                <View style={[styles.vignette, styles.vignetteVide]}>
                  <Icon name={iconeCarte(p.icon)} size={22} color={colors.white70} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={[stylesPro.titre, !p.disponible && { color: colors.white50 }]}>{p.nom}</Text>
                <Text style={stylesPro.petit}>{Tauto(p.categorie)} · {fcfa(p.prix)}</Text>
              </View>
              <Switch
                value={p.disponible}
                disabled={disponibilite.isPending && disponibilite.variables?.id === p.id}
                onValueChange={() => disponibilite.mutate(p, { onError: erreurAction })}
                trackColor={{ true: colors.success, false: colors.white20 }}
                accessibilityLabel={Tauto(p.disponible ? "Disponible" : "Indisponible")}
              />
            </Pressable>
          )}
        />
      )}
      {fiche ? <FicheCarte type="menu" element={fiche.plat} hotelId={hotelId} onClose={() => setFiche(null)} /> : null}
      {commander && resto.data ? (
        <NouvelleCommande plats={resto.data.plats} chambres={resto.data.chambres} hotelId={hotelId} onClose={() => setCommander(false)} />
      ) : null}
    </EcranHotel>
  );
}

/** Commande saisie par le personnel pour une chambre (formulaire room service du web). */
function NouvelleCommande({ plats, chambres, hotelId, onClose }: {
  plats: Plat[]; chambres: { id: string; numero: string }[]; hotelId: string | null; onClose: () => void;
}) {
  const { T, Tauto } = useT();
  const commanderStaff = useCommanderStaff(hotelId);
  const [chambreId, setChambreId] = useState("");
  const [quantites, setQuantites] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const disponibles = plats.filter((p) => p.disponible);
  const lignes = disponibles.filter((p) => quantites[p.id] > 0).map((p) => ({ nom: p.nom, prix: p.prix, quantite: quantites[p.id] }));
  const total = lignes.reduce((s, l) => s + l.prix * l.quantite, 0);
  const changer = (id: string, delta: number) =>
    setQuantites((q) => ({ ...q, [id]: Math.max(0, (q[id] ?? 0) + delta) }));
  const triees = [...chambres].sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true }));

  return (
    <Sheet visible onClose={onClose} title="Nouvelle commande" icon="room-service">
      <Text style={stylesPro.section}><Tr>{"Chambre"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {triees.map((c) => (
          <Pressable key={c.id} onPress={() => setChambreId(c.id)} style={[styles.option, chambreId === c.id && styles.optionActive]}>
            <Text style={[styles.optionTexte, chambreId === c.id && { color: colors.white }]}>{T("Ch.") + " "} {c.numero}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={stylesPro.section}><Tr>{"Plats"}</Tr></Text>
      {disponibles.length ? (
        disponibles.map((p) => (
          <View key={p.id} style={stylesPro.ligne}>
            <View style={{ flex: 1 }}>
              <Text style={stylesPro.detail}>{p.nom}</Text>
              <Text style={stylesPro.petit}>{fcfa(p.prix)}</Text>
            </View>
            <View style={styles.compteur}>
              <Pressable onPress={() => changer(p.id, -1)} disabled={!quantites[p.id]} hitSlop={8} style={[styles.bouton, !quantites[p.id] && { opacity: 0.4 }]} accessibilityLabel={Tauto("Retirer")}>
                <Icon name="remove" size={18} />
              </Pressable>
              <Text style={styles.quantite}>{quantites[p.id] ?? 0}</Text>
              <Pressable onPress={() => changer(p.id, 1)} hitSlop={8} style={styles.bouton} accessibilityLabel={Tauto("Ajouter")}>
                <Icon name="add" size={18} />
              </Pressable>
            </View>
          </View>
        ))
      ) : (
        <Text style={stylesPro.petit}><Tr>{"Aucun plat disponible sur la carte."}</Tr></Text>
      )}
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Button
        label={`${Tauto("Envoyer la commande")} · ${fcfa(total)}`}
        icon="send"
        loading={commanderStaff.isPending}
        disabled={!chambreId || !lignes.length}
        onPress={() =>
          commanderStaff.mutate(
            { chambreId, lignes, notes },
            { onSuccess: onClose, onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  vignette: { width: 52, height: 52, borderRadius: 12 },
  vignetteVide: { backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  compteur: { flexDirection: "row", alignItems: "center", gap: 10 },
  bouton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  quantite: { color: colors.white, fontFamily: fonts.interBold, fontSize: 16, minWidth: 22, textAlign: "center" },
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
});
