import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { NIVEAUX, useActionsCrm, type ClientCrm, type ContactHotel, type Niveau } from "@/hooks/pro-crm";
import { alerte } from "@/lib/alerte";
import { choisirPhotoHotel } from "@/lib/photoHotel";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const erreur = (e: unknown) => alerte("Envoi impossible", e instanceof Error ? e.message : undefined);

/** Affiche facultative jointe en haut de l'email (comme le site). */
function Affiche({ hotelId, url, onChange }: { hotelId: string | null; url: string | null; onChange: (u: string | null) => void }) {
  const [envoi, setEnvoi] = useState(false);
  const choisir = async () => {
    setEnvoi(true);
    try {
      const u = await choisirPhotoHotel(hotelId, "message-poster");
      if (u) onChange(u);
    } catch (e) {
      erreur(e);
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <View style={styles.rangee}>
      {url ? <Image source={{ uri: url }} style={styles.affiche} contentFit="cover" /> : (
        <View style={[styles.affiche, styles.afficheVide]}><Icon name="image" size={24} color={colors.white50} /></View>
      )}
      <View style={{ flex: 1, gap: 8 }}>
        <Button label={url ? "Changer l'affiche" : "Affiche (optionnel)"} icon="photo-library" variant="secondary" loading={envoi} onPress={choisir} />
        {url ? <Button label="Retirer" icon="delete-outline" variant="secondary" onPress={() => onChange(null)} /> : null}
      </View>
    </View>
  );
}

/** Email à un client précis (journalisé dans l'historique des campagnes). */
export function EmailClient({ client, contact, hotelId, onClose }: { client: ClientCrm; contact: ContactHotel; hotelId: string | null; onClose: () => void }) {
  const { Tauto } = useT();
  const { envoyerEmail } = useActionsCrm(hotelId);
  const [sujet, setSujet] = useState("");
  const [message, setMessage] = useState("");
  const [affiche, setAffiche] = useState<string | null>(null);

  return (
    <Sheet visible onClose={onClose} title="Envoyer un email" subtitle={`${client.prenom} ${client.nom} — ${client.email}`} icon="email">
      {!client.email ? (
        <Text style={stylesPro.vide}><Tr>{"Ce client n'a pas d'adresse email."}</Tr></Text>
      ) : (
        <>
          <Field label="Titre" value={sujet} onChangeText={setSujet} placeholder={`${Tauto("Message de")} ${contact.hotelNom}`} />
          <Field label="Message" value={message} onChangeText={setMessage} multiline placeholder="Votre message…" />
          <Affiche hotelId={hotelId} url={affiche} onChange={setAffiche} />
          <Button
            label="Envoyer"
            icon="send"
            loading={envoyerEmail.isPending}
            disabled={!message.trim()}
            onPress={() =>
              envoyerEmail.mutate(
                { client, contact, email: { sujet, message, affiche } },
                { onSuccess: () => { alerte("Email envoyé avec succès !"); onClose(); }, onError: erreur },
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}

/** Campagne email groupée vers tous les clients ou un niveau. */
export function NouvelleCampagne({ clients, contact, hotelId, onClose }: { clients: ClientCrm[]; contact: ContactHotel; hotelId: string | null; onClose: () => void }) {
  const { Tauto } = useT();
  const { campagne } = useActionsCrm(hotelId);
  const [nom, setNom] = useState("");
  const [audience, setAudience] = useState<"all" | Niveau>("all");
  const [message, setMessage] = useState("");
  const [affiche, setAffiche] = useState<string | null>(null);
  const cibles = clients.filter((c) => audience === "all" || c.tier === audience);
  const avecEmail = cibles.filter((c) => c.email).length;
  const options: { cle: "all" | Niveau; libelle: string }[] = [
    { cle: "all", libelle: "Tous les clients" },
    ...(Object.keys(NIVEAUX) as Niveau[]).map((n) => ({ cle: n, libelle: NIVEAUX[n].libelle })),
  ];

  return (
    <Sheet visible onClose={onClose} title="Nouvelle campagne" subtitle="Email" icon="campaign">
      <Field label="Nom de la campagne" value={nom} onChangeText={setNom} placeholder="Ex: Offre Spéciale Juin" />
      <Text style={stylesPro.section}><Tr>{"Audience"}</Tr></Text>
      <View style={styles.options}>
        {options.map((o) => (
          <Pressable key={o.cle} onPress={() => setAudience(o.cle)} style={[styles.option, audience === o.cle && styles.optionActive]}>
            <Text style={[styles.optionTexte, audience === o.cle && { color: colors.white }]}>{Tauto(o.libelle)}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={stylesPro.petit}>
        {avecEmail} {Tauto("destinataire(s) avec email")}{cibles.length > avecEmail ? ` · ${cibles.length - avecEmail} ${Tauto("sans email")}` : ""}
      </Text>
      <Field
        label="Message"
        value={message}
        onChangeText={setMessage}
        multiline
        placeholder="Bonjour [Prénom], nous avons une offre spéciale pour vous…"
      />
      <Text style={stylesPro.petit}><Tr>{"[Prénom] est remplacé par le prénom de chaque client."}</Tr></Text>
      <Affiche hotelId={hotelId} url={affiche} onChange={setAffiche} />
      <Button
        label="Envoyer la campagne"
        icon="send"
        loading={campagne.isPending}
        disabled={!message.trim() || !avecEmail}
        onPress={() =>
          campagne.mutate(
            { cibles, audience, contact, email: { nomCampagne: nom, sujet: nom, message, affiche } },
            {
              onSuccess: ({ succes, echecs }) => {
                alerte("Campagne envoyée", echecs ? `${succes} email(s) — ${echecs} échec(s).` : `${succes} email(s).`);
                onClose();
              },
              onError: erreur,
            },
          )
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  affiche: { width: 96, height: 72, borderRadius: 12 },
  afficheVide: { backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10 },
  optionActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  optionTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
});
