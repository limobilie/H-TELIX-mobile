import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useMesAbonnements } from "@/hooks/queries";
import { useFeedSubscription } from "@/hooks/useFeedSubscription";
import { api } from "@/lib/api";
import { nomVoyageur } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

export type OngletSocial = "abonnements" | "fans";

/** GET /api/client/fans et /api/client/following (web). */
type CompteSocial = {
  id: string;
  username: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  isCertified: boolean;
  followedAt: string;
  isFollowedBack?: boolean;
};

/**
 * Listes « Abonnements » et « Mes Fans » du voyageur connecté — port de
 * web/components/client/SocialListsModal + FansList : voyageurs suivis,
 * établissements suivis, abonnés (avec « S'abonner en retour »).
 */
export function SocialListsSheet({
  visible,
  onglet,
  onOnglet,
  onClose,
}: {
  visible: boolean;
  onglet: OngletSocial;
  onOnglet: (o: OngletSocial) => void;
  onClose: () => void;
}) {
  const { userId } = useAuth();
  const { T } = useT();

  const fans = useQuery({
    queryKey: ["client", "fans", userId],
    enabled: visible && Boolean(userId) && onglet === "fans",
    queryFn: async () => (await api<{ fans: CompteSocial[] }>("/api/client/fans")).fans ?? [],
  });
  const suivis = useQuery({
    queryKey: ["client", "following", userId],
    enabled: visible && Boolean(userId) && onglet === "abonnements",
    queryFn: async () => (await api<{ travelers: CompteSocial[] }>("/api/client/following")).travelers ?? [],
  });
  const lieux = useMesAbonnements(visible && onglet === "abonnements");

  const ouvrir = (href: string) => {
    onClose();
    router.push(href as never);
  };

  const chargement = onglet === "fans" ? fans.isLoading : suivis.isLoading || lieux.isLoading;

  return (
    <Sheet visible={visible} onClose={onClose} title={onglet === "fans" ? "Mes Fans" : "Abonnements"} icon="groups">
      <View style={styles.onglets}>
        {(["abonnements", "fans"] as const).map((o) => (
          <Pressable
            key={o}
            onPress={() => onOnglet(o)}
            style={[styles.onglet, onglet === o && styles.ongletActif]}
            accessibilityRole="tab"
            accessibilityState={{ selected: onglet === o }}
          >
            <Text style={[styles.ongletTexte, onglet === o && { color: colors.white }]}>{T(o === "fans" ? "Fans" : "Abonnements")}</Text>
          </Pressable>
        ))}
      </View>

      {chargement ? (
        <ActivityIndicator color={colors.white} style={{ marginVertical: 24 }} />
      ) : onglet === "fans" ? (
        (fans.data ?? []).length === 0 ? (
          <Text style={styles.vide}>{T("Personne ne vous suit encore. Publiez des vidéos de vos séjours pour gagner des fans !")}</Text>
        ) : (
          <View style={{ gap: 8 }}>
            {(fans.data ?? []).map((f) => (
              <LigneCompte key={f.id} c={f} onPress={() => ouvrir(`/voyageurs/${f.id}`)} suivreEnRetour />
            ))}
          </View>
        )
      ) : (
        <View style={{ gap: 8 }}>
          {(suivis.data ?? []).length === 0 && (lieux.data ?? []).length === 0 ? (
            <Text style={styles.vide}>{T("Vous ne suivez encore personne.")}</Text>
          ) : null}
          {(suivis.data ?? []).length > 0 ? <Text style={styles.section}>{T("Voyageurs")}</Text> : null}
          {(suivis.data ?? []).map((c) => (
            <LigneCompte key={c.id} c={c} onPress={() => ouvrir(`/voyageurs/${c.id}`)} />
          ))}
          {(lieux.data ?? []).length > 0 ? <Text style={styles.section}>{T("Établissements")}</Text> : null}
          {(lieux.data ?? []).map((l) => (
            <Pressable
              key={l.id}
              style={styles.ligne}
              onPress={() => ouvrir(l.partnerId ? `/partenaires/${l.partnerId}` : `/hotels/${l.hotelId}`)}
              accessibilityRole="button"
            >
              <Avatar url={l.logoUrl} initiale={l.nom.charAt(0)} carre />
              <View style={{ flex: 1 }}>
                <Text style={styles.nom} numberOfLines={1}>{l.nom}</Text>
                <Text style={styles.detail} numberOfLines={1}>{[l.ville, l.pays].filter(Boolean).join(", ")}</Text>
              </View>
              <Icon name="chevron-right" size={18} color={colors.white50} />
            </Pressable>
          ))}
        </View>
      )}
    </Sheet>
  );
}

function Avatar({ url, initiale, carre = false }: { url: string | null; initiale: string; carre?: boolean }) {
  return (
    <View style={[styles.avatar, carre && { borderRadius: 10 }]}>
      {/* Avatar : avatar_url / logo uniquement, jamais la couverture (invariant web). */}
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={styles.initiale}>{initiale.toUpperCase()}</Text>}
    </View>
  );
}

function LigneCompte({ c, onPress, suivreEnRetour = false }: { c: CompteSocial; onPress: () => void; suivreEnRetour?: boolean }) {
  // Nom complet affiché (jamais le @username — invariant web), repli Title Case.
  const nom = nomVoyageur(c.fullName) !== "Voyageur" ? nomVoyageur(c.fullName) : nomVoyageur((c.username ?? "").replace(/^@/, ""));
  return (
    <Pressable style={styles.ligne} onPress={onPress} accessibilityRole="button">
      <Avatar url={c.avatarUrl} initiale={nom.charAt(0)} />
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text style={styles.nom} numberOfLines={1}>{nom}</Text>
        {c.isCertified ? <Icon name="verified" size={15} color={colors.verified} /> : null}
      </View>
      {suivreEnRetour ? <BoutonSuivre travelerId={c.id} dejaSuivi={Boolean(c.isFollowedBack)} /> : <Icon name="chevron-right" size={18} color={colors.white50} />}
    </Pressable>
  );
}

function BoutonSuivre({ travelerId, dejaSuivi }: { travelerId: string; dejaSuivi: boolean }) {
  const abonnement = useFeedSubscription({ travelerId });
  // Tant que l'état réel n'est pas relu, on se fie à la liste des fans.
  const suivi = abonnement.charge ? abonnement.isSubscribed : dejaSuivi;
  return (
    <Button
      label={suivi ? "Abonné" : "S'abonner"}
      variant={suivi ? "secondary" : "primary"}
      loading={abonnement.isPending}
      onPress={abonnement.toggle}
      style={{ paddingHorizontal: 12, minHeight: 34 }}
    />
  );
}

const styles = StyleSheet.create({
  onglets: { flexDirection: "row", gap: 8, marginBottom: 12 },
  onglet: { flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: "center", backgroundColor: colors.white08 },
  ongletActif: { backgroundColor: colors.otelixRed },
  ongletTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 13 },
  vide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", marginVertical: 20, lineHeight: 19 },
  section: { color: colors.white50, fontFamily: fonts.interSemiBold, fontSize: 12, textTransform: "uppercase", marginTop: 6 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: colors.card },
  avatar: { width: 42, height: 42, borderRadius: 21, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  initiale: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, flexShrink: 1 },
  detail: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
});
