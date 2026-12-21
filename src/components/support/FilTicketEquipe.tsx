import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { stylesPro } from "@/components/pro/Commun";
import { Icon } from "@/components/ui/Icon";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import {
  CATEGORIES_SUPPORT,
  changerStatutTicket,
  STATUTS_SUPPORT,
  useActionsSupport,
  useTicketSupport,
  type StatutTicketSupport,
} from "@/hooks/commercial";
import { alerte } from "@/lib/alerte";
import { ApiError } from "@/lib/api";
import { dateHeure } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

// Libellé des rôles de l'équipe — jamais « responsable_commercial » brut (TicketThread du web).
const LIBELLE_EQUIPE: Record<string, string> = { superadmin: "Support OTELIX", responsable_commercial: "Responsable Commercial" };
const ORDRE: StatutTicketSupport[] = ["ouvert", "en_cours", "resolu", "ferme"];

/**
 * Fil d'un ticket vu par l'équipe (components/support/TicketThread du web,
 * viewerRole superadmin / responsable_commercial) : statut modifiable,
 * messages de l'auteur signés de son nom.
 */
export function FilTicketEquipe({ id, role }: { id: string; role: "superadmin" | "responsable_commercial" }) {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const qc = useQueryClient();
  const fil = useTicketSupport(id);
  const { repondre } = useActionsSupport();
  const [reponse, setReponse] = useState("");
  const [statutEnCours, setStatutEnCours] = useState(false);

  if (fil.isLoading) return <Loading />;
  if (fil.isError || !fil.data) return <Message icon="error-outline" title="Ticket introuvable." />;

  const { ticket, messages } = fil.data;
  const auteurNom = (ticket as { auteurNom?: string | null }).auteurNom ?? null;

  const changer = async (statut: StatutTicketSupport) => {
    if (statut === ticket.statut) return;
    setStatutEnCours(true);
    try {
      await changerStatutTicket(ticket.id, statut);
      await qc.invalidateQueries({ queryKey: ["support"] });
    } catch (e) {
      alerte("Modification impossible", e instanceof ApiError && e.status > 0 ? e.message : undefined);
    } finally {
      setStatutEnCours(false);
    }
  };
  const envoyer = () =>
    repondre.mutate(
      { id: ticket.id, message: reponse.trim() },
      { onSuccess: () => setReponse(""), onError: (e) => alerte("Échec de l'envoi.", e instanceof Error ? e.message : undefined) },
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        refreshing={fil.isRefetching}
        onRefresh={() => { fil.refetch(); }}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 6 }}>
            <Text style={styles.sujet}>{ticket.sujet}</Text>
            <Text style={stylesPro.petit}>
              {Tauto(CATEGORIES_SUPPORT.find((c) => c.value === ticket.categorie)?.label ?? ticket.categorie)}
              {auteurNom ? ` · ${auteurNom}` : ""} · {dateHeure(ticket.created_at)}
            </Text>
            <View style={styles.statuts}>
              {ORDRE.map((s) => {
                const m = STATUTS_SUPPORT[s];
                const actif = ticket.statut === s;
                return (
                  <Pressable
                    key={s}
                    disabled={statutEnCours}
                    onPress={() => changer(s)}
                    style={[styles.statut, { borderColor: `${m.couleur}66` }, actif && { backgroundColor: `${m.couleur}33` }, statutEnCours && { opacity: 0.5 }]}
                  >
                    <Text style={[styles.statutTexte, { color: actif ? colors.white : m.couleur }]}>{T(m.libelle)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {messages.length === 0 ? <Text style={[stylesPro.petit, { textAlign: "center" }]}><Tr>{"Aucun message pour le moment."}</Tr></Text> : null}
          </View>
        }
        renderItem={({ item: m }) => {
          const moi = m.auteur_role === role;
          const signature = moi ? T("Vous") : m.auteur_role === "auteur" ? auteurNom ?? T("Auteur") : T(LIBELLE_EQUIPE[m.auteur_role] ?? "Support OTELIX");
          return (
            <View style={[styles.bulle, moi ? styles.moi : styles.autre]}>
              <Text style={styles.texte}>{m.message}</Text>
              <Text style={styles.heure}>{signature} · {dateHeure(m.created_at)}</Text>
            </View>
          );
        }}
      />
      {ticket.statut === "ferme" ? (
        <Text style={[stylesPro.petit, { textAlign: "center", paddingBottom: insets.bottom + 16 }]}><Tr>{"Ce ticket est fermé."}</Tr></Text>
      ) : (
        <View style={[styles.saisie, { paddingBottom: insets.bottom + 10 }]}>
          <TextInput
            value={reponse}
            onChangeText={setReponse}
            placeholder={T("Écrire une réponse…")}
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
  sujet: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  statuts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  statut: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  statutTexte: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  bulle: { maxWidth: "85%", borderRadius: 16, padding: 12, gap: 4 },
  moi: { alignSelf: "flex-end", backgroundColor: colors.otelixRed },
  autre: { alignSelf: "flex-start", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  heure: { color: colors.white70, fontFamily: fonts.inter, fontSize: 10, alignSelf: "flex-end" },
  saisie: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  champ: { flex: 1, maxHeight: 120, backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
  envoyer: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.otelixRed },
});
