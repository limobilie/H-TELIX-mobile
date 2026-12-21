import { useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CarteSA, COULEURS_SA, dateCourte, DEGRADE_HEROS, EcranSuperadmin, initiales } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, OPERATEURS } from "@/hooks/commercial";
import {
  annulerCommissionPayeeSA,
  creerPayoutSA,
  majUtilisateurSA,
  marquerCommissionPayeeSA,
  reinitialiserPinSA,
  statsCommerciauxSA,
  supprimerUtilisateurSA,
  useCommerciauxSA,
  useFicheUtilisateurSA,
} from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const messageErreur = (e: unknown, defaut: string) => (e instanceof ApiError && e.status > 0 ? e.message : defaut);

/**
 * Fiche d'un commercial — portage de web/app/superadmin/commerciaux/[id] :
 * profil, réinitialisation du PIN, indicateurs, hôtels parrainés, réseau,
 * historique des commissions, paiement du mois et gestion du compte.
 */
export default function FicheCommercialSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useCommerciauxSA();
  // Statut de suspension : non renvoyé par la liste, lu sur la fiche utilisateur (comme le web).
  const fiche = useFicheUtilisateurSA(id);
  const suspendu = Boolean(fiche.data?.profile?.suspendu);

  const [pinOuvert, setPinOuvert] = useState(false);
  const [pin, setPin] = useState("");
  const [occupe, setOccupe] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurPaiement, setErreurPaiement] = useState<string | null>(null);
  const [suppression, setSuppression] = useState(false);

  const mois = moisCourant();
  const stats = useMemo(() => (q.data ? statsCommerciauxSA(q.data, mois) : []), [q.data, mois]);
  const parId = useMemo(() => new Map(stats.map((s) => [s.id, s])), [stats]);
  const c = id ? parId.get(id) : undefined;

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin"] });

  const action = async (cle: string, f: () => Promise<unknown>, defaut: string, surErreur = setErreur) => {
    setOccupe(cle);
    surErreur(null);
    try {
      await f();
      await recharger();
      return true;
    } catch (e) {
      surErreur(messageErreur(e, T(defaut)));
      return false;
    } finally {
      setOccupe(null);
    }
  };

  if (!q.isLoading && !q.error && !c) {
    return (
      <EcranSuperadmin titre="Commercial" chargement={false} erreur={null} onReessayer={() => q.refetch()}>
        <Message icon="person-off" title="Commercial introuvable." actionLabel="Retour à la liste" onAction={() => router.back()} />
      </EcranSuperadmin>
    );
  }

  const nomComplet = c ? `${c.prenom} ${c.nom}` : "";
  const op = c ? OPERATEURS.find((o) => o.value === c.operateur_paiement) : undefined;
  const commissionsRecentes = c ? [...c.commissions].sort((a, b) => b.mois.localeCompare(a.mois)).slice(0, 12) : [];

  const confirmerPin = async () => {
    if (!c) return;
    if (pin.length !== 4) return setErreur(T("4 chiffres requis."));
    const ok = await action("pin", () => reinitialiserPinSA(c.id, pin), "Échec de la réinitialisation.");
    if (ok) {
      setPinOuvert(false);
      setPin("");
    }
  };

  return (
    <EcranSuperadmin titre={nomComplet || "Commercial"} chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      {c ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); fiche.refetch(); }} tintColor={colors.white} />}
        >
          {erreur ? (
            <View style={styles.erreurBloc}>
              <Icon name="warning" size={16} color="#f87171" />
              <Text style={styles.erreur}>{erreur}</Text>
            </View>
          ) : null}

          <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heros}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <View style={styles.avatar}><Text style={styles.avatarTexte}>{initiales(nomComplet)}</Text></View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.herosNom} numberOfLines={2}>{nomComplet}</Text>
                <View style={styles.rang}>
                  <View style={styles.herosPastille}><Text style={[styles.herosPastilleTexte, { letterSpacing: 0.5 }]}>{c.code_commercial}</Text></View>
                  {c.ville || c.pays ? (
                    <View style={styles.herosPastille}><Text style={styles.herosPastilleTexte}>{[c.ville, c.pays].filter(Boolean).join(", ")}</Text></View>
                  ) : null}
                  {suspendu ? <View style={styles.herosPastille}><Text style={styles.herosPastilleTexte}>{T("Suspendu")}</Text></View> : null}
                </View>
              </View>
            </View>
            {pinOuvert ? (
              <View style={styles.rang}>
                <TextInput
                  value={pin}
                  onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))}
                  keyboardType="number-pad"
                  maxLength={4}
                  secureTextEntry
                  placeholder={T("Nouveau PIN (4 chiffres)")}
                  placeholderTextColor={colors.white60}
                  style={styles.champPin}
                />
                <BoutonHeros icone="check" libelle={occupe === "pin" ? "…" : "Confirmer"} desactive={occupe !== null} onPress={confirmerPin} />
                <BoutonHeros icone="close" libelle="Annuler" sombre onPress={() => { setPinOuvert(false); setPin(""); }} />
              </View>
            ) : (
              <BoutonHeros icone="shield" libelle="Réinitialiser le PIN" onPress={() => setPinOuvert(true)} />
            )}
          </LinearGradient>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            <Stat icone="apartment" valeur={`${c.totalHotels}`} sous={`(${c.hotelsActifs} ${T("actif(s)")})`} libelle="Hôtels parrainés" fond="#23468f" />
            <Stat icone="payments" valeur={montantLocal(c.gainsCeMois, c.pays)} libelle="Gains ce mois" fond="#0b6b4f" />
            <Stat icone="payments" valeur={montantLocal(c.gainsTotal, c.pays)} libelle="Gains totaux" fond="#12141D" />
            <Stat
              icone="person"
              valeur={`${c.filleuls.length}`}
              libelle={c.gainsReseau > 0 ? `${T("Filleuls")} · ${montantLocal(c.gainsReseau, c.pays)} ${T("réseau")}` : "Filleuls"}
              fond="#8a0006"
            />
          </ScrollView>

          <CarteSA titre="Paiement du mois en cours">
            <Text style={[styles.detail, op && { color: op.couleur }]}>{op ? op.label : T("Opérateur non renseigné")}</Text>
            <Text style={styles.detail}>{c.telephone ?? "—"}</Text>
            <Text style={styles.grosMontant}>{montantLocal(c.gainsCeMois, c.pays)}</Text>
            {c.gainsCeMois > 0 ? (
              c.paiementCeMois ? (
                <View style={{ gap: 8 }}>
                  <View style={[styles.pastille, { backgroundColor: `${COULEURS_SA.emeraude}22`, alignSelf: "flex-start", flexDirection: "row", gap: 5 }]}>
                    <Icon name="check-circle" size={14} color={COULEURS_SA.emeraude} />
                    <Text style={[styles.pastilleTexte, { color: COULEURS_SA.emeraude }]}>
                      {T("Payé le")} {dateCourte(c.paiementCeMois.paye_le)}
                    </Text>
                  </View>
                  <Pressable
                    disabled={occupe !== null}
                    onPress={() => action("paiement", () => annulerCommissionPayeeSA(c.id, mois), "Échec.", setErreurPaiement)}
                  >
                    <Text style={styles.lienDiscret}>{occupe === "paiement" ? "…" : T("Annuler le paiement")}</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <Button
                    label="Payer maintenant"
                    icon="payments"
                    loading={occupe === "jeko"}
                    disabled={occupe !== null || !c.operateur_paiement || !c.telephone}
                    onPress={() =>
                      action(
                        "jeko",
                        () =>
                          creerPayoutSA({
                            type: "commission_commercial",
                            destinataireId: c.id,
                            destinataireNom: nomComplet,
                            destinataireTelephone: c.telephone,
                            operateur: c.operateur_paiement,
                            montant: c.gainsCeMois,
                            referenceInterne: `${c.id}:${mois}`,
                            description: `Commission ${mois} — ${nomComplet}`,
                          }),
                        "Échec du paiement.",
                        setErreurPaiement,
                      )
                    }
                  />
                  {!c.operateur_paiement || !c.telephone ? <Text style={styles.petit}><Tr>{"Opérateur et téléphone requis"}</Tr></Text> : null}
                  <Button
                    label="Marquer payé manuellement"
                    variant="secondary"
                    loading={occupe === "paiement"}
                    disabled={occupe !== null}
                    onPress={() => action("paiement", () => marquerCommissionPayeeSA(c.id, mois, c.gainsCeMois), "Échec.", setErreurPaiement)}
                  />
                </View>
              )
            ) : null}
            {erreurPaiement ? <Text style={styles.erreur}>{erreurPaiement}</Text> : null}
          </CarteSA>

          <CarteSA titre="Informations">
            <Info libelle="Téléphone" valeur={c.telephone || "—"} />
            <Info libelle="Opérateur mobile money" valeur={op ? op.label : "—"} />
            <Info libelle="Ville / Commune" valeur={[c.ville, c.commune].filter(Boolean).join(" / ") || "—"} />
            <Info libelle="Pays" valeur={c.pays || "—"} />
            <Info libelle="Inscrit le" valeur={dateCourte(c.created_at)} />
            {c.parrain ? (
              <Pressable onPress={() => router.push(`/pro/superadmin/commercial/${c.parrain?.id}` as never)} style={styles.info}>
                <Text style={styles.infoLibelle}><Tr>{"Parrainé par"}</Tr></Text>
                <Text style={[styles.infoValeur, { color: colors.otelixRed }]}>
                  {c.parrain.prenom} {c.parrain.nom} ({c.parrain.code_commercial})
                </Text>
              </Pressable>
            ) : null}
          </CarteSA>

          <CarteSA titre="Hôtels parrainés">
            {c.parrainages.length === 0 ? (
              <Text style={styles.vide}><Tr>{"Aucun hôtel parrainé pour le moment."}</Tr></Text>
            ) : (
              c.parrainages.map((p, i) => {
                const actif = p.hotels?.statut === "actif";
                const coul = actif ? COULEURS_SA.emeraude : colors.error;
                return (
                  <Pressable key={`${p.hotel_id}-${i}`} onPress={() => router.push(`/pro/superadmin/hotel/${p.hotel_id}` as never)} style={styles.ligne}>
                    <View style={[styles.rond, { backgroundColor: `${COULEURS_SA.bleu}22` }]}><Icon name="apartment" size={16} color={COULEURS_SA.bleu} /></View>
                    <Text style={styles.nomLigne} numberOfLines={1}>{p.hotels?.nom ?? T("Hôtel inconnu")}</Text>
                    <View style={[styles.pastille, { backgroundColor: `${coul}22` }]}>
                      <Text style={[styles.pastilleTexte, { color: coul }]}>{actif ? T("Actif") : T("Suspendu")}</Text>
                    </View>
                    <Text style={styles.petit}>{dateCourte(p.created_at)}</Text>
                  </Pressable>
                );
              })
            )}
          </CarteSA>

          <CarteSA titre={`${T("Réseau")} · ${c.filleuls.length} ${T("filleul(s)")}`}>
            {c.filleuls.length === 0 ? (
              <Text style={styles.vide}><Tr>{"Aucun filleul pour le moment."}</Tr></Text>
            ) : (
              c.filleuls.map((f) => {
                const s = parId.get(f.id);
                return (
                  <Pressable key={f.id} onPress={() => router.push(`/pro/superadmin/commercial/${f.id}` as never)} style={styles.ligne}>
                    <View style={[styles.rond, { backgroundColor: "rgba(229,0,10,0.12)" }]}><Icon name="person" size={16} color={colors.otelixRed} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nomLigne} numberOfLines={1}>{f.prenom} {f.nom}</Text>
                      <Text style={styles.petit}>{f.code_commercial}</Text>
                    </View>
                    {s ? (
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={styles.montant}>{s.totalHotels} {T("hôtel(s)")}</Text>
                        <Text style={styles.petit}>{montantLocal(s.gainsCeMois, f.pays)} {T("ce mois")}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </CarteSA>

          <CarteSA titre="Historique des commissions">
            {commissionsRecentes.length === 0 ? (
              <Text style={styles.vide}><Tr>{"Aucune commission enregistrée pour le moment."}</Tr></Text>
            ) : (
              commissionsRecentes.map((k, i) => (
                <View key={i} style={styles.ligne}>
                  <Text style={[styles.nomLigne, { color: colors.white60, fontFamily: fonts.inter, textTransform: "capitalize" }]}>
                    {new Date(k.mois).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} · {k.type === "reseau" ? T("réseau") : T("direct")}
                  </Text>
                  <Text style={styles.montant}>{montantLocal(k.montant_fcfa, c.pays)}</Text>
                </View>
              ))
            )}
          </CarteSA>

          <CarteSA titre="Compte">
            <View style={{ gap: 8 }}>
              <Button
                label={suspendu ? "Réactiver le compte" : "Suspendre le compte"}
                variant={suspendu ? "primary" : "secondary"}
                loading={occupe === "suspension"}
                disabled={occupe !== null || fiche.isLoading}
                style={suspendu ? { backgroundColor: COULEURS_SA.emeraude } : undefined}
                onPress={() => action("suspension", () => majUtilisateurSA(c.id, { suspendu: !suspendu }), "Échec.")}
              />
              <Button label="Supprimer le compte" onPress={() => setSuppression(true)} style={{ backgroundColor: colors.error }} />
            </View>
          </CarteSA>
        </ScrollView>
      ) : null}

      {suppression && c ? (
        <FeuilleSuppression
          id={c.id}
          nomComplet={nomComplet}
          onClose={() => setSuppression(false)}
          onSupprime={() => {
            setSuppression(false);
            recharger();
            router.back();
          }}
        />
      ) : null}
    </EcranSuperadmin>
  );
}

function FeuilleSuppression({ id, nomComplet, onClose, onSupprime }: { id: string; nomComplet: string; onClose: () => void; onSupprime: () => void }) {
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
      setErreur(messageErreur(e, T("Échec.")));
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Supprimer le commercial" subtitle={nomComplet} icon="delete-forever">
      <Text style={styles.detail}><Tr>{"Supprimer définitivement ce compte ? Cette action est irréversible."}</Tr></Text>
      <Field label={T("Tapez {nom} pour confirmer", { nom: nomComplet })} value={texte} onChangeText={setTexte} placeholder={nomComplet} autoCapitalize="none" autoCorrect={false} />
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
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

function Stat({ icone, valeur, sous, libelle, fond }: { icone: IconName; valeur: string; sous?: string; libelle: string; fond: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: fond }]}>
      <View style={styles.statRond}><Icon name={icone} size={18} color={colors.white} /></View>
      <Text style={styles.statValeur} numberOfLines={1} adjustsFontSizeToFit>
        {valeur} {sous ? <Text style={styles.statSous}>{sous}</Text> : null}
      </Text>
      <Text style={styles.statLibelle}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Info({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoLibelle}><Tr>{libelle}</Tr></Text>
      <Text style={styles.infoValeur}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  erreurBloc: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.1)" },
  erreur: { flexShrink: 1, color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
  heros: { borderRadius: 20, padding: 18, gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  avatarTexte: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  herosNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  herosPastille: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.white15 },
  herosPastilleTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  boutonHeros: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.white15 },
  boutonHerosTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  champPin: { flexGrow: 1, minWidth: 140, height: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.25)", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15, letterSpacing: 4 },
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  stat: { width: 170, borderRadius: 18, padding: 14, gap: 6 },
  statRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  statValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 20 },
  statSous: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  statLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  grosMontant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, marginVertical: 4 },
  lienDiscret: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12, textDecorationLine: "underline" },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  infoLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  infoValeur: { flexShrink: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rond: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  nomLigne: { flex: 1, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignItems: "center" },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13 },
  vide: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 12 },
});
