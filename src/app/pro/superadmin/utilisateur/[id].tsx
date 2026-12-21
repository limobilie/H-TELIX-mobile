import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CarteSA,
  COULEURS_SA,
  dateCourte,
  DEGRADE_HEROS,
  EcranSuperadmin,
  fcfa,
  initiales,
  ROLE_INCONNU_SA,
  ROLES_SA,
} from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { ajouterNoteSA, majUtilisateurSA, supprimerUtilisateurSA, useFicheUtilisateurSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/**
 * Fiche d'un utilisateur — portage de web/app/superadmin/utilisateurs/[id] :
 * informations, activité d'un commercial (parrainages, commissions), notes
 * internes, suspension et suppression.
 */
export default function FicheUtilisateurSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useFicheUtilisateurSA(id);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [enregistrement, setEnregistrement] = useState(false);
  const [suppression, setSuppression] = useState(false);

  const d = q.data;
  if (!d) {
    const introuvable = q.error instanceof ApiError && q.error.status === 404;
    return (
      <EcranSuperadmin titre="Utilisateur" chargement={q.isLoading} erreur={introuvable ? new Error(T("Utilisateur introuvable.")) : q.error} onReessayer={() => q.refetch()}>
        <View />
      </EcranSuperadmin>
    );
  }

  const p = d.profile;
  const role = p.role === "client" && p.missWe ? "miss_we" : p.role === "client" && p.createurStatut ? "createur" : p.role;
  const rm = ROLES_SA[role] ?? ROLE_INCONNU_SA;
  const nomComplet = `${p.prenom ?? ""} ${p.nom ?? ""}`.trim();
  const commercial = p.role === "commercial" ? d.commercial : null;
  const moisCourant = new Date().toISOString().slice(0, 7);
  const totalCommissions = commercial ? commercial.commissions.reduce((s, c) => s + c.montant_fcfa, 0) : 0;
  const commissionsMois = commercial ? commercial.commissions.filter((c) => c.mois.startsWith(moisCourant)).reduce((s, c) => s + c.montant_fcfa, 0) : 0;
  const hotelsActifs = commercial ? commercial.parrainages.filter((x) => x.hotels?.statut === "actif").length : 0;

  const infos: { l: string; v: string }[] = [
    ...(p.role === "commercial" ? [] : [{ l: "Email", v: p.email || "—" }]),
    { l: "Téléphone", v: p.telephone || "—" },
    { l: "Rôle", v: T(rm.libelle) },
    { l: "Hôtel associé", v: p.hotelNom || "—" },
    { l: "Statut", v: p.suspendu ? T("Suspendu") : T("Actif") },
    { l: "Dernière connexion", v: dateCourte(p.derniereConnexion) },
    { l: "Inscrit le", v: dateCourte(p.created_at) },
    ...(p.role === "commercial"
      ? [
          { l: "Code commercial", v: p.code_commercial || "—" },
          { l: "Opérateur mobile money", v: p.operateur_paiement || "—" },
          { l: "Ville / Commune", v: [p.ville, p.commune].filter(Boolean).join(" / ") || "—" },
          { l: "Pays", v: p.pays || "—" },
        ]
      : []),
  ];

  const rafraichir = () => {
    qc.invalidateQueries({ queryKey: ["superadmin", "utilisateur", id] });
    qc.invalidateQueries({ queryKey: ["superadmin", "utilisateurs"] });
  };

  const basculer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await majUtilisateurSA(p.id, { suspendu: !p.suspendu });
      rafraichir();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
    } finally {
      setOccupe(false);
    }
  };

  const enregistrerNote = async () => {
    if (!note.trim()) return;
    setEnregistrement(true);
    try {
      await ajouterNoteSA(p.id, note.trim());
      setNote("");
      rafraichir();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
    } finally {
      setEnregistrement(false);
    }
  };

  return (
    <EcranSuperadmin titre={nomComplet || "Utilisateur"} chargement={false} erreur={null} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        keyboardShouldPersistTaps="handled"
      >
        {erreur ? (
          <View style={styles.erreur}>
            <Icon name="warning" size={16} color="#f87171" />
            <Text style={styles.erreurTexte}>{erreur}</Text>
          </View>
        ) : null}

        <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heros}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={styles.avatar}><Text style={styles.avatarTexte}>{initiales(nomComplet)}</Text></View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.herosNom} numberOfLines={2}>{nomComplet || "—"}</Text>
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                <View style={styles.herosPastille}>
                  <Icon name={rm.icone} size={12} color={colors.white} />
                  <Text style={styles.herosPastilleTexte}>{T(rm.libelle)}</Text>
                </View>
                <View style={[styles.herosPastille, !p.suspendu && { backgroundColor: colors.white20 }]}>
                  <Text style={styles.herosPastilleTexte}>{p.suspendu ? T("Suspendu") : T("Actif")}</Text>
                </View>
              </View>
            </View>
          </View>
          {p.role !== "superadmin" ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <BoutonHeros icone="edit" libelle="Modifier" onPress={() => router.push(`/pro/superadmin/utilisateur/modifier/${p.id}` as never)} />
              <BoutonHeros icone="block" libelle={p.suspendu ? "Réactiver" : "Suspendre"} desactive={occupe} onPress={basculer} />
              <BoutonHeros icone="delete" libelle="Supprimer" sombre desactive={occupe} onPress={() => setSuppression(true)} />
            </View>
          ) : null}
        </LinearGradient>

        {commercial ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            <Stat icone="apartment" valeur={String(commercial.parrainages.length)} libelle="Hôtels parrainés" fond="#23468f" />
            <Stat icone="check-circle" valeur={String(hotelsActifs)} libelle="Hôtels actifs" fond="#0b6b4f" />
            <Stat icone="payments" valeur={fcfa(commissionsMois)} libelle="Commissions ce mois" fond="#8a0006" />
            <Stat icone="payments" valeur={fcfa(totalCommissions)} libelle="Commissions totales" fond="#12141D" />
          </ScrollView>
        ) : null}

        <CarteSA titre="Informations">
          {infos.map(({ l, v }) => (
            <View key={l} style={styles.info}>
              <Text style={styles.infoLibelle}><Tr>{l}</Tr></Text>
              <Text style={styles.infoValeur} selectable>{v}</Text>
            </View>
          ))}
        </CarteSA>

        {commercial ? (
          <>
            <CarteSA titre="Hôtels parrainés">
              {commercial.parrainages.length === 0 ? (
                <Text style={styles.vide}><Tr>{"Aucun hôtel parrainé pour le moment."}</Tr></Text>
              ) : (
                commercial.parrainages.map((x, i) => (
                  <Pressable key={`${x.hotel_id}-${i}`} onPress={() => router.push(`/pro/superadmin/hotel/${x.hotel_id}` as never)} style={styles.ligne}>
                    <View style={[styles.rond, { backgroundColor: "rgba(59,111,217,0.12)" }]}><Icon name="apartment" size={16} color={COULEURS_SA.bleu} /></View>
                    <Text style={styles.nomLigne} numberOfLines={1}>{x.hotels?.nom ?? T("Hôtel inconnu")}</Text>
                    <View style={[styles.pastille, { backgroundColor: x.hotels?.statut === "actif" ? "rgba(16,185,129,0.15)" : "rgba(248,113,113,0.15)" }]}>
                      <Text style={[styles.pastilleTexte, { color: x.hotels?.statut === "actif" ? COULEURS_SA.emeraude : "#f87171" }]}>
                        {x.hotels?.statut === "actif" ? T("Actif") : T("Suspendu")}
                      </Text>
                    </View>
                    <Text style={styles.petit}>{dateCourte(x.created_at)}</Text>
                  </Pressable>
                ))
              )}
            </CarteSA>
            <CarteSA titre="Historique des commissions">
              {commercial.commissions.length === 0 ? (
                <Text style={styles.vide}><Tr>{"Aucune commission enregistrée pour le moment."}</Tr></Text>
              ) : (
                [...commercial.commissions]
                  .sort((a, b) => b.mois.localeCompare(a.mois))
                  .slice(0, 12)
                  .map((c, i) => (
                    <View key={i} style={styles.ligne}>
                      <Text style={[styles.detail, { flex: 1, textTransform: "capitalize" }]}>
                        {new Date(c.mois).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} · {c.type === "reseau" ? T("réseau") : T("direct")}
                      </Text>
                      <Text style={styles.montant}>{fcfa(c.montant_fcfa)}</Text>
                    </View>
                  ))
              )}
            </CarteSA>
          </>
        ) : null}

        <CarteSA titre="Notes internes">
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={T("Ajouter une note…")}
            placeholderTextColor={colors.white50}
            multiline
            style={styles.note}
          />
          <Button label="Enregistrer la note" icon="save" loading={enregistrement} disabled={!note.trim()} onPress={enregistrerNote} />
          {d.notes.length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucune note pour le moment."}</Tr></Text>
          ) : (
            d.notes.map((n) => (
              <View key={n.id} style={styles.noteCarte}>
                <Text style={styles.noteTexte}>{n.note}</Text>
                <Text style={styles.petit}>{n.actor_name} · {dateCourte(n.created_at)}</Text>
              </View>
            ))
          )}
        </CarteSA>
      </ScrollView>

      {suppression ? (
        <FeuilleSuppression
          nomComplet={nomComplet}
          id={p.id}
          onClose={() => setSuppression(false)}
          onSupprime={() => {
            setSuppression(false);
            qc.invalidateQueries({ queryKey: ["superadmin", "utilisateurs"] });
            router.back();
          }}
        />
      ) : null}
    </EcranSuperadmin>
  );
}

