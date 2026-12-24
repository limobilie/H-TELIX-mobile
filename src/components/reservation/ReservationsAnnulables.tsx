import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/components/ui/Icon";
import { api, ApiError } from "@/lib/api";
import { dateCourte, fcfa } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** Réponse de GET /api/client/reservations/annulation (web). */
type ReservationAnnulable = {
  id: string;
  hotelNom: string;
  hotelVille: string;
  chambreType: string;
  chambreNumero: string;
  dateArrivee: string;
  dateDepart: string;
  montantTotal: number;
  payeEnLigne: boolean;
  fraisAnnulation: number;
  montantRembourse: number;
  finFenetre: string;
};

type ResultatAnnulation = { payeEnLigne?: boolean; montantRembourse?: number };

/** Même texte que web/lib/reservations/politique-annulation.ts RESUME_POLITIQUE_ANNULATION. */
const POLITIQUE =
  "Annulation selon la durée du séjour (arrivée 14h → départ 12h) : 8 h pour annuler un séjour de 24 h ou plus, 3 h pour un séjour de 12 à 23 h (une nuit), 1 h pour un séjour de 6 à 11 h, aucune annulation pour un séjour de moins de 6 h. En cas d’annulation, 30 % du montant payé sont retenus et 70 % vous sont remboursés.";

function tempsRestant(finIso: string, maintenant: number): string {
  const ms = Math.max(0, new Date(finIso).getTime() - maintenant);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

/**
 * Réservations encore annulables — port de web/components/client/ReservationsAnnulables :
 * temps restant, remboursement prévu, annulation (POST /api/client/reservations/annulation).
 * Ne s'affiche que s'il y en a.
 */
export function ReservationsAnnulables() {
  const { T } = useT();
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const liste = useQuery({
    queryKey: ["client", "annulables", userId],
    enabled: Boolean(userId),
    queryFn: async () =>
      (await api<{ reservations: ReservationAnnulable[] }>("/api/client/reservations/annulation")).reservations ?? [],
  });

  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const annulation = useMutation({
    mutationFn: (id: string) => api<ResultatAnnulation>("/api/client/reservations/annulation", { method: "POST", body: { id } }),
    onSuccess: (r) => {
      setMessage({
        ok: true,
        texte: r.payeEnLigne
          ? `Réservation annulée. Remboursement de ${fcfa(r.montantRembourse ?? 0)} en cours sur votre numéro Mobile Money.`
          : "Réservation annulée.",
      });
      queryClient.invalidateQueries({ queryKey: ["client", "annulables"] });
      queryClient.invalidateQueries({ queryKey: ["client", "stays"] });
    },
    onError: (e) => setMessage({ ok: false, texte: e instanceof ApiError ? e.message : "L'annulation a échoué. Réessayez." }),
  });

  const visibles = (liste.data ?? []).filter((r) => new Date(r.finFenetre).getTime() > maintenant);
  if (visibles.length === 0 && !message) return null;

  const confirmer = (r: ReservationAnnulable) => {
    const detail = r.payeEnLigne
      ? `${fcfa(r.fraisAnnulation)} seront retenus (30 %) et ${fcfa(r.montantRembourse)} vous seront remboursés (70 %).`
      : "Aucun montant n'a été payé en ligne : rien ne sera retenu.";
    alerte(`Annuler votre réservation à ${r.hotelNom} ?`, detail, [
      { text: "Garder", style: "cancel" },
      {
        text: "Annuler la réservation",
        style: "destructive",
        onPress: () => {
          setMessage(null);
          annulation.mutate(r.id);
        },
      },
    ]);
  };

  return (
    <View style={styles.bloc}>
      <View style={styles.entete}>
        <Icon name="event-busy" size={20} color="#FF4D55" />
        <Text style={styles.titre}><Tr>{"Réservations encore annulables"}</Tr></Text>
      </View>

      {message ? <Text style={[styles.message, { color: message.ok ? colors.success : "#FF4D55" }]}>{message.texte}</Text> : null}

      {visibles.map((r) => {
        const enCours = annulation.isPending && annulation.variables === r.id;
        return (
          <View key={r.id} style={styles.carte}>
            <Text style={styles.hotel} numberOfLines={1}>
              {r.hotelNom}
              {r.hotelVille ? ` · ${r.hotelVille}` : ""}
            </Text>
            <Text style={styles.detail}>
              {r.chambreType.replace(/_/g, " ")} · N°{r.chambreNumero} <Tr>· Arrivée le</Tr> {dateCourte(r.dateArrivee)}
            </Text>
            <Text style={styles.delai}>
              <Tr>Annulation possible encore</Tr> {tempsRestant(r.finFenetre, maintenant)}
              {r.payeEnLigne ? ` · ${T("remboursement")} ${fcfa(r.montantRembourse)}` : ""}
            </Text>
            <Pressable
              onPress={() => confirmer(r)}
              disabled={annulation.isPending}
              style={({ pressed }) => [styles.bouton, (pressed || annulation.isPending) && { opacity: 0.6 }]}
              accessibilityRole="button"
            >
              {enCours ? <ActivityIndicator color={colors.white} size="small" /> : <Text style={styles.boutonTexte}><Tr>{"Annuler la réservation"}</Tr></Text>}
            </Pressable>
          </View>
        );
      })}

      <Text style={styles.politique}>{POLITIQUE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { borderRadius: 16, borderWidth: 1, borderColor: "rgba(229,0,10,0.3)", backgroundColor: "#12141F", padding: 14, gap: 10 },
  entete: { flexDirection: "row", alignItems: "center", gap: 8 },
  titre: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14 },
  message: { fontFamily: fonts.inter, fontSize: 13 },
  carte: { borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(0,0,0,0.4)", padding: 12, gap: 4 },
  hotel: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  delai: { color: colors.amber, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  bouton: { marginTop: 8, alignSelf: "flex-start", backgroundColor: colors.otelixRed, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, minWidth: 170, alignItems: "center" },
  boutonTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  politique: { color: "rgba(255,255,255,0.45)", fontFamily: fonts.inter, fontSize: 11, lineHeight: 16 },
});
