import { LinearGradient } from "expo-linear-gradient";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AccesRapide,
  Barres,
  CarteSA,
  COULEURS_SA,
  DEGRADE_HEROS,
  EcranSuperadmin,
  fcfa,
  fmtCompact,
  MiniSerie,
  stylesSA,
} from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useAnalytiquesSA } from "@/hooks/superadmin";
import { ouvrirSuperadmin } from "@/lib/espaces";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

function moisLabel(offset: number): { key: string; label: string } {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - offset);
  return { key: d.toISOString().slice(0, 7), label: d.toLocaleDateString("fr-FR", { month: "short" }) };
}

/** Croissance mensuelle cumulée (6 mois) et variation sur le mois précédent — comme le web. */
function croissance(items: { created_at: string }[], mois = 6) {
  const buckets = Array.from({ length: mois }, (_, i) => moisLabel(mois - 1 - i));
  const parMois = new Map<string, number>();
  items.forEach((it) => {
    const k = it.created_at.slice(0, 7);
    parMois.set(k, (parMois.get(k) ?? 0) + 1);
  });
  let cumul = items.filter((it) => it.created_at.slice(0, 7) < buckets[0].key).length;
  const cumule = buckets.map((b) => (cumul += parMois.get(b.key) ?? 0));
  const dernier = parMois.get(buckets[buckets.length - 1].key) ?? 0;
  const precedent = parMois.get(buckets[buckets.length - 2]?.key ?? "") ?? 0;
  const tendance = precedent > 0 ? Math.round(((dernier - precedent) / precedent) * 100) : dernier > 0 ? 100 : 0;
  return { cumule, tendance };
}

/**
 * Tableau de bord superadmin natif — portage de web/app/superadmin/dashboard
 * (GET /api/superadmin/analytiques, mêmes calculs que la page web).
 */
