import { useT } from "@/providers/LangProvider";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { EcranHotel, Pastille, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { accepterOpportunite, changerParticipationExchange, useExchange, type OpportuniteExchange } from "@/hooks/pro-exchange";
import { ApiError } from "@/lib/api";
import { fcfa, nombre } from "@/lib/format";
import { colors, fonts } from "@/theme";

const VERT = "#10B981";
type Onglet = "exchange" | "regles";

/** OTELIX Exchange (web/app/admin/exchange) : bourse d'opportunités entre hôtels et split 5 %. */
export default function ExchangeScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { chargement, hotelId } = useHotelPro();
  const ex = useExchange(hotelId);
  const [onglet, setOnglet] = useState<Onglet>("exchange");
  const [occupe, setOccupe] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const d = ex.data;
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["pro", "exchange", hotelId] });
  const message = (e: unknown, defaut: string) => (e instanceof ApiError || e instanceof Error ? e.message : defaut);

  const accepter = async (o: OpportuniteExchange) => {
    if (!hotelId) return;
    setOccupe(o.id);
    setErreur(null);
    try {
      await accepterOpportunite(o.id, hotelId);
      setSucces(`Félicitations ! Vous avez remporté le séjour pour ${o.client_nom}. (+${fcfa(o.part_hotel_gagnant_95pct)} net)`);
      rafraichir();
    } catch (e) {
      setErreur(message(e, "Impossible d'accepter l'opportunité."));
    } finally {
      setOccupe(null);
    }
  };

  const basculer = async (actif: boolean) => {
    setOccupe("participation");
    setErreur(null);
    try {
      await changerParticipationExchange(!actif);
      setSucces(!actif ? "OTELIX Exchange activé avec succès." : "OTELIX Exchange désactivé.");
      rafraichir();
    } catch (e) {
      setErreur(message(e, "Impossible de modifier le statut OTELIX Exchange."));
    } finally {
      setOccupe(null);
    }
  };

  return (
    <EcranHotel
      titre="OTELIX Exchange"
      chargement={chargement || (Boolean(hotelId) && ex.isLoading)}
      hotelId={hotelId}
      erreur={ex.isError}
      onReessayer={() => { ex.refetch(); }}
    >
      {d?.desactive ? (
        <Message
          icon="swap-horiz"
          title="OTELIX Exchange est momentanément désactivé"
          text="Le réseau d'entraide entre établissements sera réactivé prochainement."
          actionLabel="Retour au tableau de bord"
          onAction={() => router.replace("/pro/hotel" as never)}
        />
      ) : d ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={ex.isRefetching} onRefresh={() => { ex.refetch(); }} tintColor={colors.white} />}
        >
          <Text style={styles.titre}>OTELIX <Text style={{ color: colors.otelixRed }}>EXCHANGE</Text></Text>
          <Text style={stylesPro.detail}>
            <Tr>Monétisez vos demandes excédentaires (3% de commission passive) et captez les réservations des hôtels complets de votre ville.</Tr>
          </Text>

          {/* Participation au réseau */}
          <View style={stylesPro.carte}>
            <View style={styles.rangee}>
              <View style={[styles.icone, { backgroundColor: (d.exchangeActif ? VERT : colors.white50) + "1A" }]}>
                <Icon name={d.exchangeActif ? "published-with-changes" : "pause-circle-outline"} size={22} color={d.exchangeActif ? VERT : colors.white50} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={stylesPro.titre}><Tr>Participation au Réseau OTELIX Exchange</Tr></Text>
                <Pastille libelle={d.exchangeActif ? "Activé" : "Désactivé"} couleur={d.exchangeActif ? VERT : colors.white50} />
              </View>
            </View>
            <Text style={stylesPro.detail}>
              <Tr>
                {d.exchangeActif
                  ? "Votre établissement reçoit les clients des hôtels complets et perçoit 3% passifs lorsqu'un client est redirigé depuis chez vous."
                  : "Votre hôtel est actuellement masqué des suggestions alternatives. Réactivez pour capter des opportunités."}
              </Tr>
            </Text>
            <Button
              label={occupe === "participation" ? "Modification…" : d.exchangeActif ? "Désactiver l'Exchange" : "Activer OTELIX Exchange"}
              icon={d.exchangeActif ? "pause" : "play-arrow"}
              variant={d.exchangeActif ? "secondary" : "primary"}
              loading={occupe === "participation"}
              disabled={occupe !== null}
              onPress={() => basculer(d.exchangeActif)}
            />
          </View>

          {succes ? <Alerte couleur={VERT} icone="check-circle" texte={succes} onFermer={() => setSucces(null)} /> : null}
          {erreur ? <Alerte couleur="#F43F5E" icone="error" texte={erreur} onFermer={() => setErreur(null)} /> : null}

          {/* KPIs */}
          <Kpi icone="bolt" couleur={colors.otelixRed} libelle="Opportunités en Direct" valeur={String(d.stats.totalOpportunitiesActives)} sous="Disponibles dans votre secteur" />
          <View style={styles.kpis}>
            <Kpi icone="hotel" couleur={VERT} libelle="Séjours Gagnés" valeur={String(d.stats.nbOpportunitesGagnees)} sous={`+${fcfa(d.stats.totalChiffreGagne)} de CA additionnel`} couleurValeur={VERT} />
            <Kpi icone="outbox" couleur={colors.otelixRed} libelle="Clients Transférés" valeur={String(d.stats.nbOpportunitesTransferees)} sous="Quand votre hôtel était complet" />
          </View>

          <Puces
            valeur={onglet}
            onChange={setOnglet}
            options={[
              { cle: "exchange" as const, libelle: "Bourse Exchange", nombre: d.disponibles.length || undefined },
              { cle: "regles" as const, libelle: "Règles & Split 5%" },
            ]}
          />

          {onglet === "exchange" ? (
            <>
              <Text style={stylesPro.section}><Tr>Opportunités Disponibles à</Tr> {d.hotel?.ville || "Abidjan"}</Text>
              {d.disponibles.length === 0 ? (
                <View style={[stylesPro.carte, { alignItems: "center", paddingVertical: 24 }]}>
                  <Icon name="task-alt" size={34} color={colors.white20} />
                  <Text style={[stylesPro.titre, { textAlign: "center" }]}><Tr>Aucune demande en attente pour le moment</Tr></Text>
                  <Text style={[stylesPro.detail, { textAlign: "center" }]}>
                    <Tr>Dès qu&apos;un hôtel de standing similaire sera complet sur vos dates, les demandes apparaîtront instantanément ici.</Tr>
                  </Text>
                </View>
              ) : (
                d.disponibles.map((o) => <CarteOpportunite key={o.id} o={o} occupe={occupe === o.id} desactive={occupe !== null} onAccepter={() => accepter(o)} />)
              )}

              <View style={styles.separateur} />
              <View style={stylesPro.ligne}>
                <Text style={[stylesPro.section, { flex: 1 }]}><Tr>Vos Revenus Passifs (Commission 3% Apporteur)</Tr></Text>
              </View>
              <Text style={stylesPro.petit}>
                <Tr>Historique des clients ayant tenté de réserver chez vous lors de vos périodes de complet et redirigés vers un confrère.</Tr>
              </Text>
              <Pastille libelle={`${d.transferees.length} dossiers transférés`} couleur={colors.otelixRed} />
              {d.transferees.length === 0 ? (
                <View style={stylesPro.carte}>
                  <Text style={[stylesPro.detail, { textAlign: "center" }]}>
                    <Tr>Aucun client n&apos;a encore été redirigé vers d&apos;autres établissements. Dès que votre calendrier sera saturé, OTELIX Exchange travaillera automatiquement pour vous faire gagner 3% sur chaque chambre redistribuée.</Tr>
                  </Text>
                </View>
              ) : (
                d.transferees.map((o) => (
                  <View key={o.id} style={stylesPro.carte}>
                    <View style={stylesPro.ligne}>
                      <Text style={stylesPro.titre}>{o.client_nom}</Text>
                      <Text style={styles.commission}>+{fcfa(o.commission_apporteur_3pct)}</Text>
                    </View>
                    <Text style={stylesPro.detail}>{o.date_arrivee} · {o.assigned_hotel?.nom || T("En cours d'attribution")}</Text>
                    <View style={stylesPro.ligne}>
                      <Text style={stylesPro.petit}><Tr>Montant séjour :</Tr> {fcfa(o.budget_total)}</Text>
                      <Pastille libelle="Crédité au solde" couleur={VERT} />
                    </View>
                  </View>
                ))
              )}
            </>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={stylesPro.section}><Tr>Mécanique Financière & Split 5%</Tr></Text>
              <Regle icone="hotel" couleur={VERT} titre="Hôtel d'Accueil (95%)" texte="L'hôtel qui héberge le client perçoit 95% du montant brut de la réservation. Aucun frais additionnel ni mauvaise surprise." />
              <Regle icone="savings" couleur={colors.otelixRed} titre="Hôtel Apporteur (3%)" texte="L'hôtel complet qui a transmis la demande touche 3% de commission passive nette, directement créditée sur son solde bancaire ou Mobile Money." />
              <Regle icone="hub" couleur={colors.white} titre="OTELIX Platform (2%)" texte="OTELIX conserve 2% pour la couverture des frais d'infrastructure, l'encaissement sécurisé Jèko et l'assurance réservation." />
            </View>
          )}
        </ScrollView>
      ) : null}
    </EcranHotel>
  );
}

