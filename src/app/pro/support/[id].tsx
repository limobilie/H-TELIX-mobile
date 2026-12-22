import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, stylesPro } from "@/components/pro/Commun";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { CATEGORIES_SUPPORT, STATUTS_SUPPORT, useActionsSupport, useTicketSupport } from "@/hooks/commercial";
import { alerte } from "@/lib/alerte";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

import { Tr } from "@/components/ui/Tr";
/**
 * Fil d'un ticket d'assistance (components/support/TicketThread du web,
 * vue de l'auteur) : les réponses de l'équipe sont signées « Support OTELIX ».
 */
export default function TicketSupportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const fil = useTicketSupport(id);
  const { repondre } = useActionsSupport();
  const [reponse, setReponse] = useState("");

  if (fil.isLoading) return <Loading />;
  if (fil.isError || !fil.data) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Assistance OTELIX" />
        <Message icon="error-outline" title="Ticket introuvable." text="Ce ticket n'existe plus ou ne vous appartient pas." />
      </View>
    );
  }

  const { ticket, messages } = fil.data;
  const s = STATUTS_SUPPORT[ticket.statut] ?? STATUTS_SUPPORT.ouvert;
  const ferme = ticket.statut === "ferme";
  const envoyer = () =>
    repondre.mutate(
      { id: ticket.id, message: reponse.trim() },
      { onSuccess: () => setReponse(""), onError: (e) => alerte("Envoi impossible", e instanceof Error ? e.message : undefined) },
    );

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScreenHeader title={ticket.sujet} />
      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        refreshing={fil.isRefetching}
        onRefresh={() => { fil.refetch(); }}
        ListHeaderComponent={
          <View style={[stylesPro.ligne, { marginBottom: 6 }]}>
            <Text style={stylesPro.petit}>
              {Tauto(CATEGORIES_SUPPORT.find((c) => c.value === ticket.categorie)?.label ?? ticket.categorie)} · {dateHeure(ticket.created_at)}
            </Text>
            <Pastille libelle={s.libelle} couleur={s.couleur} />
          </View>
        }
        renderItem={({ item: m }) => {
          const moi = m.auteur_role === "auteur";
          return (
            <View style={[styles.bulle, moi ? styles.moi : styles.equipe]}>
              {!moi ? <Text style={styles.auteur}><Tr>Support OTELIX</Tr></Text> : null}
              <Text style={styles.texte}>{m.message}</Text>
              <Text style={styles.heure}>{dateHeure(m.created_at)}</Text>
            </View>
          );
        }}
      />
      {ferme ? (
        <Text style={[stylesPro.petit, { textAlign: "center", paddingBottom: insets.bottom + 16 }]}>{T("Ce ticket est fermé.")}</Text>
      ) : (
        <View style={[styles.saisie, { paddingBottom: insets.bottom + 10 }]}>
          <TextInput
            value={reponse}
            onChangeText={setReponse}
            placeholder={T("Votre message…")}
            placeholderTextColor={colors.white50}
            style={styles.champ}
            multiline
          />
          <Pressable
            onPress={envoyer}
            disabled={!reponse.trim() || repondre.isPending}
            accessibilityLabel={T("Envoyer")}
            style={[styles.envoyer, (!reponse.trim() || repondre.isPending) && { opacity: 0.4 }]}
          >
            <Icon name="send" size={20} />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  bulle: { maxWidth: "85%", borderRadius: 16, padding: 12, gap: 4 },
  moi: { alignSelf: "flex-end", backgroundColor: colors.otelixRedDark },
  equipe: { alignSelf: "flex-start", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  auteur: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 12 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  heure: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, alignSelf: "flex-end" },
  saisie: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  champ: { flex: 1, maxHeight: 120, backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  envoyer: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.otelixRed },
});