export default function SuperadminDashboard() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const q = useAnalytiquesSA();
  const d = q.data;

  const maintenant = new Date();
  const hotels = d?.hotels ?? [];
  const abonnements = d?.abonnements ?? [];
  const actifs = hotels.filter((h) => h.statut === "actif");
  const chambresActives = actifs.reduce((s, h) => s + (h.nb_chambres || 0), 0);
  const aboActifs = abonnements.filter((a) => a.statut === "actif" && (!a.expires_at || new Date(a.expires_at) > maintenant));
  const expirentBientot = abonnements.filter((a) => {
    if (!a.expires_at || a.statut !== "actif") return false;
    const j = Math.ceil((new Date(a.expires_at).getTime() - maintenant.getTime()) / 86_400_000);
    return j <= 7 && j > 0;
  });
  const expires = abonnements.filter((a) => a.statut === "suspendu" || (a.expires_at && new Date(a.expires_at) < maintenant));

  // Classement des hôtels actifs (mois en cours) : revenus, réservations, occupation.
  const annee = maintenant.getFullYear();
  const moisCourant = maintenant.getMonth() + 1;
  const joursPasses = maintenant.getDate();
  const classement = actifs
    .map((h) => {
      const resMois = (d?.reservations ?? []).filter((r) => {
        if (r.hotel_id !== h.id || r.statut === "annulee") return false;
        const a = new Date(r.date_arrivee);
        return a.getFullYear() === annee && a.getMonth() + 1 === moisCourant;
      });
      const revenus = resMois.reduce((s, r) => s + (r.montant_total || 0), 0);
      const totalChambres = (d?.chambres ?? []).filter((c) => c.hotel_id === h.id).length || h.nb_chambres || 1;
      const nuits = resMois.reduce(
        (s, r) => s + Math.max(0, Math.round((new Date(r.date_depart).getTime() - new Date(r.date_arrivee).getTime()) / 86_400_000)),
        0,
      );
      const occupation = Math.min(100, Math.round((nuits / (totalChambres * joursPasses)) * 100));
      return { h, revenus, reservations: resMois.length, occupation };
    })
    .sort((a, b) => b.revenus - a.revenus)
    .slice(0, 6);

  const gHotels = croissance(hotels);
  const gChambres = croissance(d?.chambres ?? []);
  const gProfils = croissance(d?.profiles ?? []);
  const gAbos = croissance(abonnements.filter((a) => a.statut === "actif"));
  const gVues = croissance(d?.videoViews.items ?? []);

  const sixMois = Array.from({ length: 6 }, (_, i) => moisLabel(5 - i));
  const revenus = sixMois.map(({ key }) => abonnements.filter((a) => a.created_at.slice(0, 7) === key).reduce((s, a) => s + (a.montant ?? 0), 0));
  const privilege = sixMois.map(({ key }) => abonnements.filter((a) => a.created_at.slice(0, 7) === key && a.plan === "privilege").length);
  const prestige = sixMois.map(({ key }) => abonnements.filter((a) => a.created_at.slice(0, 7) === key && a.plan === "prestige").length);

  const quatorzeJours = Array.from({ length: 14 }, (_, i) => {
    const j = new Date();
    j.setDate(j.getDate() - (13 - i));
    return { key: j.toISOString().slice(0, 10), label: j.toLocaleDateString("fr-FR", { day: "2-digit" }) };
  });
  const inscriptions = quatorzeJours.map(({ key }) => hotels.filter((h) => h.created_at.slice(0, 10) === key).length);

  const visites = d?.visites ?? { total: 0, parPays: [], parJour: [] };
  const visitesJours = visites.parJour.slice(-14);

  return (
    <EcranSuperadmin titre="Vue globale" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
      >
        <View style={{ gap: 4 }}>
          <View style={styles.enLigne}>
            <View style={styles.pointVert} />
            <Text style={styles.enLigneTexte}><Tr>{"Plateforme en ligne"}</Tr></Text>
          </View>
          <Text style={styles.h1}>
            <Tr>{"Vue globale"}</Tr> · <Text style={{ color: colors.otelixRed }}>OTELIX</Text>
          </Text>
          <Text style={styles.sous}>{T("Résumé de l'activité")} · {T("en temps réel")}</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          <Kpi heros icone="apartment" libelle="Hôtels actifs" valeur={fmtCompact(actifs.length)}
            sous={`${hotels.filter((h) => h.statut === "suspendu").length} ${T("suspendu(s)")}`}
            serie={gHotels.cumule} tendance={gHotels.tendance} onPress={() => ouvrirSuperadmin("/superadmin/hotels", "Hôtels")} />
          <Kpi icone="check-circle" couleur={COULEURS_SA.emeraude} libelle="Chambres actives" valeur={fmtCompact(chambresActives)}
            sous={T("Total hôtels actifs")} serie={gChambres.cumule} tendance={gChambres.tendance} onPress={() => ouvrirSuperadmin("/superadmin/hotels", "Hôtels")} />
          <Kpi icone="people" couleur={COULEURS_SA.bleu} libelle="Utilisateurs" valeur={fmtCompact(d?.profiles.length ?? 0)}
            sous={`${(d?.profiles ?? []).filter((p) => p.role === "hotel_admin").length} ${T("propriétaires")}`}
            serie={gProfils.cumule} tendance={gProfils.tendance} onPress={() => ouvrirSuperadmin("/superadmin/utilisateurs", "Utilisateurs")} />
          <Kpi icone="card-membership" couleur={COULEURS_SA.violet} libelle="Abonnements actifs" valeur={fmtCompact(aboActifs.length)}
            sous={`${expirentBientot.length} ${T("expirent bientôt")}`} serie={gAbos.cumule} tendance={gAbos.tendance}
            onPress={() => ouvrirSuperadmin("/superadmin/abonnements", "Abonnements")} />
          <Kpi icone="videocam" couleur={COULEURS_SA.ambre} libelle="Vues Vidéos Feed" valeur={fmtCompact(d?.videoViews.total ?? 0)}
            sous={T("Lectures qualifiées (> 2s)")} serie={gVues.cumule} tendance={gVues.tendance} />
        </ScrollView>

        {expires.length + expirentBientot.length > 0 ? (
          <View style={styles.alertes}>
            <View style={styles.alertesEntete}>
              <Icon name="warning" size={20} color={colors.error} />
              <Text style={styles.alertesTitre}><Tr>{"Alertes Abonnements"}</Tr></Text>
              <View style={styles.alertesNombre}><Text style={styles.alertesNombreTexte}>{expires.length + expirentBientot.length}</Text></View>
            </View>
            {expires.map((a) => {
              const h = hotels.find((x) => x.id === a.hotel_id);
              if (!h) return null;
              return (
                <View key={a.id} style={[stylesSA.ligne, { paddingHorizontal: 14 }]}>
                  <View style={[stylesSA.rond, { backgroundColor: "rgba(186,26,26,0.12)" }]}><Icon name="block" size={20} color={colors.error} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={stylesSA.titre}>{h.nom}</Text>
                    <Text style={[stylesSA.detail, { color: colors.error }]}><Tr>{"Abonnement expiré — accès bloqué"}</Tr></Text>
                  </View>
                  <BoutonPetit libelle="Gérer" plein onPress={() => ouvrirSuperadmin(`/superadmin/hotels/${h.id}`, h.nom)} />
                </View>
              );
            })}
            {expirentBientot.map((a) => {
              const h = hotels.find((x) => x.id === a.hotel_id);
              if (!h || !a.expires_at) return null;
              const jours = Math.ceil((new Date(a.expires_at).getTime() - maintenant.getTime()) / 86_400_000);
              return (
                <View key={a.id} style={[stylesSA.ligne, { paddingHorizontal: 14 }]}>
                  <View style={[stylesSA.rond, { backgroundColor: "rgba(59,111,217,0.12)" }]}><Icon name="sell" size={20} color={COULEURS_SA.bleu} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={stylesSA.titre}>{h.nom}</Text>
                    <Text style={[stylesSA.detail, { color: COULEURS_SA.bleu }]}>
                      {T("Expire dans")} {jours} {T("jour")}{jours > 1 ? "s" : ""} — {new Date(a.expires_at).toLocaleDateString("fr-FR")}
                    </Text>
                  </View>
                  <BoutonPetit libelle="Voir" onPress={() => ouvrirSuperadmin(`/superadmin/hotels/${h.id}`, h.nom)} />
                </View>
              );
            })}
          </View>
        ) : null}

        <CarteSA titre="Croissance des revenus">
          <Barres
            categories={sixMois.map((m) => m.label)}
            series={[{ cle: "revenus", libelle: "Revenus", couleur: COULEURS_SA.rouge, valeurs: revenus }]}
            afficherValeurs
          />
        </CarteSA>

        <CarteSA titre="Abonnements par plan">
          <Barres
            categories={sixMois.map((m) => m.label)}
            series={[
              { cle: "privilege", libelle: "Privilège", couleur: COULEURS_SA.bleu, valeurs: privilege },
              { cle: "prestige", libelle: "Prestige", couleur: COULEURS_SA.rouge, valeurs: prestige },
            ]}
          />
        </CarteSA>

        <CarteSA titre="Nouveaux hôtels">
          <Barres
            categories={quatorzeJours.map((j) => j.label)}
            series={[{ cle: "hotels", libelle: "Hôtels", couleur: COULEURS_SA.rouge, valeurs: inscriptions }]}
            hauteur={120}
          />
        </CarteSA>

        <CarteSA titre="Visiteurs du site">
          {visites.parJour.length === 0 ? (
            <Text style={stylesSA.detail}><Tr>{"Aucune visite enregistrée pour le moment."}</Tr></Text>
          ) : (
            <>
              <Barres
                categories={visitesJours.map((v) => new Date(v.jour).toLocaleDateString("fr-FR", { day: "2-digit" }))}
                series={[{ cle: "visites", libelle: "Visites", couleur: COULEURS_SA.bleu, valeurs: visitesJours.map((v) => v.total) }]}
                hauteur={110}
              />
              {visites.parPays.slice(0, 4).map(({ pays, total }) => {
                const pct = visites.total > 0 ? Math.round((total / visites.total) * 100) : 0;
                return (
                  <View key={pays} style={styles.pays}>
                    <Text style={styles.paysNom} numberOfLines={1}>{pays}</Text>
                    <View style={styles.paysPiste}><View style={[styles.paysBarre, { width: `${pct}%` }]} /></View>
                    <Text style={styles.paysTotal}>{total}</Text>
                  </View>
                );
              })}
            </>
          )}
        </CarteSA>

        <Pressable onPress={() => ouvrirSuperadmin("/superadmin/commerciaux", "Commerciaux")} accessibilityRole="button">
          <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.affiliation}>
            <View style={styles.ligneEntre}>
              <Text style={styles.affTitre}><Tr>{"Affiliation"}</Tr></Text>
              <View style={styles.affRond}><Icon name="campaign" size={18} color={colors.white} /></View>
            </View>
            <View>
              <Text style={styles.affNombre}>{d?.affiliation.nbCommerciaux ?? 0}</Text>
              <Text style={styles.affLibelle}><Tr>{"Commerciaux"}</Tr></Text>
            </View>
            <View style={[styles.ligneEntre, styles.affSep]}>
              <Text style={styles.affLibelle}><Tr>{"Hôtels parrainés"}</Tr></Text>
              <Text style={styles.affValeur}>{d?.affiliation.hotelsParraines ?? 0}</Text>
            </View>
            <View style={styles.ligneEntre}>
              <Text style={styles.affLibelle}><Tr>{"Commissions ce mois"}</Tr></Text>
              <Text style={styles.affValeur}>{fcfa(d?.affiliation.commissionsCeMoisFcfa ?? 0)}</Text>
            </View>
          </LinearGradient>
        </Pressable>

        {abonnements.length > 0 ? (
          <CarteSA
            titre="Derniers abonnements / renouvellements"
            action={<Text style={stylesSA.lien} onPress={() => ouvrirSuperadmin("/superadmin/abonnements", "Abonnements")}>{T("Voir tout")} →</Text>}
          >
            {abonnements.slice(0, 5).map((a) => {
              const h = hotels.find((x) => x.id === a.hotel_id);
              return (
                <View key={a.id} style={stylesSA.ligne}>
                  <View style={[stylesSA.rond, { backgroundColor: "rgba(16,185,129,0.12)" }]}><Icon name="check-circle" size={18} color={COULEURS_SA.emeraude} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={stylesSA.titre} numberOfLines={1}>{h?.nom ?? a.hotel_id.slice(0, 8)}</Text>
                    <Text style={stylesSA.detail} numberOfLines={1}>
                      {T("Plan")} {a.plan} · {a.moyen_paiement ?? "—"} · {new Date(a.created_at).toLocaleDateString("fr-FR")}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.montant}>{a.montant != null ? fcfa(a.montant) : "—"}</Text>
                    <Text style={stylesSA.detail}>{T("jusqu'au")} {a.expires_at ? new Date(a.expires_at).toLocaleDateString("fr-FR") : "—"}</Text>
                  </View>
                </View>
              );
            })}
          </CarteSA>
        ) : null}

        <Text style={styles.section}><Tr>{"Accès rapides"}</Tr></Text>
        <View style={{ gap: 10 }}>
          {ACCES.map((a) => (
            <AccesRapide key={a.chemin} icone={a.icone} libelle={a.libelle} desc={a.desc} couleur={a.couleur} onPress={() => ouvrirSuperadmin(a.chemin, a.libelle)} />
          ))}
        </View>

        <CarteSA titre="Hôtels actifs" action={<Text style={stylesSA.lien} onPress={() => ouvrirSuperadmin("/superadmin/hotels", "Hôtels")}>{T("Voir tout")} →</Text>}>
          {classement.length === 0 ? (
            <Text style={stylesSA.detail}><Tr>{"Aucun hôtel actif."}</Tr></Text>
          ) : (
            classement.map(({ h, revenus: rev, reservations, occupation }, i) => (
              <Pressable key={h.id} onPress={() => ouvrirSuperadmin(`/superadmin/hotels/${h.id}`, h.nom)} style={stylesSA.ligne}>
                <Text style={styles.rang}>{i + 1}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={stylesSA.titre} numberOfLines={1}>{h.nom}</Text>
                  <Text style={stylesSA.detail} numberOfLines={1}>
                    {h.ville} · {h.plan === "prestige" ? "OTELIX PRESTIGE" : "OTELIX PRIVILÈGE"} · {reservations} {T("rés.")} · {occupation}%
                  </Text>
                </View>
                <Text style={styles.montant}>{fcfa(rev)}</Text>
              </Pressable>
            ))
          )}
        </CarteSA>
      </ScrollView>
    </EcranSuperadmin>
  );
}

