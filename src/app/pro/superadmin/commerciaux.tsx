import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { COULEURS_SA, EcranSuperadmin } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, OPERATEURS } from "@/hooks/commercial";
import {
  annulerDemandePinSA,
  reinitialiserPinSA,
  statsCommerciauxSA,
  useCommerciauxSA,
  type DemandePinSA,
} from "@/hooks/superadmin";
import { ApiError } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const TOUTES = "Toutes";
/** Normalise la saisie libre (« yopougon », « YOPOUGON ») comme le web. */
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase());

/**
 * Commerciaux & parrainages — portage de web/app/superadmin/commerciaux :
 * indicateurs, hôtels parrainés, demandes de réinitialisation de PIN,
 * filtres ville / commune et liste des commerciaux.
 */
export default function SuperadminCommerciaux() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useCommerciauxSA();
  const [voirHotels, setVoirHotels] = useState(false);
  const [ville, setVille] = useState(TOUTES);
  const [commune, setCommune] = useState(TOUTES);

  const mois = moisCourant();
  const stats = useMemo(() => (q.data ? statsCommerciauxSA(q.data, mois) : []), [q.data, mois]);
  const commerciaux = useMemo(() => q.data?.commerciaux ?? [], [q.data]);
  const parrainages = useMemo(() => q.data?.parrainages ?? [], [q.data]);

  const villes = useMemo(
    () => [...new Set(stats.map((c) => c.ville).filter((v): v is string => !!v?.trim()).map(norm))].sort(),
    [stats],
  );
  const filtres = useMemo(
    () =>
      stats.filter(
        (c) => (commune === TOUTES || (c.commune && norm(c.commune) === commune)) && (ville === TOUTES || (c.ville && norm(c.ville) === ville)),
      ),
    [stats, commune, ville],
  );
  // Répartition par commune (sur la ville choisie) — sert aussi de filtre.
  const communes = useMemo(() => {
    const base = ville === TOUTES ? stats : stats.filter((c) => c.ville && norm(c.ville) === ville);
    const n = new Map<string, number>();
    for (const c of base) if (c.commune?.trim()) n.set(norm(c.commune), (n.get(norm(c.commune)) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [stats, ville]);

  const parId = useMemo(() => new Map(commerciaux.map((c) => [c.id, c])), [commerciaux]);
  const parrainagesTries = useMemo(() => [...parrainages].sort((a, b) => b.created_at.localeCompare(a.created_at)), [parrainages]);
  const totalCeMois = stats.reduce((s, c) => s + c.gainsCeMois, 0);

  return (
    <EcranSuperadmin titre="Commerciaux" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View>
          <Text style={styles.h1}><Tr>{"Commerciaux & Parrainages"}</Tr></Text>
          <Text style={styles.sous}><Tr>{"Suivi des apporteurs d'affaires, hôtels parrainés et commissions dues."}</Tr></Text>
        </View>

        <View style={styles.kpis}>
          <Kpi icone="person" libelle="Commerciaux" valeur={String(commerciaux.length)} sous="inscrits" fond="#12141D" />
          <Kpi
            icone="apartment"
            libelle="Hôtels parrainés"
            valeur={String(parrainages.length)}
            sous={voirHotels ? "masquer la liste" : "voir la liste"}
            fond="#23468f"
            actif={voirHotels}
            onPress={() => setVoirHotels((v) => !v)}
          />
          <Kpi
            icone="payments"
            libelle="Commissions ce mois"
            valeur={`${totalCeMois.toLocaleString("fr-FR")} FCFA`}
            sous="voir qui payer"
            fond="#12141D"
            onPress={() => router.push("/pro/superadmin/paiements" as never)}
          />
          <Kpi icone="check-circle" libelle="Actifs ce mois" valeur={String(stats.filter((c) => c.gainsCeMois > 0).length)} sous="ont généré des commissions" fond="#0b6b4f" />
        </View>

        {voirHotels ? (
          <View style={styles.bloc}>
            <View style={styles.blocEntete}>
              <Text style={[styles.nom, { flex: 1 }]}>
                {parrainages.length} {T("hôtel(s) parrainé(s), tous commerciaux confondus")}
              </Text>
              <Pressable onPress={() => setVoirHotels(false)} hitSlop={10}>
                <Icon name="close" size={18} color={colors.white60} />
              </Pressable>
            </View>
            {parrainagesTries.length === 0 ? (
              <Text style={[styles.detail, { padding: 14 }]}><Tr>{"Aucun hôtel parrainé pour le moment."}</Tr></Text>
            ) : (
              parrainagesTries.map((p) => {
                const c = parId.get(p.commercial_id);
                const actif = p.hotels?.statut === "actif";
                return (
                  <Pressable key={`${p.commercial_id}-${p.hotel_id}`} onPress={() => router.push(`/pro/superadmin/hotel/${p.hotel_id}` as never)} style={styles.ligne}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nom} numberOfLines={1}>{p.hotels?.nom ?? "—"}</Text>
                      <Text style={styles.detail} numberOfLines={1}>
                        {T("Parrainé par")} {c ? `${c.prenom} ${c.nom} (${c.code_commercial})` : "—"}
                      </Text>
                    </View>
                    <Statut actif={actif} />
                  </Pressable>
                );
              })
            )}
          </View>
        ) : null}

        {(q.data?.demandesPin ?? []).length > 0 ? (
          <View style={[styles.bloc, { borderColor: "rgba(186,26,26,0.35)" }]}>
            <View style={styles.blocEntete}>
              <Icon name="warning" size={18} color={colors.error} />
              <Text style={[styles.nom, { flex: 1 }]}>
                {q.data?.demandesPin.length} {T("demande(s) de réinitialisation de PIN")}
              </Text>
            </View>
            {q.data?.demandesPin.map((d) => <DemandePin key={d.id} d={d} />)}
          </View>
        ) : null}

        {villes.length > 0 ? (
          <Puces
            valeur={ville}
            onChange={(v) => { setVille(v); setCommune(TOUTES); }}
            options={[{ cle: TOUTES, libelle: "Toutes les villes" }, ...villes.map((v) => ({ cle: v, libelle: v }))]}
          />
        ) : null}
        {communes.length > 0 ? (
          <Puces
            valeur={commune}
            onChange={setCommune}
            options={[{ cle: TOUTES, libelle: "Toutes les communes" }, ...communes.map(([c, n]) => ({ cle: c, libelle: c, nombre: n }))]}
          />
        ) : null}

        <Text style={styles.compteur}>{filtres.length} {T("commercial(aux)")}</Text>

        {commerciaux.length === 0 ? (
          <Vide texte="Aucun commercial inscrit pour le moment." />
        ) : filtres.length === 0 ? (
          <Vide texte="Aucun commercial ne correspond à ces filtres." />
        ) : (
          filtres.map((c) => {
            const op = OPERATEURS.find((o) => o.value === c.operateur_paiement);
            const lieu = c.ville || c.commune ? `${c.ville ?? "—"}${c.commune ? ` / ${c.commune}` : ""}` : null;
            return (
              <Pressable key={c.id} onPress={() => router.push(`/pro/superadmin/commercial/${c.id}` as never)} style={styles.carte}>
                <View style={styles.entre}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.nom} numberOfLines={1}>{c.prenom} {c.nom}</Text>
                    <Text style={styles.code}>{c.code_commercial}</Text>
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.white50} />
                </View>
                <View style={styles.rang}>
                  <Text style={styles.detail}>{c.telephone ?? "—"}</Text>
                  {op ? <Text style={[styles.detail, { color: op.couleur }]}>· {op.label}</Text> : null}
                  {lieu ? <Text style={styles.detail}>· {lieu}</Text> : null}
                  {c.pays ? <Text style={styles.detail}>· {c.pays}</Text> : null}
                </View>
                <View style={styles.chiffres}>
                  <Chiffre libelle="Hôtels" valeur={`${c.totalHotels}`} sous={`${c.hotelsActifs} ${T("actif(s)")}`} />
                  <Chiffre libelle="Gains ce mois" valeur={montantLocal(c.gainsCeMois, c.pays)} couleur={COULEURS_SA.emeraude} />
                  <Chiffre
                    libelle="Gains totaux"
                    valeur={montantLocal(c.gainsTotal, c.pays)}
                    sous={c.gainsReseau > 0 ? `${T("dont")} ${montantLocal(c.gainsReseau, c.pays)} ${T("réseau")}` : undefined}
                  />
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </EcranSuperadmin>
  );
}

function DemandePin({ d }: { d: DemandePinSA }) {
  const { T } = useT();
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [pin, setPin] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = () => qc.invalidateQueries({ queryKey: ["superadmin", "commerciaux"] });
  const confirmer = async () => {
    if (!d.commercial_id) return setErreur(T("Commercial introuvable pour ce numéro."));
    if (pin.length !== 4) return setErreur(T("4 chiffres requis."));
    setOccupe(true);
    setErreur(null);
    try {
      await reinitialiserPinSA(d.commercial_id, pin, d.id);
      setOuvert(false);
      recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec de la réinitialisation."));
    } finally {
      setOccupe(false);
    }
  };
  const annuler = async () => {
    setOccupe(true);
    try {
      await annulerDemandePinSA(d.id);
      recharger();
    } catch (e) {
      setErreur(e instanceof ApiError && e.status > 0 ? e.message : T("Échec."));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <View style={[styles.ligne, { flexDirection: "column", alignItems: "stretch", gap: 8 }]}>
      <Text style={styles.nom}>{d.telephone}</Text>
      {d.message ? <Text style={styles.detail}>{d.message}</Text> : null}
      {!d.commercial_id ? (
        <Text style={styles.erreur}><Tr>{"Aucun compte commercial trouvé pour ce numéro — vérifiez manuellement."}</Tr></Text>
      ) : null}
      {ouvert ? (
        <View style={styles.rang}>
          <TextInput
            value={pin}
            onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            secureTextEntry
            placeholder={T("Nouveau PIN (4 chiffres)")}
            placeholderTextColor={colors.white50}
            style={styles.champPin}
          />
          <Bouton libelle={occupe ? "…" : "Confirmer"} plein onPress={confirmer} desactive={occupe} />
          <Bouton libelle="Annuler" onPress={() => { setOuvert(false); setPin(""); setErreur(null); }} />
        </View>
      ) : (
        <View style={styles.rang}>
          <Bouton libelle="Réinitialiser" icone="shield" plein onPress={() => setOuvert(true)} />
          <Bouton libelle={occupe ? "…" : "Annuler la demande"} icone="close" onPress={annuler} desactive={occupe} />
        </View>
      )}
      {erreur ? <Text style={styles.erreur}>{erreur}</Text> : null}
    </View>
  );
}

function Bouton({ libelle, icone, plein, onPress, desactive }: { libelle: string; icone?: IconName; plein?: boolean; onPress: () => void; desactive?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={desactive} style={[styles.bouton, plein && styles.boutonPlein, desactive && { opacity: 0.5 }]}>
      {icone ? <Icon name={icone} size={15} color={plein ? colors.white : colors.white70} /> : null}
      <Text style={[styles.boutonTexte, plein && { color: colors.white }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Kpi({
  icone,
  libelle,
  valeur,
  sous,
  fond,
  actif,
  onPress,
}: {
  icone: IconName;
  libelle: string;
  valeur: string;
  sous: string;
  fond: string;
  actif?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.kpi, { backgroundColor: fond }, actif && { borderColor: colors.white70 }]}>
      <View style={styles.entre}>
        <View style={styles.kpiRond}><Icon name={icone} size={18} color={colors.white} /></View>
        <Text style={styles.kpiLibelle} numberOfLines={2}><Tr>{libelle}</Tr></Text>
      </View>
      <Text style={styles.kpiValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.kpiSous}><Tr>{sous}</Tr></Text>
    </Pressable>
  );
}

function Chiffre({ libelle, valeur, sous, couleur = colors.white }: { libelle: string; valeur: string; sous?: string; couleur?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.petit}><Tr>{libelle}</Tr></Text>
      <Text style={[styles.chiffre, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      {sous ? <Text style={[styles.petit, { color: COULEURS_SA.bleu }]} numberOfLines={1}>{sous}</Text> : null}
    </View>
  );
}

function Statut({ actif }: { actif: boolean }) {
  const c = actif ? COULEURS_SA.emeraude : colors.error;
  return (
    <View style={[styles.pastille, { backgroundColor: `${c}22` }]}>
      <Text style={[styles.pastilleTexte, { color: c }]}><Tr>{actif ? "Actif" : "Suspendu"}</Tr></Text>
    </View>
  );
}

function Vide({ texte }: { texte: string }) {
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 32 }}>
      <Icon name="person" size={44} color={colors.white20} />
      <Text style={styles.detail}><Tr>{texte}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "45%", borderRadius: 18, padding: 14, gap: 8, borderWidth: 2, borderColor: "transparent" },
  kpiRond: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  kpiLibelle: { flex: 1, textAlign: "right", color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24 },
  kpiSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  bloc: { borderRadius: 18, overflow: "hidden", backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  blocEntete: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  carte: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  chiffres: { flexDirection: "row", gap: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  code: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 12, letterSpacing: 0.5, marginTop: 2 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 10 },
  chiffre: { fontFamily: fonts.syneBold, fontSize: 14 },
  compteur: { color: colors.white60, fontFamily: fonts.interSemiBold, fontSize: 12 },
  pastille: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  bouton: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.white15 },
  boutonPlein: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  boutonTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 12 },
  champPin: { minWidth: 150, height: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white15, color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 15, letterSpacing: 4 },
  erreur: { color: "#f87171", fontFamily: fonts.inter, fontSize: 12 },
});
