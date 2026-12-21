import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Print from "expo-print";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { Barres, CarteSA, COULEURS_SA, DEGRADE_HEROS, EcranSuperadmin, fcfa, STATUTS_HOTEL } from "@/components/superadmin/Commun";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import {
  majHotelSA,
  nomPlan,
  rembourserSA,
  supprimerHotelSA,
  useFicheHotelSA,
  usePlansSA,
  useRemboursementsSA,
  type FicheHotelSA,
  type ReservationFicheSA,
} from "@/hooks/superadmin";
import { api, ApiError } from "@/lib/api";
import { alerte } from "@/lib/alerte";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Services / équipements (ids de HOTEL_FEATURE_META, comme la fiche web). */
const SERVICES: { id: string; label: string }[] = [
  { id: "restaurant", label: "Restauration" },
  { id: "spa", label: "Spa & Bien-être" },
  { id: "conference", label: "Salle de conf." },
  { id: "pool", label: "Piscine" },
  { id: "parking", label: "Parking" },
  { id: "airport", label: "Navette aéroport" },
  { id: "gym", label: "Fitness" },
  { id: "bar", label: "Bar & Lounge" },
];

const STATUTS_RES: Record<string, { libelle: string; couleur: string }> = {
  confirmee: { libelle: "Confirmée", couleur: colors.white },
  check_in: { libelle: "En cours", couleur: COULEURS_SA.emeraude },
  check_out: { libelle: "Terminée", couleur: colors.white50 },
  annulee: { libelle: "Annulée", couleur: "#f87171" },
  en_attente: { libelle: "En attente", couleur: COULEURS_SA.bleu },
};

const OPERATEURS = [
  { id: "wave", label: "Wave" },
  { id: "orange", label: "Orange Money" },
  { id: "moov", label: "Moov Money" },
  { id: "mtn", label: "MTN Money" },
];

type Onglet = "overview" | "reservations" | "settings";

function revenusMensuels(reservations: ReservationFicheSA[]) {
  const maintenant = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - (5 - i), 1);
    const total = reservations
      .filter((r) => {
        if (r.statut === "annulee") return false;
        const a = new Date(r.date_arrivee);
        return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth();
      })
      .reduce((s, r) => s + (r.montant_total || 0), 0);
    return { m: d.toLocaleDateString("fr-FR", { month: "short" }), v: total };
  });
}

function occupation(reservations: ReservationFicheSA[], nb: number): number {
  if (!nb) return 0;
  const n = new Date();
  const debut = new Date(n.getFullYear(), n.getMonth(), 1).toISOString().slice(0, 10);
  const fin = new Date(n.getFullYear(), n.getMonth() + 1, 0).toISOString().slice(0, 10);
  const actives = reservations.filter((r) => ["confirmee", "check_in"].includes(r.statut) && r.date_arrivee <= fin && r.date_depart >= debut);
  return Math.min(100, Math.round((actives.length / nb) * 100));
}

function revenuMois(reservations: ReservationFicheSA[]): number {
  const n = new Date();
  return reservations
    .filter((r) => {
      if (r.statut === "annulee") return false;
      const d = new Date(r.date_arrivee);
      return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
    })
    .reduce((s, r) => s + (r.montant_total || 0), 0);
}

