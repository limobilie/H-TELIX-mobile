import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { api } from "@/lib/api";
import { ouvrirSuperadmin } from "@/lib/espaces";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Nouveau = { id: string; nom: string; code: string; inscritLe: string; nonLu?: boolean };
type DonneesCloche = { count: number; nonLus: number; derniers: Nouveau[] };

const API = "/api/superadmin/createurs/nouveaux";

/**
 * Cloche « Nouveaux créateurs » de la Vue globale — portage de
 * web/components/superadmin/NouveauxCreateursBell.tsx : créateurs inscrits
 * ces 7 derniers jours (même route serveur), rafraîchis toutes les 60 s.
 * La pastille compte les non-lus de cet admin ; « Tout marquer comme lu »
 * est enregistré côté serveur (partagé avec le site).
 */
export function NouveauxCreateursCloche() {
  const { T } = useT();
  const { userId } = useAuth();
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const cle = ["superadmin", "createurs-nouveaux", userId];

  const q = useQuery({
    queryKey: cle,
    enabled: Boolean(userId),
    refetchInterval: 60_000,
    retry: false,
    queryFn: async (): Promise<DonneesCloche> => {
      const j = await api<Partial<DonneesCloche> | null>(API);
      const count = Number(j?.count) || 0;
      return { count, nonLus: Number(j?.nonLus ?? count) || 0, derniers: Array.isArray(j?.derniers) ? j.derniers : [] };
    },
  });

  const marquer = useMutation({
    mutationFn: () => api(API, { method: "POST" }),
    onSuccess: () =>
      qc.setQueryData<DonneesCloche>(cle, (d) => (d ? { ...d, nonLus: 0, derniers: d.derniers.map((c) => ({ ...c, nonLu: false })) } : d)),
  });

  // Erreur (session perdue, double authentification…) : l'écran l'affiche déjà, la cloche se retire.
  if (q.isError) return null;
  const count = q.data?.count ?? 0;
  const nonLus = q.data?.nonLus ?? 0;
  const items = q.data?.derniers ?? [];
  const libelle = count > 0
    ? `${count} ${count > 1 ? T("nouveaux créateurs (7 derniers jours)") : T("nouveau créateur (7 derniers jours)")}`
    : T("Aucun nouveau créateur ces 7 derniers jours");

  const aller = (action: () => void) => { setOuvert(false); action(); };

  return (
    <>
      <Pressable onPress={() => setOuvert(true)} hitSlop={8} accessibilityRole="button"
        accessibilityLabel={nonLus > 0 ? `${nonLus} ${T("non lu(s)")} · ${libelle}` : libelle} style={styles.bouton}>
        <Icon name="notifications" size={21} color={colors.white} />
        {nonLus > 0 ? (
          <View style={styles.pastille}><Text style={styles.pastilleTexte}>{nonLus > 99 ? "99+" : nonLus}</Text></View>
        ) : null}
      </Pressable>

      <Sheet visible={ouvert} onClose={() => setOuvert(false)} title="Créateurs de contenu" subtitle={libelle} icon="notifications">
        <View style={{ gap: 10 }}>
          {nonLus > 0 ? (
            <Button label={marquer.isPending ? "…" : "Tout marquer comme lu"} icon="done-all" variant="secondary"
              loading={marquer.isPending} onPress={() => marquer.mutate()} />
          ) : null}
          {items.map((c) => (
            <Pressable key={c.id} onPress={() => aller(() => router.push(`/pro/superadmin/createur/${c.id}` as never))}
              style={({ pressed }) => [styles.ligne, c.nonLu && styles.ligneNonLue, pressed && { opacity: 0.7 }]}>
              {c.nonLu ? <View style={styles.point} accessibilityLabel={T("Non lu")} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.nom, !c.nonLu && { color: colors.white70, fontFamily: fonts.inter }]} numberOfLines={1}>{c.nom}</Text>
                <Text style={styles.detail} numberOfLines={1}>
                  {c.code} · {T("inscrit le")} {new Date(c.inscritLe).toLocaleDateString("fr-FR")}
                </Text>
              </View>
              <Icon name="chevron-right" size={18} color={colors.white50} />
            </Pressable>
          ))}
          {!items.length ? <Text style={styles.detail}><Tr>{"Aucun nouveau créateur ces 7 derniers jours"}</Tr></Text> : null}
          <Button label="Voir les créateurs" icon="video-library"
            onPress={() => aller(() => ouvrirSuperadmin("/superadmin/createurs?tab=createurs", "Créateurs"))} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  bouton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white08 },
  pastille: {
    position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9,
    backgroundColor: colors.otelixRed, alignItems: "center", justifyContent: "center",
  },
  pastilleTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 10 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.white10 },
  ligneNonLue: { backgroundColor: "rgba(255,255,255,0.04)" },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
});
