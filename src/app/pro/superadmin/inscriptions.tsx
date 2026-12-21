import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { EcranSuperadmin, fcfa } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { annulerInscriptionSA, useDossiersPaiementSA, useInscriptionsSA, type DossierPaiementSA } from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const ORANGE = "#C2650F";
const OR = colors.hospitalityGold;

function heuresEcoulees(createdAt: string): number {
  return Math.floor((Date.now() - new Date(createdAt).getTime()) / 3_600_000);
}

type Onglet = "validation" | "paiement";

/**
 * Inscriptions — portage de web/app/superadmin/inscriptions : dossiers à
 * valider (pièce d'identité fournie) et dossiers dont le plan payant n'a
 * jamais été payé (annulables pour libérer l'email).
 */
export default function SuperadminInscriptions() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const [onglet, setOnglet] = useState<Onglet>("validation");
  const inscriptions = useInscriptionsSA();
  const paiements = useDossiersPaiementSA();
  const [cible, setCible] = useState<DossierPaiementSA | null>(null);

  const liste = inscriptions.data ?? [];
  const dossiers = paiements.data ?? [];
  const enRetard = liste.filter((i) => heuresEcoulees(i.created_at) >= 24).length;

  const delai = (h: number) =>
    h < 24
      ? { texte: T("Depuis {h}h", { h: String(h) }), retard: false }
      : { texte: T("Depuis {j}j — au-delà de l'objectif 24h", { j: String(Math.floor(h / 24)) }), retard: true };

  return (
    <EcranSuperadmin titre="Inscriptions" chargement={inscriptions.isLoading} erreur={inscriptions.error} onReessayer={() => inscriptions.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={inscriptions.isRefetching || paiements.isRefetching}
            onRefresh={() => { inscriptions.refetch(); paiements.refetch(); }}
            tintColor={colors.white}
          />
        }
      >
        <Text style={styles.intro}>
          {onglet === "validation"
            ? T("Hôtels et résidences meublées à examiner — pièce d'identité fournie, en attente d'approbation ou de rejet.")
            : T("Plan payant choisi à l'inscription mais jamais payé — invisibles du superadmin tant qu'aucun paiement n'est confirmé. Annulez un dossier pour libérer immédiatement l'email associé (sinon nettoyé automatiquement après 48h).")}
        </Text>

        <Puces<Onglet>
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { cle: "validation", libelle: "En attente de validation", nombre: liste.length || undefined },
            { cle: "paiement", libelle: "En attente de paiement", nombre: dossiers.length || undefined },
          ]}
        />

        {onglet === "validation" ? (
          <>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Stat icone="apartment" titre="En attente" valeur={liste.length} sous="dossier(s) à examiner" fond="#9a4f0b" />
              {enRetard > 0 ? <Stat icone="warning" titre="Objectif dépassé" valeur={enRetard} sous="au-delà de 24h" fond={colors.error} /> : null}
            </View>
            <View style={styles.bloc}>
              <Text style={styles.compte}>{liste.length} {liste.length > 1 ? T("dossiers") : T("dossier")}</Text>
              {liste.length === 0 ? (
                <Vide texte="Aucune inscription en attente — tout est à jour." />
              ) : (
                liste.map((i) => {
                  const d = delai(heuresEcoulees(i.created_at));
                  return (
                    <View key={i.id} style={styles.ligne}>
                      <View style={[styles.rond, { backgroundColor: `${ORANGE}1A` }]}><Icon name="apartment" size={18} color={ORANGE} /></View>
                      <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                        <Text style={styles.nom} numberOfLines={1}>{i.nom}</Text>
                        <Text style={styles.detail} numberOfLines={2}>
                          {i.type_etablissement ?? "—"} · {[i.ville, i.pays].filter(Boolean).join(", ")}{i.ownerName ? ` · ${i.ownerName}` : ""}
                        </Text>
                        <View style={[styles.pastille, { backgroundColor: d.retard ? "rgba(186,26,26,0.15)" : `${ORANGE}1A` }]}>
                          <Text style={[styles.pastilleTexte, { color: d.retard ? "#f87171" : "#E08A3C" }]}>{d.texte}</Text>
                        </View>
                        <Button label="Examiner le dossier" onPress={() => router.push(`/pro/superadmin/hotel/${i.id}` as never)} />
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </>
        ) : paiements.isLoading ? (
          <ActivityIndicator color={colors.otelixRed} style={{ marginTop: 24 }} />
        ) : (
          <View style={styles.bloc}>
            <Text style={styles.compte}>{dossiers.length} {dossiers.length > 1 ? T("dossiers") : T("dossier")}</Text>
            {dossiers.length === 0 ? (
              <Vide texte="Aucun dossier en attente de paiement." />
            ) : (
              dossiers.map((d) => (
                <View key={d.id} style={styles.ligne}>
                  <View style={[styles.rond, { backgroundColor: `${OR}1A` }]}><Icon name="apartment" size={18} color={OR} /></View>
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <Text style={styles.nom} numberOfLines={1}>{d.nom}</Text>
                    <Text style={styles.detail} numberOfLines={2}>{d.email ?? "—"} · {[d.ville, d.pays].filter(Boolean).join(", ")}</Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      <View style={[styles.pastille, { backgroundColor: `${OR}1A` }]}>
                        <Text style={[styles.pastilleTexte, { color: OR }]}>
                          {d.planNom}{d.planPrix != null ? ` · ${fcfa(d.planPrix)}/${T("mois")}` : ""}
                        </Text>
                      </View>
                      <Text style={styles.petit}>{T("Depuis {h}h", { h: String(heuresEcoulees(d.created_at)) })}</Text>
                    </View>
                    <Button label="Annuler l'inscription" variant="secondary" onPress={() => setCible(d)} />
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {cible ? <FeuilleAnnulation dossier={cible} onClose={() => setCible(null)} onFait={() => { setCible(null); paiements.refetch(); }} /> : null}
    </EcranSuperadmin>
  );
}

function FeuilleAnnulation({ dossier, onClose, onFait }: { dossier: DossierPaiementSA; onClose: () => void; onFait: () => void }) {
  const { T } = useT();
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const annuler = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await annulerInscriptionSA(dossier.id);
      onFait();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Erreur réseau — l'annulation n'a pas été enregistrée."));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Annuler l'inscription" subtitle={dossier.nom} icon="cancel">
      <Text style={styles.detail}>
        {T("Le compte, les documents et l'accès seront définitivement supprimés. L'email")} <Text style={styles.gras}>{dossier.email}</Text>{" "}
        {T("redeviendra disponible pour une nouvelle inscription.")}
      </Text>
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Retour" variant="secondary" disabled={occupe} onPress={onClose} style={{ flex: 1 }} />
        <Button label="Confirmer l'annulation" loading={occupe} onPress={annuler} style={{ flex: 1, backgroundColor: colors.error }} />
      </View>
    </Sheet>
  );
}

function Stat({ icone, titre, valeur, sous, fond }: { icone: IconName; titre: string; valeur: number; sous: string; fond: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: fond }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View style={styles.statRond}><Icon name={icone} size={18} color={colors.white} /></View>
        <Text style={styles.statTitre}><Tr>{titre}</Tr></Text>
      </View>
      <Text style={styles.statValeur}>{valeur}</Text>
      <Text style={styles.statSous}><Tr>{sous}</Tr></Text>
    </View>
  );
}

function Vide({ texte }: { texte: string }) {
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 32 }}>
      <Icon name="apartment" size={44} color={colors.white20} />
      <Text style={styles.detail}><Tr>{texte}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  stat: { flex: 1, borderRadius: 18, padding: 14, gap: 8 },
  statRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statTitre: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  statSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  bloc: { borderRadius: 20, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10, paddingHorizontal: 14 },
  compte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13, paddingVertical: 12 },
  ligne: { flexDirection: "row", gap: 12, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rond: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, lineHeight: 18 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  gras: { color: colors.white, fontFamily: fonts.interSemiBold },
  pastille: { alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
});