const fcfaCourt = (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M FCFA` : fcfa(v));
const echapper = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const messageErreur = (e: unknown, defaut: string) => (e instanceof ApiError || e instanceof Error ? e.message || defaut : defaut);

/**
 * Fiche d'un hôtel pour le superadmin — portage de
 * web/app/superadmin/hotels/[id] : validation KYC, indicateurs, onglets
 * (vue d'ensemble, réservations avec remboursement, configuration).
 */
export default function FicheHotelSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useFicheHotelSA(id);
  const rembourses = useRemboursementsSA();

  const [onglet, setOnglet] = useState<Onglet>("overview");
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [feuille, setFeuille] = useState<null | "rejet" | "suppression" | "modifier" | "plan">(null);
  const [cible, setCible] = useState<ReservationFicheSA | null>(null);
  const [mdpEnvoye, setMdpEnvoye] = useState(false);

  const fiche = q.data;
  const hotel = fiche?.hotel;
  const owner = fiche?.owner ?? null;
  const reservations = fiche?.reservations ?? [];

  const appliquer = () => {
    qc.invalidateQueries({ queryKey: ["superadmin", "hotel", id] });
    qc.invalidateQueries({ queryKey: ["superadmin", "analytiques"] });
  };

  const action = async (corps: Record<string, unknown>, echec: string) => {
    if (!hotel) return false;
    setOccupe(true);
    setErreurAction(null);
    try {
      await majHotelSA(hotel.id, corps);
      appliquer();
      return true;
    } catch (e) {
      setErreurAction(messageErreur(e, T(echec)));
      return false;
    } finally {
      setOccupe(false);
    }
  };

  // Réservé aux hôtels actif / suspendu : jamais un dossier en attente (KYC).
  const basculerStatut = () => {
    if (!hotel || (hotel.statut !== "actif" && hotel.statut !== "suspendu")) return;
    const nouveau = hotel.statut === "actif" ? "suspendu" : "actif";
    alerte(nouveau === "suspendu" ? "Suspendre le compte" : "Réactiver le compte", hotel.nom, [
      { text: "Annuler", style: "cancel" },
      { text: nouveau === "suspendu" ? "Suspendre" : "Réactiver", style: nouveau === "suspendu" ? "destructive" : "default", onPress: () => action({ statut: nouveau }, "Échec du changement de statut.") },
    ]);
  };

  const reinitialiserMdp = async () => {
    if (!owner?.email) return;
    setOccupe(true);
    setErreurAction(null);
    try {
      await api("/api/auth/mot-de-passe-oublie/envoyer-code", { method: "POST", body: { email: owner.email } });
      setMdpEnvoye(true);
      setTimeout(() => setMdpEnvoye(false), 4000);
    } catch {
      setErreurAction(T("Échec de l'envoi de l'email de réinitialisation."));
    } finally {
      setOccupe(false);
    }
  };

  const exporterPdf = async () => {
    if (!hotel) return;
    const mois = revenusMensuels(reservations);
    const lignes = mois.map((m) => `<tr><td>${echapper(m.m)}</td><td style="text-align:right">${echapper(fcfa(m.v))}</td></tr>`).join("");
    const html = `<html><head><meta charset="utf-8"/><style>body{font-family:-apple-system,Roboto,sans-serif;padding:24px;color:#111}h1{margin:0 0 4px}td,th{padding:6px 8px;border-bottom:1px solid #ddd;font-size:13px}table{border-collapse:collapse;width:100%;margin-top:16px}small{color:#666}</style></head><body>
<h1>${echapper(hotel.nom)}</h1><small>${echapper([hotel.ville, hotel.pays].filter(Boolean).join(", "))} · ${echapper(nomPlan(hotel.plan))} · ${hotel.nb_chambres} chambres</small>
<p>Taux d'occupation : <b>${occupation(reservations, hotel.nb_chambres)}%</b><br/>Revenus ce mois : <b>${echapper(fcfa(revenuMois(reservations)))}</b><br/>Réservations : <b>${reservations.length}</b></p>
<table><thead><tr><th style="text-align:left">Mois</th><th style="text-align:right">Revenus</th></tr></thead><tbody>${lignes}</tbody></table>
<p><small>Rapport généré le ${echapper(new Date().toLocaleDateString("fr-FR"))} — OTELIX</small></p></body></html>`;
    try { await Print.printAsync({ html }); } catch { /* impression annulée */ }
  };

  if (!hotel) {
    const introuvable = q.error instanceof ApiError && q.error.status === 404;
    return (
      <EcranSuperadmin
        titre="Hôtel"
        chargement={q.isLoading}
        erreur={introuvable ? new Error(T("Hôtel introuvable")) : q.error}
        onReessayer={() => q.refetch()}
      >
        <View />
      </EcranSuperadmin>
    );
  }

  const s = STATUTS_HOTEL[hotel.statut] ?? { libelle: hotel.statut, couleur: colors.white50 };
  const mois = revenusMensuels(reservations);
  const totalRevenus = reservations.filter((r) => r.statut !== "annulee").reduce((x, r) => x + (r.montant_total || 0), 0);

  return (
    <EcranSuperadmin titre={hotel.nom} chargement={false} erreur={null} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); rembourses.refetch(); }} tintColor={colors.white} />}
      >
        {erreurAction ? (
          <View style={styles.erreur}>
            <Icon name="error" size={20} color="#f87171" />
            <Text style={styles.erreurTexte}>{erreurAction}</Text>
            <Pressable onPress={() => setErreurAction(null)} hitSlop={8}><Icon name="close" size={18} color="#f87171" /></Pressable>
          </View>
        ) : null}

        <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heros}>
          <View style={{ flexDirection: "row", gap: 14 }}>
            <View style={styles.logo}>
              {hotel.logo_url ? <Image source={{ uri: hotel.logo_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Icon name="hotel" size={34} color={colors.white} />}
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.herosNom}>{hotel.nom}</Text>
              <View style={styles.pastilles}>
                <View style={styles.herosPastille}><Text style={styles.herosPastilleTexte}>● {T(s.libelle)}</Text></View>
                <View style={styles.herosPastille}><Text style={styles.herosPastilleTexte}>{nomPlan(hotel.plan)}</Text></View>
              </View>
            </View>
          </View>
          <View style={{ gap: 4 }}>
            <InfoHeros icone="location-on" texte={[hotel.ville, hotel.pays].filter(Boolean).join(", ")} />
            <InfoHeros icone="bed" texte={`${hotel.nb_chambres} ${T("chambres")}`} />
            {hotel.telephone ? <InfoHeros icone="phone" texte={hotel.telephone} /> : null}
            {hotel.email ? <InfoHeros icone="mail" texte={hotel.email} /> : null}
            {owner ? <InfoHeros icone="person" texte={`${T("Propriétaire")} : ${owner.prenom} ${owner.nom}`} /> : null}
            <Text style={styles.herosPetit}>
              {T("Inscrit le")} {new Date(hotel.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
            </Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <BoutonHeros icone="edit" libelle="Modifier" onPress={() => setFeuille("modifier")} />
            {hotel.statut === "actif" || hotel.statut === "suspendu" ? (
              <BoutonHeros
                icone={hotel.statut === "actif" ? "block" : "check-circle"}
                libelle={hotel.statut === "actif" ? "Suspendre" : "Réactiver"}
                sombre
                desactive={occupe}
                onPress={basculerStatut}
              />
            ) : null}
          </View>
        </LinearGradient>

        {hotel.statut === "en_attente_validation" ? (
          <CarteSA titre="Documents à valider">
            <Text style={styles.detail}>{T("Catégorie déclarée")} : <Text style={styles.gras}>{hotel.type_etablissement ?? "—"}</Text></Text>
            {[
              { libelle: "Recto", url: hotel.piece_identite_recto_url },
              { libelle: "Verso", url: hotel.piece_identite_verso_url },
            ].map(({ libelle, url }) => (
              <View key={libelle} style={{ gap: 6 }}>
                <Text style={styles.etiquette}><Tr>{libelle}</Tr></Text>
                {url ? (
                  <Pressable onPress={() => WebBrowser.openBrowserAsync(url).catch(() => {})} style={styles.document}>
                    <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  </Pressable>
                ) : (
                  <View style={[styles.document, styles.documentVide]}><Text style={styles.detail}><Tr>{"Document manquant"}</Tr></Text></View>
                )}
              </View>
            ))}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button label="Approuver" icon="check-circle" loading={occupe} onPress={() => action({ statut: "actif" }, "Échec de la validation.")} style={{ flex: 1, backgroundColor: COULEURS_SA.emeraude }} />
              <Button label="Rejeter" icon="cancel" variant="secondary" disabled={occupe} onPress={() => setFeuille("rejet")} style={{ flex: 1 }} />
            </View>
          </CarteSA>
        ) : null}

        {hotel.statut === "rejete" && hotel.motif_rejet ? (
          <View style={styles.erreur}>
            <Icon name="info" size={20} color="#f87171" />
            <Text style={styles.erreurTexte}><Text style={{ fontFamily: fonts.interBold }}>{T("Motif du rejet")}</Text> : {hotel.motif_rejet}</Text>
          </View>
        ) : null}

        <View style={styles.kpis}>
          <Kpi icone="hotel" libelle="Taux d'occupation" valeur={`${occupation(reservations, hotel.nb_chambres)}%`} couleur={COULEURS_SA.emeraude} />
          <Kpi icone="payments" libelle="Revenus ce mois" valeur={fcfaCourt(revenuMois(reservations))} couleur={COULEURS_SA.bleu} />
          <Kpi icone="account-balance" libelle="Revenus totaux" valeur={fcfaCourt(totalRevenus)} couleur={COULEURS_SA.bleu} />
          <Kpi icone="bed" libelle="Chambres" valeur={String(hotel.nb_chambres)} couleur={colors.white} />
          <Kpi icone="card-membership" libelle="Plan" valeur={hotel.plan} couleur={COULEURS_SA.bleu} />
        </View>

        <Puces<Onglet>
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { cle: "overview", libelle: "Vue d'ensemble" },
            { cle: "reservations", libelle: "Réservations", nombre: reservations.length },
            { cle: "settings", libelle: "Configuration" },
          ]}
        />

        {onglet === "overview" ? (
          <>
            <CarteSA titre="Revenus — 6 derniers mois">
              {mois.every((m) => m.v === 0) ? (
                <Text style={styles.detail}><Tr>{"Aucune donnée disponible"}</Tr></Text>
              ) : (
                <Barres categories={mois.map((m) => m.m)} series={[{ cle: "rev", libelle: "Revenus", couleur: COULEURS_SA.rouge, valeurs: mois.map((m) => m.v) }]} afficherValeurs />
              )}
            </CarteSA>
            <CarteSA titre="Informations">
              {[
                { l: "Adresse", v: hotel.adresse || "—" },
                { l: "Ville / Pays", v: [hotel.ville, hotel.pays].filter(Boolean).join(", ") },
                { l: "Téléphone", v: hotel.telephone || "—" },
                { l: "Email", v: hotel.email || "—" },
                { l: "Propriétaire", v: owner ? `${owner.prenom} ${owner.nom}` : "—" },
                { l: "Email propriétaire", v: owner?.email || "—" },
                { l: "Plan", v: nomPlan(hotel.plan) },
                { l: "Statut", v: hotel.statut },
                { l: "Chambres", v: T("{n} unités", { n: hotel.nb_chambres }) },
                { l: "Réservations", v: T("{n} au total", { n: reservations.length }) },
                { l: "Inscrit", v: new Date(hotel.created_at).toLocaleDateString("fr-FR") },
              ].map(({ l, v }) => (
                <View key={l} style={styles.info}>
                  <Text style={styles.infoLibelle}><Tr>{l}</Tr></Text>
                  <Text style={styles.infoValeur} selectable>{v}</Text>
                </View>
              ))}
            </CarteSA>
          </>
        ) : null}

        {onglet === "reservations" ? (
          <CarteSA titre="Réservations récentes">
            {reservations.length === 0 ? (
              <View style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
                <Icon name="event-busy" size={36} color={colors.white20} />
                <Text style={styles.detail}><Tr>{"Aucune réservation pour cet hôtel"}</Tr></Text>
              </View>
            ) : (
              reservations.map((r) => {
                const st = STATUTS_RES[r.statut] ?? { libelle: r.statut, couleur: colors.white50 };
                return (
                  <View key={r.id} style={styles.reservation}>
                    <View style={styles.ligneEntre}>
                      <Text style={styles.ref}>{r.id.slice(0, 8).toUpperCase()}</Text>
                      <View style={[styles.pastille, { backgroundColor: `${st.couleur}1F` }]}>
                        <Text style={[styles.pastilleTexte, { color: st.couleur }]}>{T(st.libelle)}</Text>
                      </View>
                    </View>
                    <Text style={styles.gras}>{r.clients ? `${r.clients.prenom} ${r.clients.nom}` : "—"}</Text>
                    <Text style={styles.detail}>
                      {T("Chambre")} {r.chambres?.numero ?? "—"} · {new Date(r.date_arrivee).toLocaleDateString("fr-FR")} → {new Date(r.date_depart).toLocaleDateString("fr-FR")}
                    </Text>
                    <View style={styles.ligneEntre}>
                      <Text style={styles.montant}>{fcfa(r.montant_total ?? 0)}</Text>
                      {r.statut_paiement === "paye" ? (
                        rembourses.data?.has(r.id) ? (
                          <Text style={styles.detail}><Tr>{"Remboursé"}</Tr></Text>
                        ) : (
                          <Pressable onPress={() => setCible(r)} style={styles.rembourser} accessibilityRole="button">
                            <Text style={styles.rembourserTexte}><Tr>{"Rembourser"}</Tr></Text>
                          </Pressable>
                        )
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </CarteSA>
        ) : null}

        {onglet === "settings" ? (
          <View style={{ gap: 12 }}>
            <Reglage icone="sell" titre="Changer de plan" desc={T("Plan actuel : {plan}. Cliquez pour changer.", { plan: nomPlan(hotel.plan) })}>
              <Button label="Changer de plan" onPress={() => setFeuille("plan")} />
            </Reglage>
            <Reglage icone="lock-reset" titre="Réinitialiser mot de passe" desc={T("Envoyer un email de réinitialisation au propriétaire.")}>
              <Button
                label={mdpEnvoye ? "Email envoyé ✓" : "Réinitialiser mot de passe"}
                variant="secondary"
                loading={occupe && !mdpEnvoye}
                disabled={!owner?.email}
                onPress={reinitialiserMdp}
              />
              {!owner?.email ? <Text style={styles.petit}><Tr>{"Aucun email de propriétaire."}</Tr></Text> : null}
            </Reglage>
            <Reglage icone="download" titre="Exporter rapport PDF" desc={T("Performances mensuelles de cet hôtel.")}>
              <Button label="Exporter rapport PDF" variant="secondary" onPress={exporterPdf} />
            </Reglage>
            {hotel.statut === "actif" || hotel.statut === "suspendu" ? (
              <Reglage icone="block" titre={hotel.statut === "suspendu" ? "Réactiver le compte" : "Suspendre le compte"} desc={T("Bloquer ou rétablir l'accès au back-office.")}>
                <Button label={hotel.statut === "suspendu" ? "Réactiver le compte" : "Suspendre le compte"} variant="secondary" loading={occupe} onPress={basculerStatut} />
              </Reglage>
            ) : null}
            <Reglage icone="delete-forever" titre="Supprimer l'hôtel" desc={T("Action irréversible. Toutes les données seront supprimées.")}>
              <Button label="Supprimer l'hôtel" onPress={() => setFeuille("suppression")} style={{ backgroundColor: colors.error }} />
            </Reglage>
          </View>
        ) : null}
      </ScrollView>

      <FeuilleRejet
        visible={feuille === "rejet"}
        occupe={occupe}
        onClose={() => setFeuille(null)}
        onValider={async (motif) => { if (await action({ statut: "rejete", motif_rejet: motif || null }, "Échec du rejet.")) setFeuille(null); }}
      />
      <FeuilleSuppression
        visible={feuille === "suppression"}
        nom={hotel.nom}
        onClose={() => setFeuille(null)}
        onSupprime={() => {
          setFeuille(null);
          qc.invalidateQueries({ queryKey: ["superadmin", "analytiques"] });
          router.back();
        }}
        id={hotel.id}
      />
      {feuille === "modifier" ? (
        <FeuilleModifier hotel={hotel} onClose={() => setFeuille(null)} onEnregistre={() => { setFeuille(null); appliquer(); }} />
      ) : null}
      {feuille === "plan" ? (
        <FeuillePlan hotel={hotel} onClose={() => setFeuille(null)} onChange={() => { setFeuille(null); appliquer(); }} />
      ) : null}
      {cible ? (
        <FeuilleRemboursement
          r={cible}
          hotelNom={hotel.nom}
          onClose={() => setCible(null)}
          onFait={() => { setCible(null); rembourses.refetch(); }}
        />
      ) : null}
    </EcranSuperadmin>
  );
}

/* ── Feuilles ─────────────────────────────────────────────────────── */

function FeuilleRejet({ visible, occupe, onClose, onValider }: { visible: boolean; occupe: boolean; onClose: () => void; onValider: (motif: string) => void }) {
  const [motif, setMotif] = useState("");
  return (
    <Sheet visible={visible} onClose={onClose} title="Rejeter la demande" icon="cancel">
      <Field label="Motif (optionnel, envoyé au propriétaire)" value={motif} onChangeText={setMotif} multiline style={{ minHeight: 80, textAlignVertical: "top" }} />
      <View style={styles.boutons}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Rejeter" loading={occupe} onPress={() => onValider(motif.trim())} style={{ flex: 1, backgroundColor: colors.error }} />
      </View>
    </Sheet>
  );
}

function FeuilleSuppression({ visible, nom, id, onClose, onSupprime }: { visible: boolean; nom: string; id: string; onClose: () => void; onSupprime: () => void }) {
  const { T } = useT();
  const [texte, setTexte] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const supprimer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await supprimerHotelSA(id);
      onSupprime();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec de la suppression.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Supprimer l'hôtel" icon="delete-forever">
      <Text style={styles.detail}>
        {T("Cette action est")} <Text style={styles.gras}>{T("irréversible")}</Text>. {T("Toutes les données seront définitivement supprimées :")}
      </Text>
      <Text style={styles.detail}>• {T("Réservations et clients")}{"\n"}• {T("Chambres et configuration")}{"\n"}• {T("Données financières")}</Text>
      <Field label={`${T("Tapez")} « ${nom} » ${T("pour confirmer")}`} value={texte} onChangeText={setTexte} autoCapitalize="none" />
      {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}
      <View style={styles.boutons}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Supprimer" loading={occupe} disabled={texte !== nom} onPress={supprimer} style={{ flex: 1, backgroundColor: colors.error }} />
      </View>
    </Sheet>
  );
}

function FeuilleModifier({ hotel, onClose, onEnregistre }: { hotel: FicheHotelSA; onClose: () => void; onEnregistre: () => void }) {
  const { T } = useT();
  const [f, setF] = useState({
    nom: hotel.nom,
    ville: hotel.ville ?? "",
    pays: hotel.pays ?? "",
    adresse: hotel.adresse ?? "",
    telephone: hotel.telephone ?? "",
    email: hotel.email ?? "",
    nbChambres: String(hotel.nb_chambres ?? ""),
    features: hotel.features,
  });
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const maj = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const enregistrer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await majHotelSA(hotel.id, {
        nom: f.nom,
        ville: f.ville,
        pays: f.pays,
        adresse: f.adresse || null,
        telephone: f.telephone || null,
        email: f.email || null,
        nb_chambres: parseInt(f.nbChambres, 10) || 0,
        features: f.features,
      });
      onEnregistre();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec de la modification.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Modifier l'établissement" icon="edit">
      <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
        <Field label="Nom" value={f.nom} onChangeText={maj("nom")} />
        <View style={styles.boutons}>
          <View style={{ flex: 1 }}><Field label="Ville" value={f.ville} onChangeText={maj("ville")} /></View>
          <View style={{ flex: 1 }}><Field label="Pays" value={f.pays} onChangeText={maj("pays")} /></View>
        </View>
        <Field label="Adresse" value={f.adresse} onChangeText={maj("adresse")} />
        <View style={styles.boutons}>
          <View style={{ flex: 1 }}><Field label="Téléphone" value={f.telephone} onChangeText={maj("telephone")} keyboardType="phone-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Nombre de chambres" value={f.nbChambres} onChangeText={maj("nbChambres")} keyboardType="number-pad" /></View>
        </View>
        <Field label="Email" value={f.email} onChangeText={maj("email")} keyboardType="email-address" autoCapitalize="none" />
        <Text style={styles.etiquette}><Tr>{"Services / Équipements"}</Tr></Text>
        <View style={styles.services}>
          {SERVICES.map((sv) => {
            const actif = f.features.includes(sv.id);
            return (
              <Pressable
                key={sv.id}
                onPress={() => setF((x) => ({ ...x, features: actif ? x.features.filter((y) => y !== sv.id) : [...x.features, sv.id] }))}
                style={[styles.service, actif && styles.serviceActif]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: actif }}
              >
                <Text style={[styles.serviceTexte, actif && { color: colors.white }]}><Tr>{sv.label}</Tr></Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}
      <View style={styles.boutons}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Enregistrer" loading={occupe} onPress={enregistrer} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

function FeuillePlan({ hotel, onClose, onChange }: { hotel: FicheHotelSA; onClose: () => void; onChange: () => void }) {
  const { T } = useT();
  const plans = usePlansSA(true);
  const [choix, setChoix] = useState<string>(hotel.plan);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const valider = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      await majHotelSA(hotel.id, { plan: choix });
      onChange();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec du changement de plan.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Changer de plan" icon="sell">
      {plans.isLoading ? (
        <Text style={styles.detail}><Tr>{"Chargement…"}</Tr></Text>
      ) : (plans.data ?? []).length === 0 ? (
        <Text style={styles.detail}><Tr>{"Aucun plan disponible."}</Tr></Text>
      ) : (
        <View style={{ gap: 8 }}>
          {(plans.data ?? []).map((p) => (
            <Choice
              key={p.id}
              label={p.nom || nomPlan(p.id)}
              selected={choix === p.id}
              onPress={() => setChoix(p.id)}
              detail={`${fcfa(p.prix_mensuel ?? 0)} / ${T("mois")} · ${T("commission")} ${p.commission_taux ?? 0}%`}
            />
          ))}
        </View>
      )}
      {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}
      <View style={styles.boutons}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Valider" loading={occupe} disabled={!choix || choix === hotel.plan} onPress={valider} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

function FeuilleRemboursement({ r, hotelNom, onClose, onFait }: { r: ReservationFicheSA; hotelNom: string; onClose: () => void; onFait: () => void }) {
  const { T } = useT();
  const [operateur, setOperateur] = useState("");
  const [telephone, setTelephone] = useState(r.clients?.telephone ?? "");
  const [montant, setMontant] = useState(String(r.montant_total ?? 0));
  const [motif, setMotif] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const confirmer = async () => {
    const m = Number(montant);
    if (!operateur || !telephone || !m || m <= 0) {
      setErreur(T("Opérateur, téléphone et montant requis."));
      return;
    }
    setOccupe(true);
    setErreur(null);
    try {
      const c = r.clients;
      await rembourserSA({
        type: "remboursement_reservation",
        destinataireId: r.client_id,
        destinataireNom: c ? `${c.prenom} ${c.nom}` : "Client",
        destinataireTelephone: telephone,
        operateur,
        montant: m,
        referenceInterne: r.id,
        description: `Remboursement RES-${r.id.slice(0, 8).toUpperCase()} — ${hotelNom}${motif ? ` — ${motif}` : ""}`,
      });
      onFait();
    } catch (e) {
      setErreur(messageErreur(e, T("Échec du remboursement.")));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Rembourser la réservation" subtitle={`RES-${r.id.slice(0, 8).toUpperCase()}`} icon="undo">
      <Text style={styles.etiquette}><Tr>{"Opérateur"}</Tr></Text>
      <View style={styles.services}>
        {OPERATEURS.map((o) => (
          <Pressable key={o.id} onPress={() => setOperateur(o.id)} style={[styles.service, operateur === o.id && styles.serviceActif]}>
            <Text style={[styles.serviceTexte, operateur === o.id && { color: colors.white }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <Field label="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" />
      <Field label="Montant (FCFA)" value={montant} onChangeText={(t) => setMontant(t.replace(/[^\d]/g, ""))} keyboardType="number-pad" />
      <Field label="Motif (optionnel)" value={motif} onChangeText={setMotif} />
      {erreur ? <Text style={styles.erreurTexte}>{erreur}</Text> : null}
      <View style={styles.boutons}>
        <Button label="Annuler" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Rembourser" loading={occupe} onPress={confirmer} style={{ flex: 1, backgroundColor: colors.error }} />
      </View>
    </Sheet>
  );
}

/* ── Petits éléments ──────────────────────────────────────────────── */

function InfoHeros({ icone, texte }: { icone: IconName; texte: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={icone} size={15} color={colors.white70} />
      <Text style={styles.herosInfo} numberOfLines={1}>{texte}</Text>
    </View>
  );
}

function BoutonHeros({ icone, libelle, sombre, desactive, onPress }: { icone: IconName; libelle: string; sombre?: boolean; desactive?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={desactive} style={[styles.boutonHeros, sombre && { backgroundColor: "rgba(0,0,0,0.25)" }, desactive && { opacity: 0.6 }]}>
      <Icon name={icone} size={18} color={colors.white} />
      <Text style={styles.boutonHerosTexte}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Kpi({ icone, libelle, valeur, couleur }: { icone: IconName; libelle: string; valeur: string; couleur: string }) {
  return (
    <View style={styles.kpi}>
      <Icon name={icone} size={22} color={couleur} />
      <Text style={[styles.kpiValeur, { color: couleur }]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={styles.kpiLibelle}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Reglage({ icone, titre, desc, children }: { icone: IconName; titre: string; desc: string; children: ReactNode }) {
  return (
    <View style={styles.reglage}>
      <View style={styles.reglageRond}><Icon name={icone} size={22} color={colors.white70} /></View>
      <View style={{ flex: 1, gap: 8 }}>
        <View>
          <Text style={styles.gras}><Tr>{titre}</Tr></Text>
          <Text style={styles.detail}>{desc}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  erreur: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, backgroundColor: "rgba(186,26,26,0.1)", borderWidth: 1, borderColor: "rgba(186,26,26,0.3)" },
  erreurTexte: { flex: 1, color: "#f87171", fontFamily: fonts.inter, fontSize: 13 },
  heros: { borderRadius: 20, padding: 18, gap: 14 },
  logo: { width: 72, height: 72, borderRadius: 18, overflow: "hidden", backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  herosNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  pastilles: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  herosPastille: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.white20 },
  herosPastilleTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 11 },
  herosInfo: { flex: 1, color: colors.white70, fontFamily: fonts.inter, fontSize: 13 },
  herosPetit: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  boutonHeros: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.white15 },
  boutonHerosTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  petit: { color: colors.white50, fontFamily: fonts.inter, fontSize: 11 },
  gras: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  etiquette: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  document: { height: 180, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.surface },
  documentVide: { alignItems: "center", justifyContent: "center", borderStyle: "dashed" },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "45%", padding: 14, gap: 4, borderRadius: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { fontFamily: fonts.syneBold, fontSize: 18, textTransform: "capitalize" },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.white10 },
  infoLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  infoValeur: { flexShrink: 1, textAlign: "right", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  reservation: { gap: 4, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  ligneEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ref: { color: colors.white50, fontFamily: fonts.interMedium, fontSize: 11, letterSpacing: 0.5 },
  pastille: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pastilleTexte: { fontFamily: fonts.interSemiBold, fontSize: 10 },
  montant: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14 },
  rembourser: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: "rgba(248,113,113,0.4)" },
  rembourserTexte: { color: "#f87171", fontFamily: fonts.interSemiBold, fontSize: 12 },
  reglage: { flexDirection: "row", gap: 12, padding: 16, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  reglageRond: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.white08, alignItems: "center", justifyContent: "center" },
  boutons: { flexDirection: "row", gap: 10 },
  services: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  service: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.white15, backgroundColor: colors.surface },
  serviceActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  serviceTexte: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12 },
});
