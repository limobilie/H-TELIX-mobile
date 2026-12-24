import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { CATEGORIES_SUPPORT, STATUTS_SUPPORT, useActionsSupport, useTicketsSupport } from "@/hooks/commercial";
import { alerte } from "@/lib/alerte";
import { colors } from "@/theme";

/**
 * Assistance OTELIX (tickets de support) pour les comptes professionnels :
 * hôtel (web/app/admin/support) et commercial (web/app/commercial/parametres).
 */
export default function SupportScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const tickets = useTicketsSupport();
  const [nouveau, setNouveau] = useState(false);

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Assistance OTELIX"
        right={
          <Pressable onPress={() => setNouveau(true)} hitSlop={10} accessibilityLabel={T("Nouveau ticket")} style={styles.rond}>
            <Icon name="add" size={22} />
          </Pressable>
        }
      />
      {tickets.isLoading ? (
        <Loading />
      ) : tickets.isError ? (
        <Message icon="cloud-off" title="Chargement impossible" text="Vérifiez votre connexion." actionLabel="Réessayer" onAction={() => { tickets.refetch(); }} />
      ) : (
        <FlatList
          data={tickets.data ?? []}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          refreshing={tickets.isRefetching}
          onRefresh={() => { tickets.refetch(); }}
          ListHeaderComponent={<Button label="Nouveau ticket" icon="add" onPress={() => setNouveau(true)} />}
          ListEmptyComponent={<Text style={stylesPro.vide}><Tr>{"Aucun ticket pour le moment."}</Tr></Text>}
          renderItem={({ item: t }) => {
            const s = STATUTS_SUPPORT[t.statut] ?? STATUTS_SUPPORT.ouvert;
            return (
              <Pressable onPress={() => router.push(`/pro/support/${t.id}` as never)} style={({ pressed }) => [stylesPro.carte, pressed && { opacity: 0.7 }]}>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.titre}>{t.sujet}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {t.nonLu ? <View style={styles.point} /> : null}
                    <Pastille libelle={s.libelle} couleur={s.couleur} />
                  </View>
                </View>
                {t.dernierMessage ? <Text style={stylesPro.detail} numberOfLines={2}>{t.dernierMessage}</Text> : null}
              </Pressable>
            );
          }}
        />
      )}
      {nouveau ? <NouveauTicket onClose={() => setNouveau(false)} /> : null}
    </View>
  );
}

function NouveauTicket({ onClose }: { onClose: () => void }) {
  const { creer } = useActionsSupport();
  const [sujet, setSujet] = useState("");
  const [categorie, setCategorie] = useState("autre");
  const [message, setMessage] = useState("");
  return (
    <Sheet visible onClose={onClose} title="Nouveau ticket" icon="support-agent">
      <Field label="Sujet" value={sujet} onChangeText={setSujet} />
      {CATEGORIES_SUPPORT.map((c) => (
        <Choice key={c.value} label={c.label} selected={categorie === c.value} onPress={() => setCategorie(c.value)} />
      ))}
      <Field label="Message" value={message} onChangeText={setMessage} multiline />
      <Button
        label="Envoyer"
        icon="send"
        loading={creer.isPending}
        disabled={!sujet.trim() || !message.trim()}
        onPress={() =>
          creer.mutate(
            { sujet: sujet.trim(), categorie, message: message.trim() },
            {
              onSuccess: (r) => { onClose(); router.push(`/pro/support/${r.ticket.id}` as never); },
              onError: (e) => alerte("Échec de la création", e instanceof Error ? e.message : undefined),
            },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.otelixRed },
});
