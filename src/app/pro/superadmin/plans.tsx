import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { enregistrerPlanSA, supprimerPlanSA, usePlansConfigSA, type BrouillonPlanSA, type PlanConfigSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const SLUG_RE = /^[a-z0-9-]{2,30}$/;
const VIDE: BrouillonPlanSA = { id: "", nom: "", prix_mensuel: 0, prix_trimestriel: 0, prix_annuel: 0, description: "", features: [], commission_taux: 0, nb_chambres_max: null };
const fmt = (n: number) => n.toLocaleString("fr-FR");
const nombre = (t: string) => Number(t.replace(/[^\d.,]/g, "").replace(",", ".")) || 0;

/** Plans & Tarifs — portage de web/app/superadmin/plans. */
export default function SuperadminPlans() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = usePlansConfigSA();
  const [brouillon, setBrouillon] = useState<BrouillonPlanSA | null>(null);
  const [creation, setCreation] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = (p: PlanConfigSA | null) => {
    setErreur(null);
    setCreation(!p);
    setBrouillon(
      p
        ? {
            id: p.id,
            nom: p.nom,
            prix_mensuel: p.prix_mensuel,
            prix_trimestriel: p.prix_trimestriel ?? null,
            prix_annuel: p.prix_annuel ?? null,
            description: p.description ?? "",
            features: [...p.features],
            commission_taux: p.commission_taux,
            nb_chambres_max: p.nb_chambres_max,
          }
        : { ...VIDE },
    );
  };
  const maj = (champ: Partial<BrouillonPlanSA>) => setBrouillon((b) => (b ? { ...b, ...champ } : b));

  const enregistrer = async () => {
    if (!brouillon) return;
    setErreur(null);
    if (creation && !SLUG_RE.test(brouillon.id)) return setErreur(T("Identifiant invalide — minuscules, chiffres, tirets, 2 à 30 caractères."));
    if (!brouillon.nom.trim()) return setErreur(T("Le nom du plan est requis."));
    setEnvoi(true);
    try {
      await enregistrerPlanSA(brouillon, creation);
      await qc.invalidateQueries({ queryKey: ["superadmin", "plans-config-complet"] });
      qc.invalidateQueries({ queryKey: ["superadmin", "plans-config"] });
      alerte(creation ? `${T("Plan")} "${brouillon.nom}" ${T("créé avec succès.")}` : `${T("Plan")} "${brouillon.nom}" ${T("mis à jour avec succès.")}`);
      setBrouillon(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : T("Erreur lors de l'enregistrement :"));
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = (p: PlanConfigSA) =>
    alerte("Supprimer ce plan ?", `${T("Êtes-vous sûr de vouloir supprimer le plan")} « ${p.nom} » ? ${T("Cette action est irréversible.")}`, [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await supprimerPlanSA(p.id);
            await qc.invalidateQueries({ queryKey: ["superadmin", "plans-config-complet"] });
            alerte(`${T("Plan")} "${p.nom}" ${T("supprimé.")}`);
          } catch (e) {
            alerte("Erreur lors de la suppression.", e instanceof Error ? e.message : undefined);
          }
        },
      },
    ]);

  return (
    <EcranSuperadmin titre="Plans & Tarifs" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Plans & Tarifs"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Gérez les prix et fonctionnalités des plans. Les changements s'appliquent immédiatement sur toute la plateforme."}</Tr></Text>
        </View>
        <Button label={T("Créer un nouveau plan")} icon="add" onPress={() => ouvrir(null)} />

        {(q.data ?? []).map((p) => {
          const prestige = p.id === "prestige";
          return (
            <View key={p.id} style={[styles.carte, prestige && { borderColor: COULEURS_SA.bleu, borderWidth: 2 }]}>
              {prestige ? (
                <View style={styles.premium}>
                  <Icon name="emoji-events" size={13} color={COULEURS_SA.bleu} />
                  <Text style={styles.premiumTexte}><Tr>{"Premium"}</Tr></Text>
                </View>
              ) : null}
              <Text style={styles.nom}>{p.nom}</Text>
              {p.description ? <Text style={styles.petit}>{p.description}</Text> : null}
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 8 }}>
                <Text style={styles.prix}>{fmt(p.prix_mensuel)}</Text>
                <Text style={styles.petit}>FCFA / {T("mois")}</Text>
              </View>
              {p.prix_trimestriel || p.prix_annuel ? (
                <View style={styles.encart}>
                  <View style={styles.entre}>
                    <Text style={styles.petit}>{T("3 mois")} :</Text>
                    <Text style={styles.valeur}>{p.prix_trimestriel ? `${fmt(p.prix_trimestriel)} FCFA` : "—"}</Text>
                  </View>
                  <View style={styles.entre}>
                    <Text style={styles.petit}>{T("1 an (par an)")} :</Text>
                    <Text style={styles.valeur}>{p.prix_annuel ? `${fmt(p.prix_annuel)} FCFA` : "—"}</Text>
                  </View>
                </View>
              ) : null}
              <View style={styles.puces}>
                <Text style={styles.puce}>{T("Commission")} : {(p.commission_taux * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })}%</Text>
                <Text style={styles.puce}>{T("Chambres")} : {p.nb_chambres_max ?? T("illimité")}</Text>
              </View>
              <View style={{ gap: 6, marginTop: 6 }}>
                {p.features.map((f, i) => (
                  <View key={`${p.id}-${i}`} style={{ flexDirection: "row", gap: 8 }}>
                    <Icon name="check-circle" size={16} color={COULEURS_SA.emeraude} />
                    <Text style={[styles.texte, { flex: 1 }]}>{f}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                <Button label={T("Modifier ce plan")} icon="edit" onPress={() => ouvrir(p)} style={{ flex: 1 }} />
                <Pressable onPress={() => supprimer(p)} style={styles.supprimer} accessibilityLabel={T("Supprimer ce plan")}>
                  <Icon name="delete" size={18} color={colors.error} />
                </Pressable>
              </View>
              <Text style={[styles.petit, { textAlign: "center", marginTop: 8 }]}>
                {T("Dernière modif. :")}{" "}
                {new Date(p.updated_at).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </Text>
            </View>
          );
        })}

        <View style={styles.info}>
          <Icon name="info-outline" size={18} color={colors.white60} />
          <Text style={[styles.petit, { flex: 1, lineHeight: 16 }]}>
            {T('Ces tarifs sont utilisés automatiquement dans : la barre latérale admin (bannière "Passer à OTELIX PRESTIGE"), la page de mise à niveau, le formulaire d\'inscription, et les pages d\'abonnement. Toute modification ici se répercute partout.')}
          </Text>
        </View>
      </ScrollView>

      <Sheet
        visible={Boolean(brouillon)}
        onClose={() => setBrouillon(null)}
        title={creation ? T("Créer un nouveau plan") : `${T("Modifier")} — ${brouillon?.nom ?? ""}`}
        icon="sell"
      >
        {brouillon ? (
          <View style={{ gap: 12 }}>
            {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
            {creation ? (
              <View style={{ gap: 4 }}>
                <Field label={T("Identifiant (slug)")} value={brouillon.id} placeholder="ex: business" autoCapitalize="none" onChangeText={(t) => maj({ id: t.trim().toLowerCase() })} />
                <Text style={[styles.petit, brouillon.id && !SLUG_RE.test(brouillon.id) ? { color: colors.error } : null]}>
                  {T("Minuscules, chiffres, tirets uniquement — 2 à 30 caractères. Utilisé comme identifiant technique, non modifiable ensuite.")}
                </Text>
              </View>
            ) : null}
            <Field label={T("Nom du plan")} value={brouillon.nom} onChangeText={(t) => maj({ nom: t })} />
            <Field label={T("Prix mensuel (FCFA)")} value={String(brouillon.prix_mensuel || "")} keyboardType="number-pad" onChangeText={(t) => maj({ prix_mensuel: nombre(t) })} />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field label={T("Prix 3 mois (FCFA)")} placeholder="ex: 500000" value={brouillon.prix_trimestriel ? String(brouillon.prix_trimestriel) : ""} keyboardType="number-pad" onChangeText={(t) => maj({ prix_trimestriel: t ? nombre(t) : null })} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label={T("Prix 1 an (FCFA)")} placeholder="ex: 2000000" value={brouillon.prix_annuel ? String(brouillon.prix_annuel) : ""} keyboardType="number-pad" onChangeText={(t) => maj({ prix_annuel: t ? nombre(t) : null })} />
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label={T("Commission (%)")}
                  defaultValue={String(Math.round(brouillon.commission_taux * 1000) / 10)}
                  keyboardType="decimal-pad"
                  onChangeText={(t) => maj({ commission_taux: Math.min(100, nombre(t)) / 100 })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={T("Chambres max")}
                  placeholder={T("vide = illimité")}
                  value={brouillon.nb_chambres_max ? String(brouillon.nb_chambres_max) : ""}
                  keyboardType="number-pad"
                  onChangeText={(t) => maj({ nb_chambres_max: t.trim() === "" ? null : Math.max(1, nombre(t)) })}
                />
              </View>
            </View>
            <Field label={T("Description courte")} value={brouillon.description} multiline onChangeText={(t) => maj({ description: t })} />
            <Text style={styles.label}><Tr>{"Fonctionnalités incluses"}</Tr></Text>
            {brouillon.features.map((f, i) => (
              <View key={`f-${i}`} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <TextInput
                  value={f}
                  onChangeText={(t) => maj({ features: brouillon.features.map((x, j) => (j === i ? t : x)) })}
                  style={styles.saisie}
                  placeholderTextColor={colors.white50}
                />
                <Pressable onPress={() => maj({ features: brouillon.features.filter((_, j) => j !== i) })} hitSlop={8}>
                  <Icon name="close" size={18} color={colors.error} />
                </Pressable>
              </View>
            ))}
            <Pressable onPress={() => maj({ features: [...brouillon.features, ""] })} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Icon name="add" size={16} color={colors.otelixRed} />
              <Text style={styles.lien}><Tr>{"Ajouter une fonctionnalité"}</Tr></Text>
            </Pressable>
            <Button
              label={creation ? (envoi ? T("Création…") : T("Créer le plan")) : envoi ? T("Enregistrement…") : T("Enregistrer")}
              icon={creation ? "add" : "check"}
              loading={envoi}
              onPress={enregistrer}
            />
          </View>
        ) : null}
      </Sheet>
    </EcranSuperadmin>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  carte: { padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.white10, backgroundColor: "rgba(16,18,26,0.85)", gap: 4 },
  premium: { position: "absolute", top: 14, right: 14, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "rgba(59,111,217,0.15)" },
  premiumTexte: { color: COULEURS_SA.bleu, fontFamily: fonts.interBold, fontSize: 11 },
  nom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18, paddingRight: 90 },
  prix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 30 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  texte: { color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  valeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  entre: { flexDirection: "row", justifyContent: "space-between" },
  encart: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.white08, marginTop: 6 },
  puces: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  puce: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.white08, overflow: "hidden" },
  supprimer: { width: 48, borderRadius: 12, borderWidth: 1, borderColor: "rgba(229,0,10,0.3)", alignItems: "center", justifyContent: "center" },
  info: { flexDirection: "row", gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.white08 },
  erreur: { color: colors.error, fontFamily: fonts.interSemiBold, fontSize: 12, padding: 10, borderRadius: 10, backgroundColor: "rgba(229,0,10,0.1)", overflow: "hidden" },
  label: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  saisie: { flex: 1, height: 42, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.inter, fontSize: 13 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 12 },
});
