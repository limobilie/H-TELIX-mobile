import { useT } from "@/providers/LangProvider";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import {
  changerRole,
  enregistrerHorairesService,
  enregistrerToleranceRetard,
  useSecurite,
  type CompteHotel,
  type DonneesSecurite,
  type NiveauJournal,
} from "@/hooks/pro-securite";
import { ApiError } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { colors, fonts } from "@/theme";

const VERT = "#10B981";
const OR = "#C9943A";

const NIVEAUX: Record<NiveauJournal, { couleur: string; icone: IconName }> = {
  info: { couleur: "#60A5FA", icone: "info" },
  success: { couleur: VERT, icone: "task-alt" },
  warning: { couleur: colors.otelixRed, icone: "warning" },
  error: { couleur: "#EF4444", icone: "dangerous" },
};

/** Mêmes rôles et permissions que le site. */
const ROLES = ["administrateur", "directeur", "receptionniste", "personnel"];
const COULEUR_ROLE: Record<string, string> = {
  administrateur: colors.white,
  directeur: colors.otelixRed,
  receptionniste: VERT,
  personnel: colors.white60,
};
const PERMISSIONS: Record<string, string[]> = {
  administrateur: ["Tout accès", "Config système", "Gestion utilisateurs"],
  directeur: ["Rapports", "CRM", "Paiements", "Personnel"],
  receptionniste: ["Réservations", "Check-in/out", "Facturation", "Room Service"],
  personnel: ["Ménage", "Maintenance", "Room Service"],
};

/** Garanties d'infrastructure (actives) et fonctions pas encore disponibles : lecture seule, comme le site. */
const PARAMETRES: { libelle: string; actif: boolean }[] = [
  { libelle: "Connexion SSL/TLS", actif: true },
  { libelle: "Chiffrement données AES-256", actif: true },
  { libelle: "Sauvegarde automatique quotidienne", actif: true },
  { libelle: "Blocage IP suspects (auto)", actif: false },
  { libelle: "Session max 8h (auto-déconnexion)", actif: false },
  { libelle: "Double authentification (2FA)", actif: false },
];

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

function dateJournal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Onglet = "audit" | "acces";
type Filtre = "all" | NiveauJournal;

