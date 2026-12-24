import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Pastille, stylesPro } from "@/components/pro/Commun";
import { EmailClient } from "@/components/pro/EnvoisCrm";
import { STATUTS_RESA } from "@/components/pro/ReservationCarte";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { dureeAffichee, useHotelPro } from "@/hooks/pro";
import { NIVEAUX, progressionNiveau, useClientCrm, useCrm } from "@/hooks/pro-crm";
import { dateCourte, fcfa, nombre } from "@/lib/format";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Fiche client du CRM (web/app/admin/crm/[id]). */
export default function FicheClientScreen() {
  const insets = useSafeAreaInsets();
  const { T, Tauto } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { chargement, hotelId } = useHotelPro();
  const fiche = useClientCrm(hotelId, id);
  const crm = useCrm(hotelId);
  const [email, setEmail] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  const d = fiche.data;
  const c = d?.client;
  const actives = (d?.reservations ?? []).filter((r) => r.statut !== "annulee");
  const prog = c ? progressionNiveau(c) : null;
  const niveau = c ? NIVEAUX[c.tier] ?? NIVEAUX.standard : null;
  const p = c?.preferences ?? {};
  const chambre = (cid: string | null) => d?.chambres.find((x) => x.id === cid);

  return (
    <EcranHotel
      titre={c ? `${c.prenom} ${c.nom}`.trim() : "Client"}
      chargement={chargement || (Boolean(hotelId) && fiche.isLoading)}
      hotelId={hotelId}
      erreur={fiche.isError}
      onReessayer={() => { fiche.refetch(); }}
    >
      {!c || !niveau ? (
        <Text style={[stylesPro.vide, { padding: 24 }]}><Tr>{"Client introuvable"}</Tr></Text>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}>
          <View style={stylesPro.ligne}>
            <Pastille libelle={niveau.libelle} couleur={niveau.couleur} />
            <Text style={stylesPro.petit}><Tr>{"Client depuis"}</Tr> {dateCourte(c.created_at)}</Text>
          </View>

          <View style={styles.kpis}>
            <Kpi libelle="Total dépensé" valeur={fcfa(c.depenses_totales)} couleur={NIVEAUX.gold.couleur} />
            <Kpi libelle="Total séjours" valeur={nombre(c.nb_sejours)} couleur={colors.success} />
          </View>
          <View style={styles.kpis}>
            <Kpi libelle="Séjours (nuitée)" valeur={nombre(actives.filter((r) => r.mode_facturation !== "heure").length)} />
            <Kpi libelle="Séjours (à l'heure)" valeur={nombre(actives.filter((r) => r.mode_facturation === "heure").length)} />
          </View>

          <Section icone="contact-page" titre="Contact">
            <Ligne libelle="Ville" valeur={`${c.ville ?? "—"}${c.pays ? `, ${c.pays}` : ""}`} />
            {c.email ? (
              <Pressable onPress={() => Linking.openURL(`mailto:${c.email}`)}><Ligne libelle="Email" valeur={c.email} /></Pressable>
            ) : <Ligne libelle="Email" valeur="—" />}
            {c.telephone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${c.telephone}`)}><Ligne libelle="Téléphone" valeur={c.telephone} /></Pressable>
            ) : <Ligne libelle="Téléphone" valeur="—" />}
            {crm.data && c.email ? <Button label="Envoyer un email" icon="email" variant="secondary" onPress={() => setEmail(true)} /> : null}
          </Section>

          <Section icone="stars" titre="Fidélité">
            {prog ? (
              <>
                <View style={stylesPro.ligne}>
                  <Text style={stylesPro.detail}>{Tauto("Vers")} {NIVEAUX[prog.suivant].libelle}</Text>
                  <Text style={stylesPro.titre}>{prog.pct}%</Text>
                </View>
                <View style={styles.jauge}><View style={[styles.jaugePleine, { width: `${prog.pct}%`, backgroundColor: NIVEAUX[prog.suivant].couleur }]} /></View>
                <Text style={stylesPro.petit}>
                  {Tauto("Encore")} {prog.sejoursRestants} {Tauto("séjour(s) ou")} {fcfa(prog.depensesRestantes)} {Tauto("pour passer")} {NIVEAUX[prog.suivant].libelle}
                </Text>
              </>
            ) : (
              <Text style={stylesPro.detail}><Tr>{"Niveau maximum atteint"}</Tr></Text>
            )}
          </Section>

          <Section icone="badge" titre="Pièce d'identité">
            {p.client_form_filled_at ? (
              <Text style={stylesPro.petit}><Tr>{"Dossier soumis en ligne le"}</Tr> {dateCourte(p.client_form_filled_at)}</Text>
            ) : (
              <Text style={stylesPro.petit}><Tr>{"Dossier non encore soumis"}</Tr></Text>
            )}
            {p.cni_numero ? <Ligne libelle="Numéro CNI" valeur={p.cni_numero} /> : null}
            {p.cni_nationalite ? <Ligne libelle="Nationalité" valeur={p.cni_nationalite} /> : null}
            {p.cni_expiration ? <Ligne libelle="Expiration" valeur={dateCourte(p.cni_expiration)} /> : null}
            {d.photos.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {d.photos.map((ph) => (
                  <Pressable key={ph.libelle} onPress={() => setPhoto(ph.url)} style={{ gap: 4 }} accessibilityLabel={Tauto(ph.libelle)}>
                    <Image source={{ uri: ph.url }} style={styles.vignette} contentFit="cover" />
                    <Text style={stylesPro.petit}><Tr>{ph.libelle}</Tr></Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </Section>

          <Section icone="history" titre="Historique des réservations">
            {d.reservations.length ? (
              d.reservations.map((r) => {
                const s = STATUTS_RESA[r.statut] ?? { libelle: r.statut, couleur: colors.white50 };
                const ch = chambre(r.chambre_id);
                return (
                  <View key={r.id} style={styles.resa}>
                    <View style={stylesPro.ligne}>
                      <Text style={stylesPro.titre}>{ch ? `${T("Ch.")} ${ch.numero}` : "—"} · {dateCourte(r.date_arrivee)}</Text>
                      <Pastille libelle={s.libelle} couleur={s.couleur} />
                    </View>
                    <View style={stylesPro.ligne}>
                      <Text style={stylesPro.petit}>{dureeAffichee(r)} · {Tauto("Réf.")} {r.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={stylesPro.detail}>{fcfa(r.montant_total)}</Text>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={stylesPro.petit}><Tr>{"Aucune réservation."}</Tr></Text>
            )}
          </Section>
        </ScrollView>
      )}

      {email && c && crm.data ? <EmailClient client={c} contact={crm.data.contact} hotelId={hotelId} onClose={() => setEmail(false)} /> : null}
      <Modal visible={Boolean(photo)} transparent animationType="fade" onRequestClose={() => setPhoto(null)}>
        <Pressable style={styles.visionneuse} onPress={() => setPhoto(null)} accessibilityLabel={Tauto("Fermer")}>
          {photo ? <Image source={{ uri: photo }} style={styles.pleine} contentFit="contain" /> : null}
          <View style={[styles.fermer, { top: insets.top + 12 }]}><Icon name="close" size={24} /></View>
        </Pressable>
      </Modal>
    </EcranHotel>
  );
}

function Kpi({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValeur, couleur ? { color: couleur } : null]} numberOfLines={1} adjustsFontSizeToFit>{valeur}</Text>
      <Text style={stylesPro.petit} numberOfLines={1}><Tr>{libelle}</Tr></Text>
    </View>
  );
}

function Section({ icone, titre, children }: { icone: "contact-page" | "stars" | "badge" | "history"; titre: string; children: React.ReactNode }) {
  return (
    <View style={stylesPro.carte}>
      <View style={styles.titreSection}>
        <Icon name={icone} size={18} color={colors.otelixRed} />
        <Text style={stylesPro.titre}><Tr>{titre}</Tr></Text>
      </View>
      {children}
    </View>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={stylesPro.ligne}>
      <Text style={stylesPro.petit}><Tr>{libelle}</Tr></Text>
      <Text style={[stylesPro.detail, { flexShrink: 1, textAlign: "right" }]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, gap: 2 },
  kpiValeur: { color: colors.white, fontFamily: fonts.interBold, fontSize: 18 },
  titreSection: { flexDirection: "row", alignItems: "center", gap: 8 },
  jauge: { height: 4, borderRadius: 2, backgroundColor: colors.white10, overflow: "hidden" },
  jaugePleine: { height: 4 },
  vignette: { width: 96, height: 72, borderRadius: 10, backgroundColor: colors.white08 },
  resa: { gap: 4, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  visionneuse: { flex: 1, backgroundColor: "rgba(0,0,0,0.95)", alignItems: "center", justifyContent: "center" },
  pleine: { width: "100%", height: "80%" },
  fermer: { position: "absolute", right: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.white10 },
});
