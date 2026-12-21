import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteSA, EcranSuperadmin, ROLE_INCONNU_SA, ROLES_SA } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { majUtilisateurSA, useFicheUtilisateurSA, useUtilisateursSA, type FicheUtilisateurSA, type HotelSimpleSA } from "@/hooks/superadmin";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ROLES = ["hotel_admin", "hotel_staff", "client", "commercial", "comptable", "responsable_commercial"];

/**
 * Modification d'un utilisateur — portage de
 * web/app/superadmin/utilisateurs/[id]/modifier (un autre super admin ne se
 * modifie pas).
 */
export default function ModifierUtilisateurSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { T } = useT();
  const fiche = useFicheUtilisateurSA(id);
  const liste = useUtilisateursSA();

  if (!fiche.data) {
    const introuvable = fiche.error instanceof ApiError && fiche.error.status === 404;
    return (
      <EcranSuperadmin titre="Modifier" chargement={fiche.isLoading} erreur={introuvable ? new Error(T("Utilisateur introuvable.")) : fiche.error} onReessayer={() => fiche.refetch()}>
        <View />
      </EcranSuperadmin>
    );
  }
  if (fiche.data.profile.role === "superadmin") {
    return (
      <EcranSuperadmin titre="Modifier" chargement={false} erreur={null} onReessayer={() => {}}>
        <Message icon="shield" title="Impossible de modifier un autre super admin." actionLabel="Retour au profil" onAction={() => router.back()} />
      </EcranSuperadmin>
    );
  }
  return (
    <EcranSuperadmin titre="Modifier" chargement={false} erreur={null} onReessayer={() => {}}>
      <Formulaire profil={fiche.data.profile} hotels={liste.data?.hotels ?? []} />
    </EcranSuperadmin>
  );
}

function Formulaire({ profil, hotels }: { profil: FicheUtilisateurSA["profile"]; hotels: HotelSimpleSA[] }) {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const [f, setF] = useState({
    nom: profil.nom ?? "",
    prenom: profil.prenom ?? "",
    role: profil.role,
    hotelId: profil.hotel_id ?? "",
    telephone: profil.telephone ?? "",
    codeCommercial: profil.code_commercial ?? "",
    ville: profil.ville ?? "",
    commune: profil.commune ?? "",
  });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [mdp, setMdp] = useState<"idle" | "envoi" | "fait">("idle");
  const maj = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const avecHotel = f.role === "hotel_admin" || f.role === "hotel_staff";
  const commercial = f.role === "commercial";

  const enregistrer = async () => {
    setErreur(null);
    if (!f.nom.trim() || !f.prenom.trim()) return setErreur(T("Nom et prénom requis."));
    setOccupe(true);
    try {
      await majUtilisateurSA(profil.id, {
        nom: f.nom,
        prenom: f.prenom,
        role: f.role,
        hotel_id: avecHotel ? f.hotelId || null : null,
        telephone: f.telephone.trim() || null,
        ...(commercial ? { code_commercial: f.codeCommercial.trim() || null, ville: f.ville.trim() || null, commune: f.commune.trim() || null } : {}),
      });
      qc.invalidateQueries({ queryKey: ["superadmin", "utilisateur", profil.id] });
      qc.invalidateQueries({ queryKey: ["superadmin", "utilisateurs"] });
      router.back();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
      setOccupe(false);
    }
  };

  const reinitialiser = async () => {
    if (!profil.email) return;
    setMdp("envoi");
    setErreur(null);
    try {
      await api("/api/auth/mot-de-passe-oublie/envoyer-code", { method: "POST", body: { email: profil.email } });
      setMdp("fait");
      setTimeout(() => setMdp("idle"), 4000);
    } catch {
      setErreur(T("Échec de l'envoi de l'email de réinitialisation."));
      setMdp("idle");
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
      <CarteSA titre="Modifier les informations">
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Prénom" value={f.prenom} onChangeText={maj("prenom")} /></View>
          <View style={{ flex: 1 }}><Field label="Nom" value={f.nom} onChangeText={maj("nom")} /></View>
        </View>
        <Text style={styles.etiquette}><Tr>{"Rôle"}</Tr></Text>
        <View style={styles.choix}>
          {ROLES.map((r) => {
            const meta = ROLES_SA[r] ?? ROLE_INCONNU_SA;
            return (
              <Pressable key={r} onPress={() => setF((x) => ({ ...x, role: r }))} style={[styles.puce, f.role === r && styles.puceActive]}>
                <Text style={[styles.puceTexte, f.role === r && { color: colors.white }]}><Tr>{meta.libelle}</Tr></Text>
              </Pressable>
            );
          })}
        </View>
        <Field label="Téléphone" value={f.telephone} onChangeText={maj("telephone")} keyboardType="phone-pad" />
        {avecHotel ? (
          <>
            <Text style={styles.etiquette}><Tr>{"Établissement"}</Tr></Text>
            <ScrollView style={styles.liste} nestedScrollEnabled>
              {hotels.map((h) => (
                <Pressable key={h.id} onPress={() => setF((x) => ({ ...x, hotelId: h.id }))} style={[styles.option, f.hotelId === h.id && { backgroundColor: "rgba(229,0,10,0.15)" }]}>
                  <Text style={[styles.optionTexte, f.hotelId === h.id && { color: colors.white }]}>{h.nom}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
        {commercial ? (
          <>
            <Field label="Code de parrainage" value={f.codeCommercial} onChangeText={maj("codeCommercial")} autoCapitalize="characters" />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="Ville" value={f.ville} onChangeText={maj("ville")} /></View>
              <View style={{ flex: 1 }}><Field label="Commune" value={f.commune} onChangeText={maj("commune")} /></View>
            </View>
          </>
        ) : null}
        {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Annuler" variant="secondary" onPress={() => router.back()} style={{ flex: 1 }} />
          <Button label="Enregistrer" icon="save" loading={occupe} onPress={enregistrer} style={{ flex: 1 }} />
        </View>
      </CarteSA>

      <CarteSA titre="Aperçu">
        <View style={styles.info}>
          <Text style={styles.infoLibelle}><Tr>{"Email"}</Tr></Text>
          <Text style={styles.infoValeur} numberOfLines={1}>{profil.email || "—"}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.infoLibelle}><Tr>{"Hôtel associé"}</Tr></Text>
          <Text style={styles.infoValeur} numberOfLines={1}>{profil.hotelNom || "—"}</Text>
        </View>
        {profil.email ? (
          <Button
            label={mdp === "fait" ? "Email envoyé ✓" : "Réinitialiser mot de passe"}
            icon="lock-reset"
            variant="secondary"
            loading={mdp === "envoi"}
            onPress={reinitialiser}
          />
        ) : null}
      </CarteSA>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  etiquette: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  choix: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  puce: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  puceActive: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  puceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
  liste: { maxHeight: 200, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface },
  option: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  optionTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  infoLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  infoValeur: { flexShrink: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
});
