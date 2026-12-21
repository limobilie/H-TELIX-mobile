import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Print from "expo-print";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Puces } from "@/components/pro/Commun";
import { Barres, CarteSA, COULEURS_SA, DEGRADE_HEROS, EcranSuperadmin, fmtCompact } from "@/components/superadmin/Commun";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { supprimerCommentaireSA, useAnalytiquesSA, useEngagementSA } from "@/hooks/superadmin";
import { alerte } from "@/lib/alerte";
import { partagerCsv } from "@/lib/csv";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

const MOIS = ["Jan", "Fév", "Mars", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];
// Palette validée du web (bleu / rouge / émeraude, « Autres » en gris neutre).
const PALETTE = ["#3B6FD9", "#E5000A", "#10B981"];
const AUTRES = "#6B7280";
const NUANCES_ROUGE = ["#6e0005", "#E5000A", "#c94a3d", "#a63328"];
const TIERS: Record<string, { libelle: string; couleur: string }> = {
  standard: { libelle: "Standard", couleur: "#3B6FD9" },
  gold: { libelle: "Gold", couleur: "#E5000A" },
  platinum: { libelle: "Platinum", couleur: "#10B981" },
};
const fmt = (n: number) => n.toLocaleString("fr-FR");
const pctEvolution = (actuel: number, avant: number) => (avant <= 0 ? undefined : Math.round(((actuel - avant) / avant) * 100));

type Part = { cle: string; libelle: string; valeur: number; couleur: string };
/** Top 3 + « Autres » (même découpage que les anneaux du web). */
function topEtAutres(liste: { nom: string; valeur: number }[], autres: string): Part[] {
  const top = liste.slice(0, 3).map((x, i) => ({ cle: x.nom, libelle: x.nom, valeur: x.valeur, couleur: PALETTE[i] }));
  const reste = liste.slice(3);
  if (reste.length) top.push({ cle: "autres", libelle: autres, valeur: reste.reduce((s, x) => s + x.valeur, 0), couleur: AUTRES });
  return top;
}

/**
 * Analytiques & KPIs — portage de web/app/superadmin/analytiques : revenus
 * OTELIX, réservations, clients, revenus par pays, visiteurs, affiliation,
 * engagement du feed, modération des commentaires, classement des hôtels,
 * exports CSV et PDF. Les anneaux du web sont rendus en barres de répartition.
 */