const ACCES: { chemin: string; icone: IconName; libelle: string; desc: string; couleur: string }[] = [
  { chemin: "/superadmin/hotels", icone: "apartment", libelle: "Gérer les hôtels", desc: "Ajouter, suspendre", couleur: colors.white15 },
  { chemin: "/superadmin/abonnements", icone: "sell", libelle: "Abonnements", desc: "Plans & renouvellements", couleur: COULEURS_SA.violet },
  { chemin: "/superadmin/utilisateurs", icone: "check-circle", libelle: "Utilisateurs", desc: "Comptes & accès", couleur: "#3d4a5c" },
  { chemin: "/superadmin/roles", icone: "block", libelle: "Rôles", desc: "Droits d'accès", couleur: colors.error },
  { chemin: "/superadmin/analytiques", icone: "table-view", libelle: "Analytiques", desc: "Statistiques détaillées", couleur: colors.otelixRed },
  { chemin: "/superadmin/paiements", icone: "payments", libelle: "Paiements", desc: "Transactions & MRR", couleur: COULEURS_SA.emeraude },
  { chemin: "/superadmin/commerciaux", icone: "domain", libelle: "Commerciaux", desc: "Parrainages & commissions", couleur: COULEURS_SA.bleu },
  { chemin: "/superadmin/partenaires", icone: "image", libelle: "Partenaires", desc: "Logos affichés sur le site", couleur: colors.white15 },
  { chemin: "/superadmin/publicites", icone: "campaign", libelle: "Publicités", desc: "Carrousels du site public", couleur: COULEURS_SA.violet },
  { chemin: "/superadmin/logs", icone: "schedule", libelle: "Journal d'activité", desc: "Historique des actions", couleur: "#3d4a5c" },
  { chemin: "/superadmin/plans", icone: "emoji-events", libelle: "Plans", desc: "Formules & tarifs", couleur: colors.error },
  { chemin: "/superadmin/recompenses", icone: "star", libelle: "Récompenses", desc: "Fidélité clients", couleur: COULEURS_SA.emeraude },
];

