import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { VerrouPin } from "@/components/pro/VerrouPin";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { moisCourant, montantLocal, OPERATEURS, useActionsCommercial, useTableauCommercial, useVerrouCommercial } from "@/hooks/commercial";
import { alerte } from "@/lib/alerte";
import { API_URL } from "@/lib/config";
import { dateHeure, moisAnnee } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

type Vue = "paiements" | "hotels" | "reseau";

/**
 * Tableau de bord du commercial (web/app/commercial/dashboard) : gains,
 * code et liens de parrainage, fil des commissions, hôtels parrainés,
 * réseau de filleuls. Verrouillé par PIN au retour dans l'appli.
 */
export default function CommercialScreen() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const tableau = useTableauCommercial();
  const verrouille = useVerrouCommercial();
  const { operateur } = useActionsCommercial();
  const [masquer, setMasquer] = useState(false);
  const [vue, setVue] = useState<Vue>("paiements");
  const [statut, setStatut] = useState<"tous" | "actifs" | "inactifs">("tous");
  const [mois, setMois] = useState(moisCourant());

  const d = tableau.data;
  const p = d?.profile ?? null;
  const commissions = useMemo(() => d?.commissions ?? [], [d]);

  const calculs = useMemo(() => {
    const duMois = commissions.filter((c) => c.mois === mois);
    // Seules les commissions « direct » rendent actif un hôtel parrainé par ce commercial.
    const actifs = new Set(duMois.filter((c) => c.type === "direct").map((c) => c.hotel_id));
    return {
      moisDispo: Array.from(new Set([moisCourant(), ...commissions.map((c) => c.mois)])).sort((a, b) => b.localeCompare(a)),
      actifs,
      gainsMois: duMois.reduce((s, c) => s + c.montant_fcfa, 0),
      gainsReseauMois: duMois.filter((c) => c.type === "reseau").reduce((s, c) => s + c.montant_fcfa, 0),
      gainsTotal: commissions.reduce((s, c) => s + c.montant_fcfa, 0),
      gainsReseauTotal: commissions.filter((c) => c.type === "reseau").reduce((s, c) => s + c.montant_fcfa, 0),
      fil: [...commissions].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }, [commissions, mois]);

  if (tableau.isLoading) return <Loading />;
  if (tableau.isError || !p) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Espace commercial" />
        <Message icon="cloud-off" title="Chargement impossible" text={tableau.error instanceof Error ? tableau.error.message : "Vérifiez votre connexion."} actionLabel="Réessayer" onAction={() => { tableau.refetch(); }} />
      </View>
    );
  }
  if (verrouille) return <VerrouPin prenom={p.prenom} telephone={p.telephone} />;

  const pays = p.pays;
  const montant = (n: number) => (masquer ? "••••••" : montantLocal(n, pays));
  const nomHotel = Object.fromEntries((d?.parrainages ?? []).map((x) => [x.hotel_id, x.hotels?.nom ?? "Hôtel"]));
  const lienHotels = `${API_URL}/inscription?ref=${p.code_commercial}`;
  const lienReseau = `${API_URL}/commercial/inscription?ref=${p.code_commercial}`;
  const parrainages = (d?.parrainages ?? []).filter((x) => statut === "tous" || (statut === "actifs") === calculs.actifs.has(x.hotel_id));

  const partager = (message: string, url: string) => Share.share({ message: `${T(message)} ${url}` }).catch(() => {});
  const copier = async (texte: string) => { await Clipboard.setStringAsync(texte); alerte("Copié"); };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title={`${p.prenom} ${p.nom}`.trim()}
        right={
          <Pressable onPress={() => router.push("/pro/commercial-parametres" as never)} hitSlop={10} accessibilityLabel={T("Paramètres")} style={styles.rond}>
            <Icon name="settings" size={20} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={tableau.isRefetching} onRefresh={() => { tableau.refetch(); }} tintColor={colors.white} />}
      >
        {/* Gains */}
        <View style={styles.hero}>
          <View style={stylesPro.ligne}>
            <Text style={styles.heroLibelle}><Tr>{"Gains totaux"}</Tr></Text>
            <Pressable onPress={() => setMasquer((m) => !m)} hitSlop={10} accessibilityLabel={masquer ? T("Afficher les montants") : T("Masquer les montants")}>
              <Icon name={masquer ? "visibility" : "visibility-off"} size={20} />
            </Pressable>
          </View>
          <Text style={styles.heroMontant}>{montant(calculs.gainsTotal)}</Text>
          {!masquer && calculs.gainsReseauTotal > 0 ? (
            <Text style={styles.heroSous}><Tr>{"dont"}</Tr> {montantLocal(calculs.gainsReseauTotal, pays)} <Tr>{"réseau"}</Tr></Text>
          ) : null}
          <Text style={styles.heroSous}><Tr>{"Code"}</Tr> : {p.code_commercial}</Text>
        </View>

        <View style={styles.services}>
          <Service icone="share" libelle="Partager" onPress={() => partager("Inscrivez votre hôtel sur OTELIX :", lienHotels)} />
          <Service icone="content-copy" libelle="Code" onPress={() => copier(p.code_commercial)} />
          <Service icone="diversity-3" libelle="Réseau" onPress={() => setVue("reseau")} />
          <Service icone="add" libelle="Publier" onPress={() => router.push("/publier" as never)} />
        </View>

        {!p.operateur_paiement ? (
          <View style={stylesPro.carte}>
            <Text style={stylesPro.titre}><Tr>{"Choisissez votre opérateur mobile money"}</Tr></Text>
            <Text style={stylesPro.detail}><Tr>{"Pour recevoir vos commissions, indiquez sur quel opérateur vous les percevez (numéro :"}</Tr> {p.telephone}).</Text>
            <View style={stylesPro.actions}>
              {OPERATEURS.map((o) => (
                <Button
                  key={o.value}
                  label={o.label}
                  variant="secondary"
                  disabled={operateur.isPending}
                  onPress={() => operateur.mutate(o.value, { onError: (e) => alerte("Action impossible", e instanceof Error ? e.message : undefined) })}
                  style={{ flexGrow: 1 }}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={stylesPro.carte}>
          <Text style={stylesPro.petit}><Tr>{"Lien à partager aux hôtels"}</Tr></Text>
          <Text style={stylesPro.detail} selectable>{lienHotels}</Text>
          <Button label="Partager" icon="share" variant="secondary" onPress={() => partager("Inscrivez votre hôtel sur OTELIX :", lienHotels)} />
          <Text style={[stylesPro.petit, { marginTop: 8 }]}><Tr>{"Lien à partager aux futurs commerciaux"}</Tr></Text>
          <Text style={stylesPro.detail} selectable>{lienReseau}</Text>
          <Button label="Partager" icon="share" variant="secondary" onPress={() => partager("Devenez commercial OTELIX :", lienReseau)} />
        </View>

        {/* Gains par mois */}
        <View style={{ gap: 8 }}>
          <Puces valeur={mois} onChange={setMois} options={calculs.moisDispo.map((m) => ({ cle: m, libelle: moisAnnee(m) }))} />
          <Text style={stylesPro.detail}>
            <Tr>{mois === moisCourant() ? "Gains ce mois" : "Gains du mois"}</Tr> : <Text style={styles.rouge}>{montant(calculs.gainsMois)}</Text>
            {!masquer && calculs.gainsReseauMois > 0 ? ` (${T("dont")} ${montantLocal(calculs.gainsReseauMois, pays)} ${T("réseau")})` : ""}
          </Text>
        </View>

        <Puces
          valeur={vue}
          onChange={setVue}
          options={[
            { cle: "paiements" as const, libelle: "Paiements" },
            { cle: "hotels" as const, libelle: "Hôtels", nombre: d?.parrainages.length ?? 0 },
            { cle: "reseau" as const, libelle: "Réseau", nombre: d?.filleuls.length ?? 0 },
          ]}
        />

        {vue === "paiements" ? (
          calculs.fil.length === 0 ? (
            <Vide titre="Aucune commission pour le moment." />
          ) : (
            calculs.fil.map((c, i) => (
              <View key={`${c.hotel_id}-${c.created_at}-${i}`} style={[stylesPro.carte, stylesPro.ligne]}>
                <View style={{ flex: 1 }}>
                  <Text style={stylesPro.titre}><Tr>{"Commission"}</Tr> — {nomHotel[c.hotel_id] ?? T("Hôtel")}</Text>
                  <Text style={stylesPro.petit}>{dateHeure(c.created_at)}{c.type === "reseau" ? ` · ${T("réseau")}` : ""}</Text>
                </View>
                <Text style={styles.gain}>+{montant(c.montant_fcfa)}</Text>
              </View>
            ))
          )
        ) : vue === "hotels" ? (
          <>
            <Puces
              valeur={statut}
              onChange={setStatut}
              options={[{ cle: "tous" as const, libelle: "Tous" }, { cle: "actifs" as const, libelle: "Actifs" }, { cle: "inactifs" as const, libelle: "Non actifs" }]}
            />
            {parrainages.length === 0 ? (
              <Vide titre={(d?.parrainages.length ?? 0) === 0 ? "Aucun hôtel parrainé pour le moment." : "Aucun hôtel ne correspond à ce filtre."} />
            ) : (
              parrainages.map((x) => {
                const acquise = calculs.actifs.has(x.hotel_id);
                return (
                  <View key={x.hotel_id} style={stylesPro.carte}>
                    <View style={stylesPro.ligne}>
                      <Text style={stylesPro.titre}>{x.hotels?.nom ?? "—"}</Text>
                      <Pastille libelle={acquise ? "Acquise" : "Pas encore"} couleur={acquise ? colors.success : colors.white50} />
                    </View>
                    <Text style={stylesPro.petit}>
                      {x.hotels?.ville ?? "—"}, {x.hotels?.pays ?? "—"} · {T(x.hotels?.statut === "actif" ? "Actif" : "Suspendu")}
                    </Text>
                  </View>
                );
              })
            )}
          </>
        ) : (
          <>
            <Text style={stylesPro.detail}>
              <Text style={styles.rouge}>{montant(calculs.gainsReseauTotal)}</Text> <Tr>{"de commissions réseau"}</Tr> · {d?.filleuls.length ?? 0} <Tr>{"Filleuls"}</Tr>
            </Text>
            {(d?.filleuls ?? []).length === 0 ? (
              <Vide titre="Aucun filleul pour le moment." />
            ) : (
              d!.filleuls.map((f) => (
                <View key={f.id} style={[stylesPro.carte, stylesPro.ligne]}>
                  <View style={{ flex: 1 }}>
                    <Text style={stylesPro.titre}>{`${f.prenom} ${f.nom}`.trim()}</Text>
                    <Text style={stylesPro.petit}>{f.code_commercial}</Text>
                  </View>
                  <Text style={stylesPro.detail}>{f.nb_hotels} <Tr>{f.nb_hotels > 1 ? "hôtels" : "hôtel"}</Tr></Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {!p.email ? <DemandeEmail /> : null}
    </View>
  );
}

function Service({ icone, libelle, onPress }: { icone: IconName; libelle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.service, pressed && { opacity: 0.7 }]}>
      <View style={styles.serviceIcone}><Icon name={icone} size={22} color={colors.otelixRed} /></View>
      <Text style={styles.serviceTexte}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Vide({ titre }: { titre: string }) {
  return (
    <View style={{ alignItems: "center", gap: 4, paddingVertical: 16 }}>
      <Text style={stylesPro.detail}><Tr>{titre}</Tr></Text>
      <Text style={stylesPro.petit}><Tr>{"Partagez votre lien pour commencer à gagner des commissions."}</Tr></Text>
    </View>
  );
}

/** Adresse email manquante (EmailPromptModal du web) : sert à récupérer le PIN. */
function DemandeEmail() {
  const { email } = useActionsCommercial();
  const [valeur, setValeur] = useState("");
  const [ferme, setFerme] = useState(false);
  if (ferme) return null;
  return (
    <Sheet visible onClose={() => setFerme(true)} title="Ajoutez votre adresse email" subtitle="Elle permet de récupérer votre code PIN en cas d'oubli." icon="mail">
      <Field label="Adresse email" value={valeur} onChangeText={setValeur} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Button
        label="Enregistrer"
        loading={email.isPending}
        disabled={!valeur.trim()}
        onPress={() => email.mutate({ email: valeur.trim() }, { onSuccess: () => setFerme(true), onError: (e) => alerte("Enregistrement impossible", e instanceof Error ? e.message : undefined) })}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rond: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
  hero: { backgroundColor: colors.otelixRedDark, borderRadius: 20, padding: 18, gap: 4 },
  heroLibelle: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13 },
  heroMontant: { color: colors.white, fontFamily: fonts.syneExtraBold, fontSize: 32 },
  heroSous: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  services: { flexDirection: "row", justifyContent: "space-between" },
  service: { alignItems: "center", gap: 6, flex: 1 },
  serviceIcone: { width: 52, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  serviceTexte: { color: colors.white, fontFamily: fonts.interMedium, fontSize: 12 },
  rouge: { color: colors.otelixRed, fontFamily: fonts.syneBold },
  gain: { color: colors.success, fontFamily: fonts.syneBold, fontSize: 15 },
});