export default function SuperadminAnalytiques() {
  const insets = useSafeAreaInsets();
  const { T } = useT();
  const qc = useQueryClient();
  const q = useAnalytiquesSA();
  const eng = useEngagementSA();
  const [maintenant] = useState(() => new Date());
  const [mois, setMois] = useState(() => `${maintenant.getFullYear()}-${String(maintenant.getMonth() + 1).padStart(2, "0")}`);

  const optionsMois = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const d = new Date(maintenant.getFullYear(), maintenant.getMonth() - i, 1);
        const l = d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
        return { cle: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, libelle: l.charAt(0).toUpperCase() + l.slice(1) };
      }),
    [maintenant],
  );
  const annee = Number(mois.split("-")[0]);
  const m = Number(mois.split("-")[1]);
  const libelleMois = optionsMois.find((o) => o.cle === mois)?.libelle ?? "";

  const d = q.data;
  const calc = useMemo(() => {
    const hotels = d?.hotels ?? [];
    const reservations = d?.reservations ?? [];
    const chambres = d?.chambres ?? [];
    const prix = new Map((d?.plansConfig ?? []).map((p) => [p.id, p.prix_mensuel]));
    const courant = annee === maintenant.getFullYear() && m === maintenant.getMonth() + 1;
    const joursEcoules = courant ? maintenant.getDate() : new Date(annee, m, 0).getDate();

    const parHotel = hotels.map((h) => {
      const duMois = reservations.filter((r) => {
        if (r.hotel_id !== h.id || r.statut === "annulee") return false;
        const a = new Date(r.date_arrivee);
        return a.getFullYear() === annee && a.getMonth() + 1 === m;
      });
      const nbChambres = chambres.filter((c) => c.hotel_id === h.id).length || h.nb_chambres || 1;
      const nuits = duMois.reduce(
        (s, r) => s + Math.max(0, Math.round((new Date(r.date_depart).getTime() - new Date(r.date_arrivee).getTime()) / 86_400_000)),
        0,
      );
      return {
        id: h.id,
        nom: h.nom,
        ville: h.ville,
        pays: h.pays,
        plan: h.plan === "prestige" ? "OTELIX PRESTIGE" : "OTELIX PRIVILÈGE",
        statut: h.statut,
        revenus: duMois.reduce((s, r) => s + r.montant_total, 0),
        reservations: duMois.length,
        occupation: Math.min(100, Math.round((nuits / (nbChambres * joursEcoules)) * 100)),
      };
    });
    const actifs = parHotel.filter((h) => h.statut === "actif");
    const revenusOtelix = hotels.filter((h) => h.statut === "actif").reduce((s, h) => s + (prix.get(h.plan?.toLowerCase()) ?? 0), 0);
    const totalRevenus = actifs.reduce((s, h) => s + h.revenus, 0);

    const douzeMois = Array.from({ length: 12 }, (_, i) => {
      const x = new Date(maintenant.getFullYear(), maintenant.getMonth() - 11 + i, 1);
      return { an: x.getFullYear(), mo: x.getMonth() + 1, cle: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`, libelle: MOIS[x.getMonth()] };
    });
    const revenusMensuels = douzeMois.map(({ an, mo }) =>
      hotels
        .filter((h) => {
          const c = new Date(h.created_at);
          return h.statut === "actif" && (c.getFullYear() < an || (c.getFullYear() === an && c.getMonth() + 1 <= mo));
        })
        .reduce((s, h) => s + (prix.get(h.plan?.toLowerCase()) ?? 0), 0),
    );
    const croissance = revenusMensuels[0] > 0 ? Math.round(((revenusMensuels[11] - revenusMensuels[0]) / revenusMensuels[0]) * 100) : 0;
    const resaMensuelles = douzeMois.map(({ an, mo }) =>
      reservations.filter((r) => {
        const c = new Date(r.created_at);
        return c.getFullYear() === an && c.getMonth() + 1 === mo;
      }).length,
    );
    const clientsMap = new Map((d?.clients.parMois ?? []).map((c) => [c.mois, c.total]));
    const clientsMensuels = douzeMois.map(({ cle }) => clientsMap.get(cle) ?? 0);
    const commMap = new Map((d?.affiliation.commissionsParMois ?? []).map((c) => [c.mois, c.total]));
    const commissionsMensuelles = douzeMois.map(({ cle }) => commMap.get(cle) ?? 0);
    const nouveaux = (an: number, mo: number) =>
      hotels.filter((h) => {
        const c = new Date(h.created_at);
        return c.getFullYear() === an && c.getMonth() + 1 === mo;
      }).length;

    const pays: Record<string, { revenus: number; nb: number }> = {};
    actifs.forEach((h) => {
      pays[h.pays] ??= { revenus: 0, nb: 0 };
      pays[h.pays].nb++;
      pays[h.pays].revenus += h.revenus;
    });
    const parPays = Object.entries(pays)
      .map(([nom, v]) => ({ nom, ...v }))
      .sort((a, b) => b.revenus - a.revenus);
    const totalClientsPays = (d?.clients.parPays ?? []).reduce((s, c) => s + c.total, 0);

    return {
      parHotel,
      actifs,
      revenusOtelix,
      totalRevenus,
      totalReservations: actifs.reduce((s, h) => s + h.reservations, 0),
      occupationMoyenne: actifs.length ? Math.round(actifs.reduce((s, h) => s + h.occupation, 0) / actifs.length) : 0,
      meilleur: [...actifs].sort((a, b) => b.revenus - a.revenus)[0]?.nom ?? "—",
      douzeMois,
      revenusMensuels,
      croissance,
      resaMensuelles,
      clientsMensuels,
      commissionsMensuelles,
      evoResa: pctEvolution(resaMensuelles[11], resaMensuelles[10]),
      evoClients: pctEvolution(clientsMensuels[11], clientsMensuels[10]),
      evoHotels: pctEvolution(nouveaux(douzeMois[11].an, douzeMois[11].mo), nouveaux(douzeMois[10].an, douzeMois[10].mo)),
      parPays,
      revenusParPays: topEtAutres(parPays.map((p) => ({ nom: p.nom, valeur: p.revenus })), T("Autres")),
      topPaysClients: (d?.clients.parPays ?? []).slice(0, 4).map((c, i) => ({
        ...c,
        pct: totalClientsPays > 0 ? Math.round((c.total / totalClientsPays) * 100) : 0,
        couleur: NUANCES_ROUGE[i] ?? NUANCES_ROUGE[3],
      })),
      visitesParPays: topEtAutres((d?.visites.parPays ?? []).map((p) => ({ nom: p.pays, valeur: p.total })), T("Autres")),
      tiers: (d?.clients.parTier ?? []).map((t) => ({
        cle: t.tier,
        libelle: T(TIERS[t.tier]?.libelle ?? t.tier),
        valeur: t.total,
        couleur: TIERS[t.tier]?.couleur ?? AUTRES,
      })),
    };
  }, [d, annee, m, maintenant, T]);

  const classement = useMemo(() => [...calc.parHotel].sort((a, b) => b.revenus - a.revenus), [calc.parHotel]);

  /* ── Exports ── */
  const lignesRapport = (): (string | number)[][] => [
    ["RAPPORT ANALYTIQUES OTELIX"],
    [`Période : ${libelleMois}`],
    [`Généré le : ${maintenant.toLocaleDateString("fr-FR")}`],
    [],
    ["── KPIs GLOBAUX ──"],
    ["Indicateur", "Valeur"],
    ["Hôtels actifs", calc.actifs.length],
    ["Revenus hôtels", `${calc.totalRevenus} FCFA`],
    ["Revenus OTELIX / mois", `${calc.revenusOtelix} FCFA`],
    ["Total réservations", calc.totalReservations],
    ["Taux occupation moyen", `${calc.occupationMoyenne}%`],
    ["Meilleur hôtel", calc.meilleur],
    [],
    ["── CLASSEMENT DES HÔTELS ──"],
    ["Rang", "Hôtel", "Ville", "Pays", "Plan", "Revenus (FCFA)", "Réservations", "Occupation (%)", "Statut"],
    ...classement.map((h, i) => [`#${i + 1}`, h.nom, h.ville, h.pays, h.plan, h.revenus, h.reservations, `${h.occupation}%`, h.statut === "actif" ? "Actif" : "Suspendu"]),
    [],
    ["── REVENUS PAR PAYS ──"],
    ["Pays", "Nb hôtels", "Revenus (FCFA)"],
    ...calc.parPays.map((p) => [p.nom, p.nb, p.revenus]),
    [],
    ["── ÉVOLUTION 12 MOIS ──"],
    ["Mois", "Revenus abonnements (FCFA)"],
    ...calc.douzeMois.map((x, i) => [x.libelle, calc.revenusMensuels[i]]),
  ];

  const exporterCsv = async () => {
    try {
      await partagerCsv(`OTELIX_Analytiques_${libelleMois.replace(/ /g, "_")}.csv`, lignesRapport());
    } catch {
      alerte("Export impossible");
    }
  };

  const exporterPdf = async () => {
    const echapper = (v: unknown) => String(v).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? c);
    const corps = lignesRapport()
      .map((r) => (r.length === 0 ? "<tr><td>&nbsp;</td></tr>" : `<tr>${r.map((v) => `<td>${echapper(v)}</td>`).join("")}</tr>`))
      .join("");
    const html = `<html><head><meta charset="utf-8"><style>body{font-family:-apple-system,Roboto,sans-serif;font-size:11px;padding:24px}td{padding:4px 8px;border-bottom:1px solid #eee}h1{color:#E5000A}</style></head><body><h1>Analytiques OTELIX — ${echapper(libelleMois)}</h1><table>${corps}</table></body></html>`;
    try {
      await Print.printAsync({ html });
    } catch {
      /* impression annulée */
    }
  };

  const supprimerCommentaire = (id: string) =>
    alerte("Modérer", "Supprimer définitivement ce commentaire ?", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await supprimerCommentaireSA(id);
            qc.invalidateQueries({ queryKey: ["superadmin", "engagement"] });
          } catch (e) {
            alerte("Suppression impossible", e instanceof Error ? e.message : undefined);
          }
        },
      },
    ]);

  const e = eng.data;
  const etiquettes = calc.douzeMois.map((x) => T(x.libelle));

  return (
    <EcranSuperadmin titre="Analytiques" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); eng.refetch(); }} tintColor={colors.white} />
        }
      >
        <View>
          <Text style={styles.h1}><Tr>{"Analytiques & KPIs"}</Tr></Text>
          <Text style={styles.sous}>
            {T("Performance globale")} · <Text style={{ color: colors.otelixRed, fontFamily: fonts.interSemiBold }}>{libelleMois}</Text>
          </Text>
        </View>
        <Puces valeur={mois} onChange={setMois} options={optionsMois} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <BoutonExport icone="table-view" libelle="CSV" onPress={exporterCsv} />
          <BoutonExport icone="picture-as-pdf" libelle="Exporter PDF" onPress={exporterPdf} />
        </View>

        <LinearGradient colors={DEGRADE_HEROS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heros}>
          <View style={styles.entre}>
            <View style={styles.rond}><Icon name="payments" size={18} color={colors.white} /></View>
            {calc.croissance !== 0 ? (
              <View style={[styles.badge, { backgroundColor: calc.croissance >= 0 ? colors.white20 : "rgba(0,0,0,0.25)" }]}>
                <Text style={styles.badgeTexte}>{calc.croissance >= 0 ? "+" : ""}{calc.croissance}%</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.herosLibelle}><Tr>{"Revenus OTELIX"}</Tr></Text>
          <Text style={styles.herosValeur}>{fmt(calc.revenusOtelix)} FCFA</Text>
          <Text style={styles.herosSous}>{T("Abonnements actifs · {mois}", { mois: libelleMois })}</Text>
        </LinearGradient>

        <View style={styles.grille}>
          <Kpi icone="event" couleur="#3B6FD9" libelle="Réservations" valeur={fmt(calc.resaMensuelles[11])} sous="vs mois précédent" evolution={calc.evoResa} />
          <Kpi icone="person" couleur="#10B981" libelle="Clients" valeur={fmt(d?.clients.total ?? 0)} sous="vs mois précédent" evolution={calc.evoClients} />
          <Kpi
            icone="apartment"
            couleur="#8B5CF6"
            libelle="Hôtels actifs"
            valeur={String(calc.actifs.length)}
            sous={T("{n} hôtels au total", { n: calc.parHotel.length })}
            evolution={calc.evoHotels}
          />
        </View>

        <CarteSA titre="Revenus par pays">
          <Text style={styles.petit}>{libelleMois} · {T("Total")} {fmt(calc.totalRevenus)} FCFA</Text>
          {calc.revenusParPays.length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucun revenu sur cette période."}</Tr></Text>
          ) : (
            <Repartition parts={calc.revenusParPays} total={calc.totalRevenus} format={(v) => `${fmt(v)} FCFA`} />
          )}
        </CarteSA>

        <CarteSA titre="Activité">
          <Text style={styles.petit}><Tr>{"Réservations et nouveaux clients, 12 derniers mois"}</Tr></Text>
          <Barres
            categories={etiquettes}
            series={[
              { cle: "resa", libelle: T("Réservations"), couleur: "#3B6FD9", valeurs: calc.resaMensuelles },
              { cle: "clients", libelle: T("Nouveaux clients"), couleur: "#10B981", valeurs: calc.clientsMensuels },
            ]}
            formatValeur={fmt}
          />
          <Legende items={[{ libelle: T("Réservations"), couleur: "#3B6FD9" }, { libelle: T("Nouveaux clients"), couleur: "#10B981" }]} />
        </CarteSA>

        <CarteSA titre="Clients par pays">
          <Text style={styles.petit}><Tr>{"Répartition géographique de la clientèle"}</Tr></Text>
          {calc.topPaysClients.length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucun client enregistré pour le moment."}</Tr></Text>
          ) : (
            <Repartition parts={calc.topPaysClients.map((c) => ({ cle: c.pays, libelle: c.pays, valeur: c.total, couleur: c.couleur }))} format={fmt} />
          )}
        </CarteSA>

        <CarteSA titre="Évolution des revenus OTELIX">
          <Text style={styles.petit}>
            {T("12 derniers mois")}
            {calc.croissance !== 0 ? ` · ${calc.croissance >= 0 ? "+" : ""}${calc.croissance}%` : ""}
          </Text>
          <Barres categories={etiquettes} series={[{ cle: "rev", libelle: T("Revenus"), couleur: colors.otelixRed, valeurs: calc.revenusMensuels }]} formatValeur={fmtCompact} afficherValeurs />
        </CarteSA>

        <CarteSA titre="Visiteurs du site">
          {(d?.visites.total ?? 0) === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucune visite enregistrée pour le moment."}</Tr></Text>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={styles.petit}>{T("Par pays")} · {fmt(d?.visites.total ?? 0)} {T("visites")}</Text>
              <Repartition parts={calc.visitesParPays} total={d?.visites.total} format={fmt} />
              <Text style={styles.petit}><Tr>{"Évolution · 30 derniers jours"}</Tr></Text>
              <Barres
                categories={(d?.visites.parJour ?? []).map((v) => `${v.jour.slice(8, 10)}`)}
                series={[{ cle: "v", libelle: T("Visites"), couleur: "#10B981", valeurs: (d?.visites.parJour ?? []).map((v) => v.total) }]}
                hauteur={110}
                formatValeur={fmt}
              />
            </View>
          )}
        </CarteSA>

        <CarteSA titre="Commercial & Affiliation">
          <View style={styles.grille}>
            <Mini libelle="Commerciaux actifs" valeur={String(d?.affiliation.nbCommerciaux ?? 0)} />
            <Mini libelle="Hôtels parrainés" valeur={String(d?.affiliation.hotelsParraines ?? 0)} />
            <Mini libelle="Commissions ce mois" valeur={`${fmt(d?.affiliation.commissionsCeMoisFcfa ?? 0)} FCFA`} />
          </View>
          <Text style={[styles.petit, { marginTop: 10 }]}><Tr>{"Commissions versées, 12 derniers mois"}</Tr></Text>
          <Barres categories={etiquettes} series={[{ cle: "c", libelle: T("Commissions"), couleur: "#E5000A", valeurs: calc.commissionsMensuelles }]} formatValeur={fmtCompact} afficherValeurs />
        </CarteSA>

        {calc.tiers.length > 0 ? (
          <CarteSA titre="Clients par catégorie">
            <Repartition parts={calc.tiers} format={fmt} />
          </CarteSA>
        ) : null}

        <CarteSA titre="Notoriété & Attractivité Feed (Classement Favoris)">
          <Text style={styles.petit}><Tr>{"Classement en direct des établissements les plus sauvegardés en favoris et les plus visionnés."}</Tr></Text>
          <View style={[styles.rang, { marginVertical: 8 }]}>
            <Text style={styles.puce}>🔖 {e?.totalFavorites ?? 0} {T("favoris au total")}</Text>
            <Text style={styles.puce}>👁️ {e?.totalViews ?? 0} {T("vues")}</Text>
          </View>
          {(e?.leaderboardFavorites ?? []).length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucun favori enregistré pour le moment."}</Tr></Text>
          ) : (
            e?.leaderboardFavorites.slice(0, 8).map((h, i) => (
              <Pressable key={h.hotelId} onPress={() => router.push(`/hotels/${h.hotelId}` as never)} style={styles.ligne}>
                <Text style={styles.rangNum}>{i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`}</Text>
                <View style={styles.logo}>
                  {h.logoUrl ? <Image source={{ uri: h.logoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={styles.logoTexte}>{h.nom.charAt(0)}</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.nom} numberOfLines={1}>{h.nom}</Text>
                  <Text style={styles.petit} numberOfLines={1}>{h.ville}, {h.pays}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[styles.nom, { color: colors.hospitalityGold }]}>{h.favoritesCount} 🔖</Text>
                  <Text style={styles.petit}>{h.viewsCount} 👁️</Text>
                </View>
              </Pressable>
            ))
          )}
        </CarteSA>

        <CarteSA titre="Flux Global des Commentaires & Modération">
          <Text style={styles.petit}>
            {T("Tous les commentaires et avis déposés sur la plateforme par les voyageurs.")} · {e?.comments.length ?? 0} {T("derniers commentaires")}
          </Text>
          {(e?.comments ?? []).length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucun commentaire voyageur publié sur la plateforme."}</Tr></Text>
          ) : (
            e?.comments.map((c) => (
              <View key={c.id} style={[styles.ligne, { alignItems: "flex-start" }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.rang}>
                    <Text style={styles.etiquetteHotel}>{c.hotelNom}</Text>
                    <Text style={styles.nom}>{c.author}</Text>
                    <Text style={styles.petit}>{c.createdAt}</Text>
                  </View>
                  <Text style={styles.commentaire}>« {c.content} »</Text>
                  <Text style={[styles.petit, { color: colors.otelixRed }]}>♥ {c.likes}</Text>
                </View>
                <Pressable onPress={() => supprimerCommentaire(c.id)} style={styles.moderer} accessibilityLabel={T("Modérer / Supprimer")}>
                  <Icon name="delete" size={16} color={colors.white70} />
                  <Text style={styles.modererTexte}><Tr>{"Modérer"}</Tr></Text>
                </Pressable>
              </View>
            ))
          )}
        </CarteSA>

        <CarteSA
          titre="Classement des hôtels"
          action={
            <Pressable onPress={() => router.push("/pro/superadmin/hotels" as never)}>
              <Text style={styles.lien}><Tr>{"Voir tout"}</Tr></Text>
            </Pressable>
          }
        >
          {classement.length === 0 ? (
            <Text style={styles.vide}><Tr>{"Aucun hôtel."}</Tr></Text>
          ) : (
            classement.map((h, i) => (
              <Pressable key={h.id} onPress={() => router.push(`/pro/superadmin/hotel/${h.id}` as never)} style={[styles.ligne, { alignItems: "flex-start" }]}>
                <Text style={styles.rangNum}>#{i + 1}</Text>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.entre}>
                    <Text style={[styles.nom, { flex: 1 }]} numberOfLines={1}>{h.nom}</Text>
                    <Text style={styles.montant}>{fmt(h.revenus)} FCFA</Text>
                  </View>
                  <Text style={styles.petit}>
                    {h.ville} · {h.plan} · {h.reservations} {T("réservation(s)")} · {h.statut === "actif" ? T("Actif") : T("Suspendu")}
                  </Text>
                  <View style={styles.piste}>
                    <View style={[styles.remplissage, { width: `${h.occupation}%` }]} />
                  </View>
                  <Text style={styles.petit}>{T("Occupation")} {h.occupation}%</Text>
                </View>
              </Pressable>
            ))
          )}
        </CarteSA>
      </ScrollView>
    </EcranSuperadmin>
  );
}

function BoutonExport({ icone, libelle, onPress }: { icone: IconName; libelle: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.export}>
      <Icon name={icone} size={18} color={colors.white} />
      <Text style={styles.exportTexte}><Tr>{libelle}</Tr></Text>
    </Pressable>
  );
}

function Kpi({ icone, couleur, libelle, valeur, sous, evolution }: { icone: IconName; couleur: string; libelle: string; valeur: string; sous: string; evolution?: number }) {
  return (
    <View style={styles.kpi}>
      <View style={styles.entre}>
        <View style={[styles.rond, { backgroundColor: `${couleur}22` }]}><Icon name={icone} size={18} color={couleur} /></View>
        {evolution !== undefined ? (
          <View style={[styles.badge, { backgroundColor: evolution >= 0 ? "rgba(16,185,129,0.12)" : "rgba(229,0,10,0.12)" }]}>
            <Text style={[styles.badgeTexte, { color: evolution >= 0 ? COULEURS_SA.emeraude : colors.otelixRed }]}>{evolution >= 0 ? "+" : ""}{evolution}%</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.petit}><Tr>{libelle}</Tr></Text>
      <Text style={styles.kpiValeur}>{valeur}</Text>
      <Text style={styles.petit}><Tr>{sous}</Tr></Text>
    </View>
  );
}

function Mini({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={styles.mini}>
      <Text style={styles.petit}><Tr>{libelle}</Tr></Text>
      <Text style={styles.miniValeur} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
    </View>
  );
}

/** Répartition en barres horizontales (anneaux du web) : part réelle de chaque élément. */
function Repartition({ parts, total, format }: { parts: Part[]; total?: number; format: (v: number) => string }) {
  const somme = total && total > 0 ? total : parts.reduce((s, p) => s + p.valeur, 0);
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      {parts.map((p) => {
        const pct = somme > 0 ? Math.round((p.valeur / somme) * 100) : 0;
        return (
          <View key={p.cle} style={{ gap: 4 }}>
            <View style={styles.entre}>
              <View style={[styles.rang, { flex: 1 }]}>
                <View style={[styles.pastilleCouleur, { backgroundColor: p.couleur }]} />
                <Text style={styles.nom} numberOfLines={1}>{p.libelle}</Text>
              </View>
              <Text style={styles.petit}>{format(p.valeur)} · {pct}%</Text>
            </View>
            <View style={styles.piste}>
              <View style={[styles.remplissage, { width: `${pct}%`, backgroundColor: p.couleur }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Legende({ items }: { items: { libelle: string; couleur: string }[] }) {
  return (
    <View style={[styles.rang, { marginTop: 8, gap: 14 }]}>
      {items.map((i) => (
        <View key={i.libelle} style={styles.rang}>
          <View style={[styles.pastilleCouleur, { backgroundColor: i.couleur }]} />
          <Text style={styles.petit}>{i.libelle}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 22 },
  sous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, marginTop: 2 },
  export: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 42, borderRadius: 12, borderWidth: 1, borderColor: colors.white15 },
  exportTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  heros: { borderRadius: 20, padding: 18, gap: 4 },
  herosLibelle: { color: colors.white70, fontFamily: fonts.inter, fontSize: 12, marginTop: 14 },
  herosValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  herosSous: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  entre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  rang: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  rond: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white15, alignItems: "center", justifyContent: "center" },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 11 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "45%", gap: 4, padding: 14, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24 },
  mini: { flexGrow: 1, flexBasis: "30%", minWidth: 100, gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.white08 },
  miniValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 18 },
  petit: { color: colors.white60, fontFamily: fonts.inter, fontSize: 11 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, textAlign: "center", paddingVertical: 14 },
  piste: { height: 6, borderRadius: 3, backgroundColor: colors.white10, overflow: "hidden" },
  remplissage: { height: 6, borderRadius: 3, backgroundColor: colors.otelixRed },
  pastilleCouleur: { width: 10, height: 10, borderRadius: 5 },
  nom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 13 },
  montant: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 13 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rangNum: { width: 28, color: colors.white, fontFamily: fonts.syneBold, fontSize: 13, textAlign: "center" },
  logo: { width: 32, height: 32, borderRadius: 8, overflow: "hidden", backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  logoTexte: { color: colors.white, fontFamily: fonts.interBold, fontSize: 13 },
  puce: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: colors.white08, overflow: "hidden" },
  etiquetteHotel: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 11, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(229,0,10,0.1)", overflow: "hidden" },
  commentaire: { color: colors.white70, fontFamily: fonts.inter, fontSize: 13, lineHeight: 19 },
  moderer: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.white08 },
  modererTexte: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 12 },
});