function Kpi({
  icone,
  libelle,
  valeur,
  sous,
  couleur = colors.otelixRed,
  serie,
  tendance,
  heros = false,
  onPress,
}: {
  icone: IconName;
  libelle: string;
  valeur: string;
  sous?: string;
  couleur?: string;
  serie?: number[];
  tendance?: number;
  heros?: boolean;
  onPress?: () => void;
}) {
  const contenu = (
    <>
      <View style={styles.kpiHaut}>
        <View style={[styles.kpiRond, { backgroundColor: heros ? colors.white15 : `${couleur}1A` }]}>
          <Icon name={icone} size={20} color={heros ? colors.white : couleur} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.kpiValeurLigne}>
            <Text style={styles.kpiValeur}>{valeur}</Text>
            {typeof tendance === "number" ? (
              <View style={[styles.tendance, { backgroundColor: heros ? colors.white20 : tendance >= 0 ? "rgba(16,185,129,0.12)" : "rgba(186,26,26,0.12)" }]}>
                <Icon name={tendance >= 0 ? "trending-up" : "trending-down"} size={12} color={heros ? colors.white : tendance >= 0 ? COULEURS_SA.emeraude : colors.error} />
                <Text style={[styles.tendanceTexte, { color: heros ? colors.white : tendance >= 0 ? COULEURS_SA.emeraude : colors.error }]}>
                  {tendance >= 0 ? "+" : ""}{tendance}%
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.kpiLibelle, heros && { color: colors.white70 }]} numberOfLines={1}><Tr>{libelle}</Tr></Text>
        </View>
      </View>
      <View style={styles.ligneEntre}>
        {sous ? <Text style={styles.kpiSous} numberOfLines={1}>{sous}</Text> : <View />}
        {serie ? <MiniSerie valeurs={serie} couleur={heros ? colors.white : couleur} /> : null}
      </View>
    </>
  );
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [pressed && { opacity: 0.85 }]}>
      {heros ? (
        <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.kpi}>{contenu}</LinearGradient>
      ) : (
        <View style={[styles.kpi, styles.kpiSombre]}>{contenu}</View>
      )}
    </Pressable>
  );
}

