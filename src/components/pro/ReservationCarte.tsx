import { useT } from "@/providers/LangProvider";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { dureeAffichee, type ChambreHotel, type ClientHotel, type ReservationHotel, type StatutReservation } from "@/hooks/pro";
import { alerte } from "@/lib/alerte";
import { dateCourte, fcfa } from "@/lib/format";
import { colors, fonts } from "@/theme";

export const STATUTS_RESA: Record<StatutReservation, { libelle: string; couleur: string }> = {
  en_attente: { libelle: "En attente", couleur: colors.amber },
  confirmee: { libelle: "Confirmée", couleur: colors.success },
  check_in: { libelle: "En séjour", couleur: colors.otelixRed },
  check_out: { libelle: "Parti", couleur: colors.white50 },
  terminee: { libelle: "Terminée", couleur: colors.white50 },
  annulee: { libelle: "Annulée", couleur: colors.white50 },
};

/**
 * Une réservation de l'hôtel avec ses actions rapides, comme le tableau de
 * web/app/admin/reservations : confirmer, check-in, check-out, annuler.
 */
export function ReservationCarte({
  r,
  client,
  chambre,
  enCours,
  onStatut,
}: {
  r: ReservationHotel;
  client?: ClientHotel;
  chambre?: ChambreHotel;
  enCours: boolean;
  onStatut: (statut: StatutReservation) => void;
}) {
  const { T } = useT();
  const s = STATUTS_RESA[r.statut] ?? { libelle: r.statut, couleur: colors.white50 };
  const nom = client ? `${client.prenom ?? ""} ${client.nom ?? ""}`.trim() : "Client";

  const annuler = () =>
    alerte("Annuler la réservation ?", "Le client sera prévenu par email.", [
      { text: "Retour", style: "cancel" },
      { text: "Annuler la réservation", style: "destructive", onPress: () => onStatut("annulee") },
    ]);

  return (
    <View style={styles.carte}>
      <View style={styles.ligne}>
        <Text style={styles.nom} numberOfLines={1}>{nom}</Text>
        <View style={[styles.pastille, { borderColor: s.couleur }]}>
          <Text style={[styles.pastilleTexte, { color: s.couleur }]}><Tr>{s.libelle}</Tr></Text>
        </View>
      </View>
      <Text style={styles.detail}>
        {chambre ? `${T("Ch.")} ${chambre.numero} · ${chambre.type}` : T("Chambre")} · {dureeAffichee(r)}
      </Text>
      <Text style={styles.detail}>
        {dateCourte(r.date_arrivee)}{r.heure_arrivee ? ` ${r.heure_arrivee.slice(0, 5)}` : ""} → {dateCourte(r.date_depart)}
      </Text>
      <View style={styles.ligne}>
        <Text style={styles.montant}>{fcfa(r.montant_total)}</Text>
        <Text style={styles.ref}>#{r.id.slice(0, 8).toUpperCase()}{r.statut_paiement === "paye" ? T(" · Payé") : ""}</Text>
      </View>

      {client?.telephone ? (
        <Pressable onPress={() => Linking.openURL(`tel:${client.telephone}`).catch(() => {})} style={styles.tel} hitSlop={6}>
          <Icon name="phone" size={14} color={colors.white70} />
          <Text style={styles.telTexte}>{client.telephone}</Text>
        </Pressable>
      ) : null}

      <View style={styles.actions}>
        {r.statut === "en_attente" ? (
          <Button label="Confirmer" icon="check" onPress={() => onStatut("confirmee")} loading={enCours} style={{ flex: 1 }} />
        ) : null}
        {r.statut === "confirmee" ? (
          <Button label="Check-in" icon="login" onPress={() => onStatut("check_in")} loading={enCours} style={{ flex: 1 }} />
        ) : null}
        {r.statut === "check_in" ? (
          <Button label="Check-out" icon="logout" onPress={() => onStatut("check_out")} loading={enCours} style={{ flex: 1 }} />
        ) : null}
        {r.statut === "en_attente" || r.statut === "confirmee" ? (
          <Button label="Annuler" variant="secondary" onPress={annuler} disabled={enCours} style={{ flex: 1 }} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 6, borderWidth: 1, borderColor: colors.white10 },
  ligne: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nom: { flex: 1, color: colors.white, fontFamily: fonts.interBold, fontSize: 15 },
  pastille: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  pastilleTexte: { fontFamily: fonts.interMedium, fontSize: 11 },
  detail: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  ref: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  tel: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  telTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
});
