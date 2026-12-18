import { useMutation, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useClientProfile } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { fcfa, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Même forme que ImmobilierBien du web (lib/hooks/queries/useImmobilierQuery.ts). */
interface Bien {
  id: string;
  titre: string;
  type_bien: "terrain" | "maison" | "appartement" | "bureau";
  type_transaction: "vente" | "location";
  prix: number;
  superficie: number | null;
  ville: string | null;
  quartier: string | null;
  adresse: string | null;
  chambres: number | null;
  documentation: string | null;
  description: string | null;
  images: string[] | null;
}

const TYPES: { cle: string; label: string }[] = [
  { cle: "all", label: "Tous" },
  { cle: "maison", label: "Maisons" },
  { cle: "appartement", label: "Appartements" },
  { cle: "terrain", label: "Terrains" },
  { cle: "bureau", label: "Bureaux" },
];

const urlImage = (u: string | undefined) => (u ? (u.startsWith("/") ? `${API_URL}${u}` : u) : null);
const lieu = (b: Bien) => [b.quartier, b.ville].filter(Boolean).join(", ");

/**
 * Catalogue Limobilié sur la fiche partenaire : GET /api/client/immobilier/biens
 * (biens actifs réels uniquement) et demande de contact ou de visite par
 * POST /api/client/immobilier/demandes. Rien n'est affiché sans bien.
 */
export function BiensImmobilier() {
  const [type, setType] = useState("all");
  const [bien, setBien] = useState<Bien | null>(null);

  const biens = useQuery({
    queryKey: ["immobilier", "biens", type],
    staleTime: 2 * 60 * 1000,
    queryFn: async () =>
      (await api<{ biens: Bien[] }>(`/api/client/immobilier/biens${type !== "all" ? `?type=${encodeURIComponent(type)}` : ""}`)).biens ?? [],
  });

  // Catalogue vide sans filtre (ou en erreur) : la section n'apparaît pas.
  if (type === "all" && (biens.isError || (biens.data && biens.data.length === 0))) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.titre}><Tr>{"Biens disponibles"}</Tr></Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtres}>
        {TYPES.map((t) => (
          <Pressable key={t.cle} onPress={() => setType(t.cle)} style={[styles.filtre, type === t.cle && styles.filtreActif]}>
            <Text style={[styles.filtreTexte, type === t.cle && { color: colors.black }]}><Tr>{t.label}</Tr></Text>
          </Pressable>
        ))}
      </ScrollView>

      {biens.isLoading ? (
        <Text style={styles.vide}><Tr>{"Chargement…"}</Tr></Text>
      ) : (biens.data ?? []).length === 0 ? (
        <Text style={styles.vide}><Tr>{"Aucun bien dans cette catégorie."}</Tr></Text>
      ) : (
        <View style={{ gap: 12 }}>
          {biens.data!.map((b) => (
            <Pressable key={b.id} onPress={() => setBien(b)} style={styles.carte}>
              <View style={styles.photo}>
                {urlImage(b.images?.[0]) ? (
                  <Image source={{ uri: urlImage(b.images?.[0])! }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <Icon name="home-work" size={36} color={colors.white50} />
                )}
                <View style={styles.badge}>
                  <Text style={styles.badgeTexte}><Tr>{b.type_transaction === "location" ? "Location" : "Vente"}</Tr></Text>
                </View>
              </View>
              <View style={{ padding: 12, gap: 4 }}>
                <Text style={styles.nomBien} numberOfLines={2}>{b.titre}</Text>
                {lieu(b) ? <Text style={styles.meta} numberOfLines={1}>{lieu(b)}</Text> : null}
                <Text style={styles.prix}>
                  {fcfa(b.prix)}
                  {b.type_transaction === "location" ? <Tr>{" / mois"}</Tr> : null}
                </Text>
                <Caracteristiques b={b} />
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <FicheBien bien={bien} onClose={() => setBien(null)} />
    </View>
  );
}

function Caracteristiques({ b }: { b: Bien }) {
  const { T } = useT();
  const items = [
    b.superficie ? `${nombre(b.superficie)} m²` : null,
    b.chambres ? `${b.chambres} ${T(b.chambres > 1 ? "chambres" : "chambre")}` : null,
  ].filter(Boolean);
  if (items.length === 0) return null;
  return <Text style={styles.meta}>{items.join(" · ")}</Text>;
}

function FicheBien({ bien, onClose }: { bien: Bien | null; onClose: () => void }) {
  const { T } = useT();
  const profil = useClientProfile();
  const [contact, setContact] = useState(false);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [envoye, setEnvoye] = useState(false);

  const envoi = useMutation({
    mutationFn: () =>
      api("/api/client/immobilier/demandes", {
        method: "POST",
        body: {
          bienId: bien!.id,
          nom: nom.trim(),
          telephone: telephone.trim(),
          email: email.trim() || undefined,
          message: message.trim() || undefined,
        },
      }),
    onSuccess: () => setEnvoye(true),
  });

  const ouvrirContact = () => {
    // Préremplissage depuis le profil réel du compte connecté, modifiable.
    const p = profil.data;
    if (p) {
      if (!nom) setNom([p.prenom, p.nom].filter(Boolean).join(" "));
      if (!telephone && p.telephone) setTelephone(p.telephone);
      if (!email && p.email) setEmail(p.email);
    }
    setContact(true);
  };

  const fermer = () => {
    setContact(false);
    setMessage("");
    setEnvoye(false);
    envoi.reset();
    onClose();
  };

  if (!bien) return null;

  return (
    <Sheet visible onClose={fermer} title={bien.titre} subtitle={lieu(bien) || undefined} icon="home-work">
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
        {envoye ? (
          <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
            <Text style={styles.ok}>{T("Votre demande a bien été envoyée, Limobilié vous recontactera bientôt.")}</Text>
            <Button label="Fermer" onPress={fermer} style={{ alignSelf: "stretch" }} />
          </View>
        ) : contact ? (
          <>
            <Field label="Nom" value={nom} onChangeText={(v) => setNom(v.slice(0, 120))} autoComplete="name" />
            <Field label="Téléphone" value={telephone} onChangeText={(v) => setTelephone(v.slice(0, 30))} keyboardType="phone-pad" autoComplete="tel" />
            <Field label="E-mail (facultatif)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            <Field
              label="Message (facultatif)"
              value={message}
              onChangeText={(v) => setMessage(v.slice(0, 1000))}
              multiline
              style={{ minHeight: 80, textAlignVertical: "top" }}
            />
            {envoi.isError ? (
              <Text style={styles.erreur}>{envoi.error instanceof ApiError ? envoi.error.message : T("Envoi impossible. Réessayez.")}</Text>
            ) : null}
            <Button
              label="Envoyer la demande"
              icon="send"
              disabled={nom.trim().length < 2 || telephone.trim().length < 6}
              loading={envoi.isPending}
              onPress={() => envoi.mutate()}
            />
          </>
        ) : (
          <>
            {(bien.images ?? []).length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {(bien.images ?? []).map((u) =>
                  urlImage(u) ? <Image key={u} source={{ uri: urlImage(u)! }} style={styles.galerie} contentFit="cover" /> : null,
                )}
              </ScrollView>
            ) : null}
            <Text style={styles.prix}>
              {fcfa(bien.prix)}
              {bien.type_transaction === "location" ? <Tr>{" / mois"}</Tr> : null}
            </Text>
            <Caracteristiques b={bien} />
            {bien.adresse ? <Text style={styles.meta}>{bien.adresse}</Text> : null}
            {bien.documentation ? (
              <View style={styles.doc}>
                <Icon name="description" size={16} color={colors.white70} />
                <Text style={[styles.meta, { flex: 1 }]}>{bien.documentation}</Text>
              </View>
            ) : null}
            {bien.description ? <Text style={styles.description}>{bien.description}</Text> : null}
            <Button label="Demander une visite" icon="event" onPress={ouvrirContact} />
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: 16, marginTop: 24, gap: 12 },
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  filtres: { gap: 8 },
  filtre: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.white20 },
  filtreActif: { backgroundColor: colors.white, borderColor: colors.white },
  filtreTexte: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 13, textAlign: "center", paddingVertical: 16 },
  carte: { backgroundColor: colors.card, borderRadius: 12, overflow: "hidden" },
  photo: { height: 170, backgroundColor: colors.skeleton, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 10, left: 10, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  nomBien: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15 },
  meta: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  prix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 17 },
  galerie: { width: 240, height: 160, borderRadius: 10, backgroundColor: colors.skeleton },
  doc: { flexDirection: "row", alignItems: "center", gap: 6 },
  description: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20 },
  ok: { color: colors.success, fontFamily: fonts.interSemiBold, fontSize: 14, textAlign: "center", lineHeight: 20 },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
});