function BoutonPetit({ libelle, plein = false, onPress }: { libelle: string; plein?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.petit, plein ? { backgroundColor: colors.error } : { borderWidth: 1, borderColor: COULEURS_SA.bleu }]}>
      <Text style={[styles.petitTexte, !plein && { color: COULEURS_SA.bleu }]}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  enLigne: { flexDirection: "row", alignItems: "center", gap: 6 },
  pointVert: { width: 8, height: 8, borderRadius: 4, backgroundColor: COULEURS_SA.emeraude },
  enLigneTexte: { color: COULEURS_SA.emeraude, fontFamily: fonts.interSemiBold, fontSize: 12 },
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13 },
  section: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  kpi: { width: 240, borderRadius: 20, padding: 16, gap: 14, overflow: "hidden" },
  kpiSombre: { backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiHaut: { flexDirection: "row", alignItems: "center", gap: 12 },
  kpiRond: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  kpiValeurLigne: { flexDirection: "row", alignItems: "center", gap: 8 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  kpiSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11, flexShrink: 1 },
  tendance: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  tendanceTexte: { fontFamily: fonts.interSemiBold, fontSize: 11 },
  ligneEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  alertes: { borderRadius: 20, overflow: "hidden", backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  alertesEntete: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, backgroundColor: "rgba(186,26,26,0.06)" },
  alertesTitre: { flex: 1, color: colors.error, fontFamily: fonts.syneBold, fontSize: 16 },
  alertesNombre: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.error },
  alertesNombreTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 12 },
  petit: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  petitTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12 },
  pays: { flexDirection: "row", alignItems: "center", gap: 10 },
  paysNom: { width: 80, color: colors.white, fontFamily: fonts.inter, fontSize: 12 },
  paysPiste: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  paysBarre: { height: "100%", borderRadius: 3, backgroundColor: COULEURS_SA.bleu },
  paysTotal: { width: 32, textAlign: "right", color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  affiliation: { borderRadius: 20, padding: 18, gap: 14 },
  affTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16 },
  affRond: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  affNombre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  affLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12 },
  affValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  affSep: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white20 },
  montant: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 13 },
  rang: { width: 22, color: colors.white50, fontFamily: fonts.syneBold, fontSize: 14, textAlign: "center" },
});