function FeuilleSuppression({ nomComplet, id, onClose, onSupprime }: { nomComplet: string; id: string; onClose: () => void; onSupprime: () => void }) {
  const { T } = useT();
  const [texte, setTexte] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const supprimer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await supprimerUtilisateurSA(id);
      onSupprime();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau."));
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Supprimer l'utilisateur" subtitle={nomComplet} icon="delete-forever">
      <Text style={styles.detail}><Tr>{"Supprimer définitivement ce compte ? Cette action est irréversible."}</Tr></Text>
      <Field label={T("Tapez {nom} pour confirmer", { nom: nomComplet })} value={texte} onChangeText={setTexte} placeholder={nomComplet} autoCapitalize="none" autoCorrect={false} />
      {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Supprimer définitivement" loading={occupe} disabled={texte.trim() !== nomComplet} onPress={supprimer} style={{ flex: 1, backgroundColor: colors.error }} />
      </View>
    </Sheet>
  );
}

function BoutonHeros({ icone, libelle, sombre, desactive, onPress }: { icone: IconName; libelle: string; sombre?: boolean; desactive?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={desactive} style={[styles.boutonHeros, sombre && { backgroundColor: "rgba(0,0,0,0.25)" }, desactive && { opacity: 0.5 }]}>
      <Icon name={icone} size={16} color={colors.white} />
      <Text style={styles.boutonHerosTexte} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Stat({ icone, valeur, libelle, fond }: { icone: IconName; valeur: string; libelle: string; fond: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: fond }]}>
      <View style={styles.statRond}><Icon name={icone} size={18} color={colors.white} /></View>
      <Text style={styles.statValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.statLibelle}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  erreur: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.1)" },
  erreurTexte: { flex: 1, color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  heros: { borderRadius: 20, padding: 18, gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  avatarTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  herosNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  herosPastille: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.white15 },
  herosPastilleTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  boutonHeros: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.white15 },
  boutonHerosTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  stat: { width: 170, borderRadius: 18, padding: 14, gap: 6 },
  statRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  statLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  infoLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  infoValeur: { flexShrink: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rond: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  nomLigne: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13 },
  vide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 12 },
  note: {
    minHeight: 80,
    textAlignVertical: "top",
    color: colors.white,
    fontFamily: fonts.inter,
    fontSize: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.white10,
  },
  noteCarte: { padding: 12, borderRadius: 12, backgroundColor: colors.white08, gap: 6 },
  noteTexte: { color: colors.white, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
});
