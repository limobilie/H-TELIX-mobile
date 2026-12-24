import { useT } from "@/providers/LangProvider";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError } from "@/lib/api";
import { dateCourte, nombre, nomVoyageur } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";

/** Réponse de GET /api/miss-we/statistiques. */
interface Fan {
  id: string;
  prenom: string | null;
  nom: string | null;
  username: string | null;
  avatar_url: string | null;
  likes: number;
  dernierLike: string;
}

interface StatsMiss {
  titre: string;
  rang: number | null;
  totalMiss: number;
  totalLikes: number;
  likesVisiteurs: number;
  fans: Fan[];
}

/**
 * Statistiques Miss Wê — port de web/components/miss-we/MissStatistiquesModal :
 * rang parmi toutes les Miss Wê actives selon le total des likes reçus, et
 * personnes qui ont liké ses vidéos. Réservé à la Miss elle-même (le serveur
 * répond 403 aux autres comptes).
 */
export default function MissStatistiquesScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();

  const stats = useQuery({
    queryKey: ["miss-we", "statistiques", userId],
    queryFn: () => api<StatsMiss>("/api/miss-we/statistiques"),
    enabled: Boolean(userId),
    retry: (n, e) => !(e instanceof ApiError && (e.status === 401 || e.status === 403)) && n < 2,
  });

  if (!userId) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mes statistiques" />
        <Message icon="lock" title="Connexion requise" actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }

  if (stats.isLoading) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mes statistiques" />
        <Loading />
      </View>
    );
  }

  if (stats.error || !stats.data) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Mes statistiques" />
        <Message
          icon="insights"
          title="Statistiques indisponibles"
          text={stats.error instanceof Error ? stats.error.message : "Statistiques indisponibles pour le moment."}
          actionLabel="Réessayer"
          onAction={() => { stats.refetch(); }}
        />
      </View>
    );
  }

  const s = stats.data;

  return (
    <View style={styles.page}>
      <ScreenHeader title="Mes statistiques" />
      <FlatList
        data={s.fans}
        keyExtractor={(f) => f.id}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => { stats.refetch(); }} tintColor={colors.otelixRed} />}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            {s.titre ? <Text style={styles.titre}>{s.titre}</Text> : null}
            <View style={styles.tuiles}>
              <View style={[styles.tuile, styles.tuileOr]}>
                <Icon name="emoji-events" size={26} color={colors.hospitalityGold} />
                <Text style={styles.chiffre}>
                  {s.rang ?? "—"}
                  {s.rang != null ? <Text style={styles.suffixe}>{s.rang === 1 ? "re" : "e"}</Text> : null}
                </Text>
                <Text style={styles.legende}>sur {nombre(s.totalMiss)} <Tr>Miss</Tr></Text>
              </View>
              <View style={[styles.tuile, styles.tuileRouge]}>
                <Icon name="favorite" size={26} color={colors.otelixRed} />
                <Text style={styles.chiffre}>{nombre(s.totalLikes)}</Text>
                <Text style={styles.legende}><Tr>{"Likes reçus"}</Tr></Text>
              </View>
            </View>
            <Text style={styles.note}><Tr>{"Classement de toutes les Miss Wê selon le total des likes reçus sur leurs vidéos."}</Tr></Text>
            <View style={styles.sectionTitre}>
              <Icon name="group" size={18} color={colors.otelixRed} />
              <Text style={styles.section}><Tr>{"Ils ont aimé vos vidéos"}</Tr></Text>
              <Text style={styles.sectionCompte}>({s.fans.length})</Text>
            </View>
          </View>
        }
        ListEmptyComponent={<Text style={styles.vide}><Tr>{"Personne n&apos;a encore liké vos vidéos."}</Tr></Text>}
        ListFooterComponent={
          s.likesVisiteurs > 0 ? (
            <Text style={styles.note}>
              + {nombre(s.likesVisiteurs)} {s.likesVisiteurs > 1 ? T("likes de visiteurs non connectés") : T("like d’un visiteur non connecté")}
            </Text>
          ) : undefined
        }
        renderItem={({ item: f }) => {
          // Nom complet (2 mots max, sans @) ; le username ne sert que de repli.
          const nom = f.prenom || f.nom ? nomVoyageur(f.prenom, f.nom) : nomVoyageur(f.username);
          return (
            <Pressable onPress={() => router.push(`/voyageurs/${f.id}`)} style={styles.fan} accessibilityRole="button" accessibilityLabel={nom}>
              <View style={styles.avatar}>
                {f.avatar_url ? (
                  <Image source={{ uri: f.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Text style={styles.initiale}>{nom.charAt(0).toUpperCase()}</Text>
                )}
              </View>
              <Text style={styles.fanNom} numberOfLines={1}>
                {nom}
              </Text>
              <View style={{ alignItems: "flex-end" }}>
                <View style={styles.fanLikes}>
                  <Icon name="favorite" size={14} color={colors.otelixRed} />
                  <Text style={styles.fanLikesTexte}>{nombre(f.likes)}</Text>
                </View>
                <Text style={styles.fanDate}>{dateCourte(f.dernierLike)}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  titre: { color: colors.hospitalityGold, fontFamily: fonts.interSemiBold, fontSize: 14, textAlign: "center" },
  tuiles: { flexDirection: "row", gap: 12 },
  tuile: { flex: 1, alignItems: "center", padding: 16, borderRadius: 18, borderWidth: 1, gap: 2 },
  tuileOr: { backgroundColor: "rgba(201,148,58,0.15)", borderColor: "rgba(201,148,58,0.35)" },
  tuileRouge: { backgroundColor: "rgba(229,0,10,0.15)", borderColor: "rgba(229,0,10,0.35)" },
  chiffre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 30 },
  suffixe: { color: colors.white60, fontSize: 15 },
  legende: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.8 },
  note: { color: colors.white50, fontSize: 12, textAlign: "center", marginTop: 8 },
  sectionTitre: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  sectionCompte: { color: colors.white50, fontSize: 14 },
  vide: { color: colors.white50, fontSize: 14, textAlign: "center", paddingVertical: 24 },
  fan: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white08 },
  avatar: { width: 42, height: 42, borderRadius: 21, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  initiale: { color: colors.white70, fontFamily: fonts.syneBold, fontSize: 15 },
  fanNom: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  fanLikes: { flexDirection: "row", alignItems: "center", gap: 4 },
  fanLikesTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  fanDate: { color: colors.white50, fontSize: 10, marginTop: 2 },
});
