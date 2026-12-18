import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { api, ApiError } from "@/lib/api";
import { dateCourte } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

export type OptionDemande = { id: string; label: string };

type Proposition = { id: string; nom: string; ville: string; statut: string; motif: string | null; created_at: string };
type Contestation = { id: string; objet_type: string; message: string; statut: string; reponse: string | null; created_at: string };

/** Mêmes libellés que web/components/createur/CreateurDemandes.tsx. */
const STATUTS: Record<string, string> = {
  proposee: "Envoyée",
  en_verification: "En vérification",
  validee: "Validée",
  refusee: "Refusée",
  ouverte: "Envoyée",
  en_cours: "En cours d'examen",
  acceptee: "Acceptée",
  rejetee: "Rejetée",
};
const OBJETS: [string, string][] = [
  ["releve", "Un relevé de rémunération"],
  ["commission", "Une commission"],
  ["vues", "Le décompte de mes vues"],
  ["parrainage", "Un parrainage d'hôtel"],
  ["autre", "Autre"],
];

const HOTEL_VIDE = { nom: "", ville: "", pays: "", adresse: "", contactNom: "", telephone: "", email: "", commentaire: "" };

/**
 * Demandes du créateur à OTELIX — port de web/components/createur/CreateurDemandes :
 *  - signaler un hôtel pas encore référencé (cahier §5.2, /api/createur/propositions) ;
 *  - contester un relevé, une commission, des vues ou un parrainage (§3.4, /api/createur/contestations).
 */