function CarteOpportunite({ o, occupe, desactive, onAccepter }: { o: OpportuniteExchange; occupe: boolean; desactive: boolean; onAccepter: () => void }) {
  const { T } = useT();
  return (
    <View style={stylesPro.carte}>
      <View style={styles.rangee}>
        <View style={styles.logo}>
          {o.source_hotel?.logo_url ? (
            <Image source={{ uri: o.source_hotel.logo_url }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Icon name="domain-disabled" size={22} color={colors.white50} />
          )}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={[styles.rangee, { gap: 6 }]}>
            <Pastille libelle="Hôtel Complet" couleur="#F43F5E" />
            <Text style={stylesPro.petit}>★ {o.etoiles_min} <Tr>étoiles</Tr></Text>
          </View>
          <Text style={stylesPro.titre}>{o.source_hotel?.nom || T("Établissement Partenaire")}</Text>
        </View>
      </View>
      <View style={styles.gain}>
        <Text style={stylesPro.petit}><Tr>Gain Net Remporté</Tr></Text>
        <Text style={styles.gainValeur}>{nombre(o.part_hotel_gagnant_95pct)} <Text style={{ fontSize: 12 }}>FCFA</Text></Text>
      </View>
      <View style={styles.details}>
        <Detail icone="person" libelle="Voyageur" valeur={o.client_nom} />
        <Detail icone="bed" libelle="Type de chambre" valeur={o.chambre_type} />
        <Detail icone="calendar-month" libelle="Dates" valeur={`${o.date_arrivee} ➔ ${o.date_depart} (${o.nb_nuits} ${o.nb_nuits > 1 ? "nuits" : "nuit"})`} />
        <Detail
          icone="monetization-on"
          libelle="Split Commission (5%)"
          valeur={`3% Apporteur (${nombre(o.commission_apporteur_3pct)} F) · 2% OTELIX (${nombre(o.commission_otelix_2pct)} F)`}
        />
      </View>
      <Button
        label={occupe ? "Attribution en cours..." : `Accepter & Remporter la réservation (${fcfa(o.part_hotel_gagnant_95pct)})`}
        icon="verified"
        loading={occupe}
        disabled={desactive}
        onPress={onAccepter}
      />
    </View>
  );
}

function Detail({ icone, libelle, valeur }: { icone: IconName; libelle: string; valeur: string }) {
  return (
    <View style={styles.detail}>
      <Icon name={icone} size={15} color={colors.otelixRed} />
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr> :</Text>
      <Text style={[stylesPro.detail, { flex: 1, textAlign: "right" }]}>{valeur}</Text>
    </View>
  );
}

function Kpi({ icone, couleur, libelle, valeur, sous, couleurValeur }: { icone: IconName; couleur: string; libelle: string; valeur: string; sous: string; couleurValeur?: string }) {
  return (
    <View style={[stylesPro.carte, { flex: 1 }]}>
      <View style={stylesPro.ligne}>
        <Text style={styles.kpiLibelle} numberOfLines={2}><Tr>{libelle}</Tr></Text>
        <Icon name={icone} size={18} color={couleur} />
      </View>
      <Text style={[styles.kpiValeur, couleurValeur ? { color: couleurValeur } : null]}>{valeur}</Text>
      <Text style={stylesPro.petit}><Tr>{sous}</Tr></Text>
    </View>
  );
}

function Regle({ icone, couleur, titre, texte }: { icone: IconName; couleur: string; titre: string; texte: string }) {
  return (
    <View style={[stylesPro.carte, { borderColor: couleur + "33" }]}>
      <View style={[styles.rangee, { gap: 8 }]}>
        <Icon name={icone} size={20} color={couleur} />
        <Text style={[stylesPro.titre, { color: couleur }]}><Tr>{titre}</Tr></Text>
      </View>
      <Text style={stylesPro.detail}><Tr>{texte}</Tr></Text>
    </View>
  );
}

function Alerte({ couleur, icone, texte, onFermer }: { couleur: string; icone: IconName; texte: string; onFermer: () => void }) {
  const { T } = useT();
  return (
    <View style={[styles.alerte, { borderColor: couleur + "55", backgroundColor: couleur + "15" }]}>
      <Icon name={icone} size={20} color={couleur} />
      <Text style={[stylesPro.detail, { flex: 1, color: couleur }]}>{texte}</Text>
      <Pressable onPress={onFermer} hitSlop={10} accessibilityLabel={T("Fermer")}>
        <Icon name="close" size={18} color={couleur} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  titre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 26 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 12 },
  icone: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  kpis: { flexDirection: "row", gap: 10 },
  kpiLibelle: { color: colors.white60, fontFamily: fonts.interBold, fontSize: 10, textTransform: "uppercase", flex: 1 },
  kpiValeur: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 28 },
  logo: { width: 48, height: 48, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  gain: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  gainValeur: { color: VERT, fontFamily: fonts.syneBold, fontSize: 20 },
  details: { backgroundColor: colors.card, borderRadius: 12, padding: 12, gap: 8 },
  detail: { flexDirection: "row", alignItems: "center", gap: 6 },
  commission: { color: colors.otelixRed, fontFamily: fonts.syneBold, fontSize: 14 },
  separateur: { height: 1, backgroundColor: colors.white10, marginVertical: 6 },
  alerte: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
});
