import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteSA, COULEURS_SA, EcranSuperadmin, initiales } from "@/components/superadmin/Commun";
import { Choice } from "@/components/ui/Choice";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { majUtilisateurSA, useUtilisateursSA, type ProfilUtilisateurSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/* Catalogue de référence des permissions par rôle — DOCUMENTATION uniquement
   (identique au web : non lu par aucune route ni policy RLS). */
type RoleRef = { id: string; nom: string; description: string; couleur: string; icone: IconName; permissions: Record<string, string[]> };
const ROLES_REF: RoleRef[] = [
  {
    id: "super_admin", nom: "Super Admin", description: "Contrôle total de la plateforme OTELIX", couleur: "#3B6FD9", icone: "shield",
    permissions: {
      "Hôtels": ["voir", "créer", "modifier", "supprimer", "suspendre"],
      "Utilisateurs": ["voir", "créer", "modifier", "supprimer"],
      "Analytiques": ["voir", "exporter"],
      "Contenu": ["voir", "modifier"],
      "Rôles": ["voir", "créer", "modifier", "supprimer"],
      "Facturation": ["voir", "modifier"],
    },
  },
  {
    id: "hotel_admin", nom: "Admin Hôtel", description: "Gestion complète de son établissement", couleur: colors.white, icone: "store",
    permissions: {
      "Dashboard": ["voir"],
      "Réservations": ["voir", "créer", "modifier", "annuler"],
      "Chambres": ["voir", "modifier"],
      "Personnel": ["voir", "créer", "modifier", "supprimer"],
      "CRM": ["voir", "modifier"],
      "Facturation": ["voir"],
    },
  },
  {
    id: "hotel_staff", nom: "Staff Hôtel", description: "Accueil clients, opérations quotidiennes", couleur: COULEURS_SA.emeraude, icone: "badge",
    permissions: { "Dashboard": ["voir"], "Réservations": ["voir", "créer", "modifier"], "CRM": ["voir"], "Chambres": ["voir"] },
  },
  {
    id: "client", nom: "Client", description: "Accès portail client (room service, conciergerie)", couleur: "#9aa4b5", icone: "person",
    permissions: { "Room Service": ["voir", "créer"], "Conciergerie": ["voir", "créer"], "Fidélité": ["voir"], "Facture": ["voir"] },
  },
  {
    id: "createur", nom: "Créateur OTELIX", description: "Voyageur créateur : publie, lance des lives, parraine des hôtels et perçoit des gains",
    couleur: colors.hospitalityGold, icone: "movie-creation",
    permissions: {
      "Vidéos": ["voir", "créer", "modifier", "supprimer"],
      "Lives": ["voir", "créer"],
      "Espace créateur": ["voir"],
      "Code parrainage": ["voir"],
      "Gains": ["voir"],
    },
  },
  {
    id: "miss_we", nom: "Miss Wê", description: "Candidate ou lauréate Miss Wê : publie, lance des lives et suit son classement",
    couleur: "#db2777", icone: "emoji-events",
    permissions: { "Vidéos": ["voir", "créer", "modifier", "supprimer"], "Lives": ["voir", "créer"], "Statistiques Miss": ["voir"] },
  },
];
const ROLES_STATUT = new Set(["createur", "miss_we"]);
const COULEURS_PERM: Record<string, string> = {
  voir: "#d4d8e3",
  créer: COULEURS_SA.emeraude,
  modifier: COULEURS_SA.bleu,
  supprimer: colors.error,
  annuler: COULEURS_SA.ambre,
  exporter: COULEURS_SA.ambre,
  suspendre: colors.error,
};
const STATUT_CREATEUR: Record<string, { libelle: string; couleur: string }> = {
  actif: { libelle: "Actif", couleur: COULEURS_SA.emeraude },
  en_attente: { libelle: "En attente", couleur: COULEURS_SA.ambre },
  suspendu: { libelle: "Suspendu", couleur: colors.error },
  desactive: { libelle: "Désactivé", couleur: colors.white50 },
};
// « Super Admin » volontairement absent : le serveur refuse cette promotion depuis cet écran.
const OPTIONS_ROLE = [
  { value: "hotel_admin", label: "Admin Hôtel" },
  { value: "hotel_staff", label: "Staff Hôtel" },
  { value: "client", label: "Client" },
];

function appartient(u: ProfilUtilisateurSA, roleId: string): boolean {
  switch (roleId) {
    case "super_admin": return u.role === "superadmin";
    case "hotel_admin": return u.role === "hotel_admin";
    case "hotel_staff": return u.role === "hotel_staff";
    case "client": return u.role === "client";
    case "createur": return Boolean(u.createur_statut);
    case "miss_we": return Boolean(u.miss_we);
    default: return false;
  }
}

/** Rôles & Permissions — portage de web/app/superadmin/roles. */
export default function SuperadminRoles() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useUtilisateursSA();
  const [actif, setActif] = useState("super_admin");
  const [cible, setCible] = useState<ProfilUtilisateurSA | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const users = useMemo(() => q.data?.profiles ?? [], [q.data]);
  const hotels = useMemo(() => new Map((q.data?.hotels ?? []).map((h) => [h.id, h.nom])), [q.data]);
  const role = ROLES_REF.find((r) => r.id === actif) ?? ROLES_REF[0];
  const duRole = useMemo(() => users.filter((u) => appartient(u, actif)), [users, actif]);
  const pluriel = (n: number) => `${n} ${n > 1 ? T("utilisateurs") : T("utilisateur")}`;

  const changerRole = async (u: ProfilUtilisateurSA, nouveau: string) => {
    setCible(null);
    if (nouveau === u.role) return;
    setEnCours(u.id);
    try {
      await majUtilisateurSA(u.id, { role: nouveau });
      await qc.invalidateQueries({ queryKey: ["superadmin", "utilisateurs"] });
    } catch (e) {
      alerte("Échec du changement de rôle.", e instanceof Error ? e.message : undefined);
    } finally {
      setEnCours(null);
    }
  };

  return (
    <EcranSuperadmin titre="Rôles & Accès" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Rôles & Permissions"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Gérez les droits et rôles des utilisateurs."}</Tr></Text>
          <View style={styles.total}>
            <Icon name="group" size={16} color={COULEURS_SA.emeraude} />
            <Text style={styles.totalTexte}>{pluriel(users.length)} {T("au total")}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {ROLES_REF.map((r) => {
            const sel = r.id === actif;
            return (
              <Pressable key={r.id} onPress={() => setActif(r.id)} style={[styles.carteRole, sel && styles.carteRoleActive]}>
                <View style={styles.entre}>
                  <View style={[styles.iconeRole, { backgroundColor: sel ? colors.otelixRed : colors.white08 }]}>
                    <Icon name={r.icone} size={18} color={sel ? colors.white : r.couleur} />
                  </View>
                  <Text style={styles.compte}>{pluriel(users.filter((u) => appartient(u, r.id)).length)}</Text>
                </View>
                <Text style={styles.nomRole}>{T(r.nom)}</Text>
                <Text style={styles.petit} numberOfLines={2}>{T(r.description)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <CarteSA titre={T(role.nom)}>
          <Text style={styles.petit}>{T(role.description)}</Text>
          {role.id === "super_admin" ? (
            <View style={{ alignItems: "center", paddingVertical: 20, gap: 6 }}>
              <Icon name="shield" size={44} color="#3B6FD9" />
              <Text style={styles.nomRole}><Tr>{"Accès total"}</Tr></Text>
              <Text style={[styles.petit, { textAlign: "center" }]}><Tr>{"Le Super Admin dispose de tous les droits sur l'intégralité de la plateforme."}</Tr></Text>
            </View>
          ) : (
            <View style={{ gap: 10, marginTop: 10 }}>
              {ROLES_STATUT.has(role.id) ? (
                <Pressable
                  onPress={() => router.push((role.id === "createur" ? "/pro/superadmin/createurs" : "/pro/superadmin/miss-we") as never)}
                  style={[styles.note, { borderColor: "rgba(201,148,58,0.3)", backgroundColor: "rgba(201,148,58,0.08)" }]}
                >
                  <Text style={styles.noteTexte}>
                    {T("Ce statut s'ajoute à un compte voyageur (rôle Client). Il se gère depuis sa page dédiée.")}{" "}
                    <Text style={{ color: colors.otelixRed, fontFamily: fonts.interSemiBold }}>
                      {role.id === "createur" ? T("Gérer les créateurs") : T("Gérer les Miss Wê")}
                    </Text>
                  </Text>
                </Pressable>
              ) : null}
              <View style={styles.note}>
                <Icon name="info-outline" size={16} color={colors.white60} />
                <Text style={[styles.noteTexte, { flex: 1 }]}><Tr>{"Catalogue de permissions de référence — non appliqué techniquement pour le moment."}</Tr></Text>
              </View>
              {Object.entries(role.permissions).map(([module, perms]) => (
                <View key={module} style={styles.ligneModule}>
                  <Text style={styles.module}>{T(module)}</Text>
                  <View style={styles.puces}>
                    {perms.map((p) => (
                      <Text key={p} style={[styles.perm, { color: COULEURS_PERM[p] ?? colors.white70, borderColor: `${COULEURS_PERM[p] ?? "#ffffff"}55` }]}>{T(p)}</Text>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          )}
        </CarteSA>

        <CarteSA titre={`${T("Utilisateurs")} — ${T(role.nom)}`}>
          <Text style={styles.petit}>{pluriel(duRole.length)}</Text>
          {duRole.length === 0 ? (
            <View style={{ alignItems: "center", paddingVertical: 20, gap: 6 }}>
              <Icon name="person-off" size={36} color={colors.white50} />
              <Text style={styles.petit}><Tr>{"Aucun utilisateur avec ce rôle"}</Tr></Text>
            </View>
          ) : (
            duRole.map((u) => {
              const nom = `${u.prenom ?? ""} ${u.nom ?? ""}`.trim();
              const hotel = u.hotel_id ? hotels.get(u.hotel_id) : undefined;
              const sc = u.createur_statut ? STATUT_CREATEUR[u.createur_statut] ?? STATUT_CREATEUR.desactive : null;
              return (
                <View key={u.id} style={styles.ligne}>
                  <View style={styles.avatar}><Text style={styles.avatarTexte}>{initiales(nom)}</Text></View>
                  <Pressable style={{ flex: 1, gap: 2 }} onPress={() => router.push(`/pro/superadmin/utilisateur/${u.id}` as never)}>
                    <View style={styles.puces}>
                      <Text style={styles.nom}>{nom || "—"}</Text>
                      {!ROLES_STATUT.has(actif) && u.createur_statut ? <Text style={[styles.badge, { color: colors.hospitalityGold }]}>{T("Créateur")}</Text> : null}
                      {!ROLES_STATUT.has(actif) && u.miss_we ? <Text style={[styles.badge, { color: "#db2777" }]}>{T("Miss Wê")}</Text> : null}
                    </View>
                    {hotel ? <Text style={styles.petit}>🏨 {hotel}</Text> : null}
                    {actif === "miss_we" && u.miss_we ? <Text style={styles.petit} numberOfLines={1}>{u.miss_we.titre}</Text> : null}
                  </Pressable>
                  {enCours === u.id ? (
                    <ActivityIndicator color={COULEURS_SA.bleu} />
                  ) : actif === "createur" && sc ? (
                    <Text style={[styles.statut, { color: sc.couleur, borderColor: `${sc.couleur}55` }]}>{T(sc.libelle)}</Text>
                  ) : actif === "miss_we" && u.miss_we ? (
                    <Text style={[styles.statut, { color: u.miss_we.actif ? COULEURS_SA.emeraude : colors.white50 }]}>
                      {u.miss_we.actif ? T("Active") : T("Désactivée")}
                    </Text>
                  ) : u.role === "superadmin" ? (
                    <Text style={styles.statut}>{T("Super Admin")}</Text>
                  ) : (
                    <Pressable onPress={() => setCible(u)} style={styles.selecteur}>
                      <Text style={styles.selecteurTexte}>{T(OPTIONS_ROLE.find((o) => o.value === u.role)?.label ?? u.role)}</Text>
                      <Icon name="expand-more" size={16} color={colors.white70} />
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
        </CarteSA>
      </ScrollView>

      <Sheet visible={Boolean(cible)} onClose={() => setCible(null)} title={T("Changer le rôle")} subtitle={cible ? `${cible.prenom ?? ""} ${cible.nom ?? ""}`.trim() : undefined} icon="admin-panel-settings">
        <View style={{ gap: 8 }}>
          {OPTIONS_ROLE.map((o) => (
            <Choice key={o.value} label={T(o.label)} selected={cible?.role === o.value} onPress={() => cible && changerRole(cible, o.value)} />
          ))}
        </View>
      </Sheet>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  total: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 10, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "rgba(16,185,129,0.1)" },
  totalTexte: { color: COULEURS_SA.emeraude, fontFamily: fonts.interSemiBold, fontSize: 12 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  carteRole: { width: 190, gap: 6, padding: 14, borderRadius: 16, borderWidth: 2, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)" },
  carteRoleActive: { borderColor: colors.otelixRed, backgroundColor: "rgba(229,0,10,0.08)" },
  iconeRole: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  compte: { color: colors.white60, fontFamily: fonts.inter, fontSize: 10 },
  nomRole: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  note: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08 },
  noteTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12, lineHeight: 17 },
  ligneModule: { gap: 6, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  module: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  puces: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  perm: { fontFamily: fonts.interMedium, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, overflow: "hidden" },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(59,111,217,0.15)", alignItems: "center", justifyContent: "center" },
  avatarTexte: { color: COULEURS_SA.bleu, fontFamily: fonts.syneBold, fontSize: 13 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  badge: { fontFamily: fonts.interBold, fontSize: 10, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, backgroundColor: colors.white08, overflow: "hidden" },
  statut: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: colors.white15, overflow: "hidden" },
  selecteur: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.white15 },
  selecteurTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12 },
});