export function CreateurDemandes({
  releves,
  commissions,
  parrainages,
}: {
  releves: OptionDemande[];
  commissions: OptionDemande[];
  parrainages: OptionDemande[];
}) {
  const { userId } = useAuth();
  const { T } = useT();
  const queryClient = useQueryClient();
  const [ouvert, setOuvert] = useState<"hotel" | "contest" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [h, setH] = useState(HOTEL_VIDE);
  const [c, setC] = useState({ objetType: "releve", objetId: "", message: "" });

  const propositions = useQuery({
    queryKey: ["createur", "propositions", userId],
    enabled: Boolean(userId),
    queryFn: async () => (await api<{ propositions: Proposition[] }>("/api/createur/propositions")).propositions ?? [],
  });
  const contestations = useQuery({
    queryKey: ["createur", "contestations", userId],
    enabled: Boolean(userId),
    queryFn: async () => (await api<{ contestations: Contestation[] }>("/api/createur/contestations")).contestations ?? [],
  });

  const envoi = useMutation({
    mutationFn: ({ url, body }: { url: string; body: unknown; ok: string }) => api(url, { method: "POST", body }),
    onSuccess: (_r, v) => {
      setMessage({ ok: true, texte: v.ok });
      setOuvert(null);
      if (v.url.endsWith("propositions")) setH(HOTEL_VIDE);
      else setC({ objetType: "releve", objetId: "", message: "" });
      queryClient.invalidateQueries({ queryKey: ["createur"] });
    },
    onError: (e) => setMessage({ ok: false, texte: e instanceof ApiError ? e.message : "Erreur" }),
  });

  const objets = c.objetType === "releve" ? releves : c.objetType === "commission" ? commissions : c.objetType === "parrainage" ? parrainages : [];
  const hotelValide = h.nom.trim().length > 0 && h.ville.trim().length > 0;
  const contestValide = c.message.trim().length >= 10;

  return (
    <View style={styles.bloc}>
      <View style={styles.entete}>
        <Icon name="support-agent" size={20} color="#FF4D55" />
        <Text style={styles.titre}>{T("Mes demandes à OTELIX")}</Text>
      </View>
      {message ? <Text style={[styles.message, { color: message.ok ? "#6ee7b7" : "#fca5a5" }]}>{T(message.texte)}</Text> : null}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Signaler un hôtel" icon="add-business" variant="secondary" onPress={() => { setMessage(null); setOuvert("hotel"); }} style={{ flex: 1 }} />
        <Button label="Contester" icon="gavel" variant="secondary" onPress={() => { setMessage(null); setOuvert("contest"); }} style={{ flex: 1 }} />
      </View>

      {(propositions.data ?? []).map((p) => (
        <View key={p.id} style={styles.ligne}>
          <Text style={styles.texte}>
            <Text style={styles.muted}>{T("Hôtel signalé")} · </Text>
            {p.nom} ({p.ville}) · <Text style={styles.fort}>{T(STATUTS[p.statut] ?? p.statut)}</Text>
          </Text>
          {p.motif ? <Text style={styles.muted}>{p.motif}</Text> : null}
        </View>
      ))}
      {(contestations.data ?? []).map((x) => (
        <View key={x.id} style={styles.ligne}>
          <Text style={styles.muted}>
            {T("Contestation")} · {dateCourte(x.created_at)} · <Text style={styles.fort}>{T(STATUTS[x.statut] ?? x.statut)}</Text>
          </Text>
          <Text style={styles.texte} numberOfLines={2}>{x.message}</Text>
          {x.reponse ? <Text style={styles.reponse}>{T("Réponse OTELIX")} : {x.reponse}</Text> : null}
        </View>
      ))}

      <Sheet visible={ouvert === "hotel"} onClose={() => setOuvert(null)} title="Signaler un hôtel non référencé" icon="add-business">
        <View style={{ gap: 10 }}>
          <Field label="Nom de l'établissement *" value={h.nom} onChangeText={(v) => setH({ ...h, nom: v })} />
          <Field label="Ville *" value={h.ville} onChangeText={(v) => setH({ ...h, ville: v })} />
          <Field label="Pays" value={h.pays} onChangeText={(v) => setH({ ...h, pays: v })} />
          <Field label="Adresse" value={h.adresse} onChangeText={(v) => setH({ ...h, adresse: v })} />
          <Field label="Personne à contacter" value={h.contactNom} onChangeText={(v) => setH({ ...h, contactNom: v })} />
          <Field label="Téléphone de l'établissement" value={h.telephone} onChangeText={(v) => setH({ ...h, telephone: v })} keyboardType="phone-pad" />
          <Field label="E-mail de l'établissement" value={h.email} onChangeText={(v) => setH({ ...h, email: v })} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Commentaire" value={h.commentaire} onChangeText={(v) => setH({ ...h, commentaire: v })} multiline />
          <Text style={styles.muted}>
            {T("OTELIX vérifie l'établissement avant toute création de fiche. Pensez à faire inscrire l'hôtel avec votre code pour qu'il compte dans vos objectifs.")}
          </Text>
          <Button
            label="Envoyer"
            disabled={!hotelValide}
            loading={envoi.isPending}
            onPress={() => envoi.mutate({ url: "/api/createur/propositions", body: h, ok: "Établissement signalé : OTELIX va le vérifier." })}
          />
          {message && !message.ok ? <Text style={[styles.message, { color: "#fca5a5" }]}>{message.texte}</Text> : null}
        </View>
      </Sheet>

      <Sheet visible={ouvert === "contest"} onClose={() => setOuvert(null)} title="Contester" icon="gavel">
        <View style={{ gap: 8 }}>
          <Text style={styles.section}>{T("Objet de la contestation")}</Text>
          {OBJETS.map(([k, l]) => (
            <Choice key={k} label={l} selected={c.objetType === k} onPress={() => setC({ ...c, objetType: k, objetId: "" })} />
          ))}
          {objets.length > 0 ? (
            <>
              <Text style={styles.section}>{T("Élément concerné (facultatif)")}</Text>
              {objets.map((o) => (
                <Choice key={o.id} label={o.label} brut selected={c.objetId === o.id} onPress={() => setC({ ...c, objetId: c.objetId === o.id ? "" : o.id })} />
              ))}
            </>
          ) : null}
          <Field
            label="Expliquez précisément ce que vous contestez"
            value={c.message}
            onChangeText={(v) => setC({ ...c, message: v.slice(0, 2000) })}
            multiline
            style={{ minHeight: 100, textAlignVertical: "top" }}
          />
          <Button
            label="Envoyer la contestation"
            disabled={!contestValide}
            loading={envoi.isPending}
            onPress={() =>
              envoi.mutate({
                url: "/api/createur/contestations",
                body: { ...c, objetId: c.objetId || null },
                ok: "Contestation envoyée : vous serez notifié de la réponse.",
              })
            }
          />
          {message && !message.ok ? <Text style={[styles.message, { color: "#fca5a5" }]}>{message.texte}</Text> : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { borderRadius: 18, padding: 16, gap: 10, backgroundColor: "rgba(255,255,255,0.04)", borderWidth: 1, borderColor: colors.white10 },
  entete: { flexDirection: "row", alignItems: "center", gap: 8 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  message: { fontFamily: fonts.interSemiBold, fontSize: 12 },
  ligne: { borderTopWidth: 1, borderTopColor: colors.white10, paddingTop: 8, gap: 2 },
  texte: { color: colors.white85, fontFamily: fonts.inter, fontSize: 12 },
  muted: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  fort: { color: colors.white, fontFamily: fonts.interBold },
  reponse: { color: "rgba(110,231,183,0.9)", fontFamily: fonts.inter, fontSize: 12 },
  section: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12, marginTop: 4 },
});