/** Sécurité & Conformité (web/app/admin/securite). */
export default function SecuriteScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { chargement, hotelId } = useHotelPro();
  const sec = useSecurite(hotelId);
  const [onglet, setOnglet] = useState<Onglet>("audit");
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [compte, setCompte] = useState<CompteHotel | null>(null);

  const d = sec.data;
  const journal = d?.journal ?? [];
  const liste = filtre === "all" ? journal : journal.filter((l) => l.niveau === filtre);
  const erreurs = journal.filter((l) => l.niveau === "error").length;
  const alertes = journal.filter((l) => l.niveau === "warning").length;

  return (
    <EcranHotel
      titre="Sécurité & Conformité"
      chargement={chargement || (Boolean(hotelId) && sec.isLoading)}
      hotelId={hotelId}
      erreur={sec.isError}
      onReessayer={() => { sec.refetch(); }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={sec.isRefetching} onRefresh={() => { sec.refetch(); }} tintColor={colors.white} />}
      >
        <Text style={stylesPro.detail}><Tr>Journal d&apos;audit · Accès utilisateurs · Paramètres</Tr></Text>
        <View style={[styles.etat, { borderColor: (erreurs > 0 ? "#EF4444" : VERT) + "33", backgroundColor: (erreurs > 0 ? "#EF4444" : VERT) + "1A" }]}>
          <Icon name={erreurs > 0 ? "warning" : "verified-user"} size={18} color={erreurs > 0 ? "#EF4444" : VERT} />
          <Text style={[styles.etatTexte, { color: erreurs > 0 ? "#EF4444" : VERT }]}>
            {erreurs > 0 ? T("{n} erreur(s) détectée(s)", { n: erreurs }) : T("Système sécurisé")}
          </Text>
        </View>

        <View style={styles.kpis}>
          <Kpi libelle="Alertes actives" valeur={erreurs + alertes} icone="warning" couleur={OR} />
          <Kpi libelle="Erreurs" valeur={erreurs} icone="dangerous" couleur="#EF4444" />
        </View>
        <View style={styles.kpis}>
          <Kpi libelle="Événements (total)" valeur={journal.length} icone="history" couleur={colors.white} />
          <Kpi libelle="Utilisateurs" valeur={d?.comptes.length ?? 0} icone="group" couleur={VERT} />
        </View>

        <Puces
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { cle: "audit" as const, libelle: "Journal d'audit" },
            { cle: "acces" as const, libelle: "Accès & Sécurité" },
          ]}
        />

        {onglet === "audit" ? (
          <>
            <Puces
              valeur={filtre}
              onChange={setFiltre}
              options={[
                { cle: "all" as const, libelle: "Tous" },
                { cle: "error" as const, libelle: "Erreurs" },
                { cle: "warning" as const, libelle: "Alertes" },
                { cle: "success" as const, libelle: "Réalisé" },
                { cle: "info" as const, libelle: "Info" },
              ]}
            />
            <Text style={[stylesPro.petit, { textAlign: "right" }]}>{liste.length} <Tr>événement(s)</Tr></Text>
            {liste.length === 0 ? (
              <View style={[stylesPro.carte, { alignItems: "center", paddingVertical: 24 }]}>
                <Icon name="history" size={36} color={colors.white50} />
                <Text style={stylesPro.vide}><Tr>Aucun événement dans cette catégorie</Tr></Text>
              </View>
            ) : (
              <View style={[stylesPro.carte, { padding: 0, gap: 0 }]}>
                {liste.map((l, i) => {
                  const n = NIVEAUX[l.niveau] ?? NIVEAUX.info;
                  return (
                    <View key={l.id} style={[styles.evenement, i > 0 && styles.separe, l.niveau === "error" && { backgroundColor: "#EF44440D" }]}>
                      <View style={[styles.pastilleIcone, { backgroundColor: n.couleur + "1A" }]}>
                        <Icon name={n.icone} size={17} color={n.couleur} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={stylesPro.titre} numberOfLines={2}>{l.evenement}</Text>
                        <Text style={stylesPro.petit}>{l.auteur}</Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={stylesPro.petit}>{dateJournal(l.date)}</Text>
                        <Text style={styles.action}>{l.action}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        ) : d ? (
          <Acces d={d} hotelId={hotelId!} onModifierRole={setCompte} />
        ) : null}
      </ScrollView>

      {compte ? <FeuilleRole compte={compte} hotelId={hotelId!} onClose={() => setCompte(null)} /> : null}
    </EcranHotel>
  );
}

function Acces({ d, hotelId, onModifierRole }: { d: DonneesSecurite; hotelId: string; onModifierRole: (c: CompteHotel) => void }) {
  const { T } = useT();
  return (
    <View style={{ gap: 14 }}>
      <View style={[stylesPro.carte, { padding: 0, gap: 0 }]}>
        <Text style={[stylesPro.section, { padding: 14 }]}><Tr>Utilisateurs (</Tr>{d.comptes.length})</Text>
        {d.comptes.length === 0 ? (
          <Text style={[stylesPro.vide, { marginBottom: 20 }]}><Tr>Aucun utilisateur trouvé</Tr></Text>
        ) : (
          d.comptes.map((c) => (
            <View key={c.id} style={[styles.evenement, styles.separe]}>
              <View style={styles.initiales}>
                <Text style={styles.initialesTexte}>{`${c.prenom?.[0] ?? ""}${c.nom?.[0] ?? ""}`.toUpperCase() || "?"}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={stylesPro.titre}>{`${c.prenom ?? ""} ${c.nom ?? ""}`.trim() || "—"}</Text>
                {c.email ? <Text style={stylesPro.petit}>{c.email}</Text> : null}
                <Text style={[styles.role, { color: COULEUR_ROLE[c.role] ?? colors.white60 }]}>{c.role}</Text>
              </View>
              <Pressable onPress={() => onModifierRole(c)} style={styles.bouton} accessibilityLabel={T("Modifier le rôle")} hitSlop={6}>
                <Icon name="edit" size={16} color={colors.white} />
              </Pressable>
            </View>
          ))
        )}
      </View>

      <View style={[stylesPro.carte, { padding: 0, gap: 0 }]}>
        <Text style={[stylesPro.section, { padding: 14 }]}><Tr>Paramètres de sécurité</Tr></Text>
        {PARAMETRES.map((p) => (
          <View key={p.libelle} style={[styles.parametre, styles.separe]}>
            <View style={[styles.point, { backgroundColor: p.actif ? VERT : colors.white20 }]} />
            <Text style={[stylesPro.detail, { flex: 1 }]}><Tr>{p.libelle}</Tr></Text>
            <Text style={[styles.statut, p.actif ? { color: VERT, backgroundColor: VERT + "1A" } : null]}>
              <Tr>{p.actif ? "Actif" : "Bientôt disponible"}</Tr>
            </Text>
          </View>
        ))}
      </View>

      <Pointage d={d} hotelId={hotelId} />
      <MotDePasse />
    </View>
  );
}

function Pointage({ d, hotelId }: { d: DonneesSecurite; hotelId: string }) {
  const queryClient = useQueryClient();
  // Valeurs par défaut du site tant que l'hôtel n'a rien réglé.
  const debutBase = d.serviceDebut ?? "08:00";
  const finBase = d.serviceFin ?? "18:00";
  const toleranceBase = d.toleranceRetard ?? 15;
  const [debut, setDebut] = useState(debutBase);
  const [fin, setFin] = useState(finBase);
  const [tolerance, setTolerance] = useState(String(toleranceBase));
  const [occupe, setOccupe] = useState<"horaires" | "tolerance" | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string; cible: "horaires" | "tolerance" } | null>(null);
  const minutes = parseInt(tolerance, 10);

  const recharger = () => queryClient.invalidateQueries({ queryKey: ["pro", "securite", hotelId] });

  const sauverHoraires = async () => {
    if (!HEURE.test(debut) || !HEURE.test(fin)) {
      setRetour({ ok: false, texte: "Format attendu : HH:MM (ex. 08:00).", cible: "horaires" });
      return;
    }
    setOccupe("horaires");
    setRetour(null);
    try {
      await enregistrerHorairesService(hotelId, debut, fin);
      setRetour({ ok: true, texte: "Enregistré", cible: "horaires" });
      recharger();
    } catch {
      setRetour({ ok: false, texte: "Erreur lors de l'enregistrement.", cible: "horaires" });
    } finally {
      setOccupe(null);
    }
  };

  const sauverTolerance = async () => {
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 180) {
      setRetour({ ok: false, texte: "Entre 0 et 180 minutes.", cible: "tolerance" });
      return;
    }
    setOccupe("tolerance");
    setRetour(null);
    try {
      await enregistrerToleranceRetard(hotelId, minutes);
      setRetour({ ok: true, texte: "Enregistré", cible: "tolerance" });
      recharger();
    } catch {
      setRetour({ ok: false, texte: "Erreur lors de l'enregistrement.", cible: "tolerance" });
    } finally {
      setOccupe(null);
    }
  };

  const retourDe = (cible: "horaires" | "tolerance") =>
    retour?.cible === cible ? (
      <Text style={[stylesPro.petit, { color: retour.ok ? VERT : "#EF4444", fontFamily: fonts.interBold }]}><Tr>{retour.texte}</Tr></Text>
    ) : null;

  return (
    <View style={stylesPro.carte}>
      <View style={[styles.parametre, { padding: 0 }]}>
        <View style={styles.pastilleRouge}><Icon name="badge" size={20} color={colors.otelixRed} /></View>
        <Text style={stylesPro.section}><Tr>Pointage du personnel</Tr></Text>
      </View>

      <View style={styles.sousSection}>
        <View style={[styles.parametre, { padding: 0, gap: 6 }]}>
          <Icon name="schedule" size={18} color={colors.otelixRed} />
          <Text style={stylesPro.titre}><Tr>Horaires de service</Tr></Text>
        </View>
        <Text style={stylesPro.petit}>
          <Tr>Pré-remplissent le formulaire d&apos;ajout d&apos;un nouvel employé, et servent de référence pour le pointage de ceux qui n&apos;ont pas d&apos;horaire individuel — sans jamais modifier les horaires déjà réglés sur une fiche employé existante.</Tr>
        </Text>
        <View style={styles.rangee}>
          <View style={{ flex: 1 }}><Field label="Début" value={debut} onChangeText={setDebut} placeholder="08:00" keyboardType="numbers-and-punctuation" maxLength={5} /></View>
          <View style={{ flex: 1 }}><Field label="Fin" value={fin} onChangeText={setFin} placeholder="18:00" keyboardType="numbers-and-punctuation" maxLength={5} /></View>
        </View>
        <Button
          label="Enregistrer"
          variant="secondary"
          loading={occupe === "horaires"}
          disabled={occupe !== null || (debut === debutBase && fin === finBase)}
          onPress={sauverHoraires}
        />
        {retourDe("horaires")}
      </View>

      <View style={styles.sousSection}>
        <View style={[styles.parametre, { padding: 0, gap: 6 }]}>
          <Icon name="timer" size={18} color={colors.otelixRed} />
          <Text style={stylesPro.titre}><Tr>Tolérance de retard</Tr></Text>
        </View>
        <Text style={stylesPro.petit}>
          <Tr>Un employé qui pointe son arrivée plus de ce délai après le début de son shift est marqué &quot;En retard&quot; automatiquement — sans action de votre part.</Tr>
        </Text>
        <Field label="Minutes après le début du shift" value={tolerance} onChangeText={setTolerance} keyboardType="number-pad" maxLength={3} />
        <Button
          label="Enregistrer"
          variant="secondary"
          loading={occupe === "tolerance"}
          disabled={occupe !== null || minutes === toleranceBase}
          onPress={sauverTolerance}
        />
        {retourDe("tolerance")}
        <View style={[styles.parametre, { padding: 0, gap: 6, alignItems: "flex-start" }]}>
          <Icon name="info" size={14} color={colors.white50} />
          <Text style={[stylesPro.petit, { flex: 1 }]}>
            <Tr>Un employé qui ne pointe aucune arrivée de toute la journée est marqué &quot;Absent&quot; automatiquement en soirée.</Tr>
          </Text>
        </View>
      </View>
    </View>
  );
}

function MotDePasse() {
  const [ouvert, setOuvert] = useState(false);
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);

  const modifier = async () => {
    if (!actuel) return setRetour({ ok: false, texte: "Veuillez saisir votre mot de passe actuel." });
    if (nouveau !== confirmation) return setRetour({ ok: false, texte: "Les mots de passe ne correspondent pas." });
    if (nouveau.length < 8) return setRetour({ ok: false, texte: "Minimum 8 caractères." });
    setOccupe(true);
    try {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email;
      if (!email) return setRetour({ ok: false, texte: "Session invalide — reconnectez-vous." });
      // Revérifie le mot de passe actuel avant tout changement (comme le site).
      const { error: erreurConnexion } = await supabase.auth.signInWithPassword({ email, password: actuel });
      if (erreurConnexion) return setRetour({ ok: false, texte: "Mot de passe actuel incorrect." });
      const { error } = await supabase.auth.updateUser({ password: nouveau });
      if (error) return setRetour({ ok: false, texte: error.message });
      setRetour({ ok: true, texte: "Mot de passe mis à jour avec succès !" });
      setActuel("");
      setNouveau("");
      setConfirmation("");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <View style={stylesPro.carte}>
      <View style={stylesPro.ligne}>
        <Text style={stylesPro.section}><Tr>Changer le mot de passe</Tr></Text>
        <Text style={styles.lien} onPress={() => setOuvert((v) => !v)}><Tr>{ouvert ? "Masquer" : "Modifier"}</Tr></Text>
      </View>
      {ouvert ? (
        <View style={{ gap: 12 }}>
          {retour ? (
            <Text style={[styles.retour, { color: retour.ok ? VERT : "#EF4444", backgroundColor: (retour.ok ? VERT : "#EF4444") + "1A" }]}>
              <Tr>{retour.texte}</Tr>
            </Text>
          ) : null}
          <Field label="Mot de passe actuel" secure value={actuel} onChangeText={setActuel} />
          <Field label="Nouveau mot de passe" secure value={nouveau} onChangeText={setNouveau} />
          <Field label="Confirmer le mot de passe" secure value={confirmation} onChangeText={setConfirmation} />
          <Button label="Mettre à jour" icon="lock-reset" loading={occupe} disabled={occupe || !actuel || !nouveau || !confirmation} onPress={modifier} />
        </View>
      ) : null}
    </View>
  );
}

function FeuilleRole({ compte, hotelId, onClose }: { compte: CompteHotel; hotelId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState(compte.role);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const enregistrer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await changerRole(compte.id, role);
      await queryClient.invalidateQueries({ queryKey: ["pro", "securite", hotelId] });
      onClose();
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : "Erreur lors de la mise à jour.");
    } finally {
      setOccupe(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title="Modifier le rôle" subtitle={`${compte.prenom ?? ""} ${compte.nom ?? ""}`.trim()} icon="manage-accounts">
      <View style={{ gap: 8 }}>
        {ROLES.map((r) => {
          const actif = r === role;
          return (
            <Pressable key={r} onPress={() => setRole(r)} style={[styles.choixRole, actif && styles.choixRoleActif]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.role, { color: COULEUR_ROLE[r] ?? colors.white, fontSize: 14 }]}>{r}</Text>
                <Text style={stylesPro.petit}>{(PERMISSIONS[r] ?? []).slice(0, 2).join(" · ")}</Text>
              </View>
              {actif ? <Icon name="check-circle" size={20} color={colors.otelixRed} /> : null}
            </Pressable>
          );
        })}
        {erreur ? <Text style={{ color: "#EF4444", fontFamily: fonts.inter, fontSize: 13 }}>{erreur}</Text> : null}
        <Button label="Enregistrer" loading={occupe} disabled={occupe || role === compte.role} onPress={enregistrer} />
        <Button label="Annuler" variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}

function Kpi({ libelle, valeur, icone, couleur }: { libelle: string; valeur: number; icone: IconName; couleur: string }) {
  return (
    <View style={[stylesPro.carte, styles.kpi]}>
      <View style={[styles.pastilleIcone, { backgroundColor: couleur + "1A" }]}>
        <Icon name={icone} size={20} color={couleur} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
        <Text style={[styles.kpiValeur, { color: couleur }]}>{valeur}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  etat: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  etatTexte: { fontFamily: fonts.interBold, fontSize: 13 },
  kpis: { flexDirection: "row", gap: 10 },
  kpi: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  kpiValeur: { fontFamily: fonts.syneBold, fontSize: 20 },
  pastilleIcone: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  evenement: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  separe: { borderTopWidth: 1, borderTopColor: colors.white08 },
  action: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10, marginTop: 2 },
  initiales: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  initialesTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  role: { fontFamily: fonts.interBold, fontSize: 12, textTransform: "capitalize" },
  bouton: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  parametre: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  point: { width: 8, height: 8, borderRadius: 4 },
  statut: { color: colors.white60, backgroundColor: colors.white08, fontFamily: fonts.interBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: "hidden" },
  pastilleRouge: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.otelixRed + "1A", alignItems: "center", justifyContent: "center" },
  sousSection: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.white08 },
  rangee: { flexDirection: "row", gap: 10 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 13 },
  retour: { fontFamily: fonts.interBold, fontSize: 13, padding: 10, borderRadius: 10, overflow: "hidden" },
  choixRole: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: colors.white10, backgroundColor: colors.card },
  choixRoleActif: { borderColor: colors.otelixRed, backgroundColor: colors.otelixRed + "10" },
});
