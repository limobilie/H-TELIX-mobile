import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import * as Print from "expo-print";
import { useMemo, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EcranHotel, Puces, stylesPro } from "@/components/pro/Commun";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { useHotelPro } from "@/hooks/pro";
import { useQrCodes, type EmployeQr } from "@/hooks/pro-etablissement";
import { alerte } from "@/lib/alerte";
import { API_URL } from "@/lib/config";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";

/** Même générateur d'image QR que la page web (api.qrserver.com). */
function urlQr(contenu: string, taille = 220): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${taille}x${taille}&data=${encodeURIComponent(contenu)}&bgcolor=ffffff&color=111111&qzone=1&format=png`;
}

/** Échappe un texte inséré dans le HTML imprimé (noms saisis par l'hôtel). */
function h(v: string | null | undefined): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const BASE = API_URL.replace(/\/$/, "");
type Onglet = "borne" | "employes";

/**
 * QR Codes (web/app/admin/qr-codes) : QR unique de la borne d'accueil
 * (arrivée et départ du voyageur) et badges de pointage du personnel
 * (formule Prestige). Impression par la feuille d'impression du téléphone.
 */
export default function QrCodesScreen() {
  const insets = useSafeAreaInsets();
  const { Tauto } = useT();
  const { chargement, hotelId } = useHotelPro();
  const qr = useQrCodes(hotelId);
  const [onglet, setOnglet] = useState<Onglet>("borne");
  const [recherche, setRecherche] = useState("");

  const hotelNom = qr.data?.hotelNom ?? "";
  const lienBorne = `${BASE}/checkin-digital?hotel=${hotelId ?? ""}`;
  const lienPointage = (jeton: string) => `${BASE}/pointage/scan/${jeton}`;

  const employes = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return (qr.data?.employes ?? []).filter((e) =>
      !q || `${e.prenom} ${e.nom}`.toLowerCase().includes(q) || (e.role ?? "").toLowerCase().includes(q) || (e.departement ?? "").toLowerCase().includes(q),
    );
  }, [qr.data, recherche]);

  const copier = async (texte: string) => { await Clipboard.setStringAsync(texte); alerte(Tauto("Lien copié !")); };
  const imprimer = async (html: string) => {
    try { await Print.printAsync({ html }); } catch { /* impression annulée */ }
  };

  const imprimerBorne = () => imprimer(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;color:#111}
    .standee{border:2px solid #e5e7eb;border-radius:32px;padding:48px 40px;text-align:center;width:440px;display:flex;flex-direction:column;align-items:center;gap:20px}
    .badge{background:#e5000a;color:#fff;font-size:11px;letter-spacing:3px;font-weight:800;padding:6px 20px;border-radius:30px;text-transform:uppercase}
    .hotel{font-size:26px;font-weight:900;color:#111}
    .subtitle{font-size:13px;color:#666;text-transform:uppercase;letter-spacing:2px;font-weight:600}
    .qrbox{padding:16px;border-radius:24px;border:1px solid #eee}
    .qr{width:260px;height:260px;display:block}
    .steps{display:flex;flex-direction:column;gap:12px;width:100%}
    .step{display:flex;align-items:center;gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;padding:12px 16px;text-align:left}
    .n{width:36px;height:36px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:900}
    .in{background:rgba(229,0,10,.15);color:#e5000a}.out{background:rgba(16,185,129,.15);color:#10b981}
    h4{font-size:13px;font-weight:700;color:#0f172a}p.t{font-size:11px;color:#64748b;margin-top:2px}
    .footer{font-size:10px;color:#94a3b8;letter-spacing:1px;text-transform:uppercase}
  </style></head><body><div class="standee">
    <div class="badge">BORNE D'ACCUEIL</div>
    <div><p class="hotel">${h(hotelNom)}</p><p class="subtitle">${h(Tauto("Entrée & Sortie Express"))}</p></div>
    <div class="qrbox"><img src="${urlQr(lienBorne, 260)}" class="qr"/></div>
    <div class="steps">
      <div class="step"><div class="n in">1</div><div><h4>${h(Tauto("À l'arrivée (Check-in)"))}</h4><p class="t">${h(Tauto("Scannez pour confirmer votre présence & obtenir votre chambre"))}</p></div></div>
      <div class="step"><div class="n out">2</div><div><h4>${h(Tauto("Au départ (Check-out)"))}</h4><p class="t">${h(Tauto("Scannez pour libérer votre chambre & clôturer votre séjour"))}</p></div></div>
    </div>
    <p class="footer">OTELIX HOSPITALITY OS · SANS FILE D'ATTENTE</p>
  </div></body></html>`);

  const carteBadge = (e: EmployeQr, taille: number) => `<div class="card">
    <p class="hotel">${h(hotelNom)}</p><p class="nom">${h(e.prenom)} ${h(e.nom).toUpperCase()}</p>
    <p class="role">${h(e.role)}</p><p class="dept">${h(e.departement)}</p><div class="bar"></div>
    <img src="${urlQr(lienPointage(e.qr_token), taille)}" style="width:${taille}px;height:${taille}px"/>
    <p class="scan">${h(Tauto("Badge de Pointage"))}</p><p class="svc">${h(Tauto("Scannez pour pointer votre arrivée/départ"))}</p>
  </div>`;
  const STYLE_BADGES = `*{margin:0;padding:0;box-sizing:border-box}body{font-family:Arial;background:#fff;padding:16px}
    h1{text-align:center;font-size:18px;margin-bottom:4px}.sub{text-align:center;font-size:12px;color:#999;margin-bottom:20px}
    .grid{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}
    .card{width:30%;min-width:180px;border-radius:16px;padding:16px;text-align:center;border:1px solid #e5e7eb;page-break-inside:avoid;display:flex;flex-direction:column;align-items:center;gap:5px}
    .hotel{font-size:8px;letter-spacing:3px;color:#aaa;font-weight:700;text-transform:uppercase}
    .nom{font-size:16px;font-weight:900;color:#111}.role{font-size:11px;color:#B8952A;font-weight:600}
    .dept{font-size:10px;color:#888}.bar{width:36px;height:2px;background:#111;border-radius:2px;margin:4px 0}
    .scan{font-size:12px;font-weight:700;color:#111}.svc{font-size:9px;color:#aaa}`;

  const imprimerTous = () => imprimer(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>${STYLE_BADGES}</style></head><body>
    <h1>${h(Tauto("Badges QR Pointage"))} — ${h(hotelNom)}</h1>
    <p class="sub">${employes.length} ${h(Tauto("employé(s)"))} · ${new Date().toLocaleDateString("fr-FR")}</p>
    <div class="grid">${employes.map((e) => carteBadge(e, 160)).join("")}</div></body></html>`);

  const imprimerUn = (e: EmployeQr) => imprimer(`<!DOCTYPE html><html><head><meta charset="UTF-8"/><style>${STYLE_BADGES}
    body{display:flex;align-items:center;justify-content:center;min-height:90vh}.card{width:300px}</style></head>
    <body>${carteBadge(e, 200)}</body></html>`);

  const onglets: { cle: Onglet; libelle: string }[] = [{ cle: "borne", libelle: "Borne Entrée & Sortie" }];
  if (qr.data?.prestige) onglets.push({ cle: "employes", libelle: "Pointage Personnel" });

  return (
    <EcranHotel
      titre="QR Codes"
      chargement={chargement || (Boolean(hotelId) && qr.isLoading)}
      hotelId={hotelId}
      erreur={qr.isError}
      onReessayer={() => { qr.refetch(); }}
    >
      {onglet === "borne" || !qr.data?.prestige ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}>
          {onglets.length > 1 ? <Puces options={onglets} valeur={onglet} onChange={setOnglet} /> : null}

          <View style={[stylesPro.carte, { alignItems: "center", gap: 12 }]}>
            <View style={styles.qrBoite}>
              <Text style={styles.qrMarque}>OTELIX ACCESS</Text>
              <Image source={{ uri: urlQr(lienBorne, 440) }} style={styles.qrGrand} contentFit="contain" accessibilityLabel={Tauto("QR Entrée & Sortie")} />
              <Text style={styles.qrHotel} numberOfLines={1}>{hotelNom}</Text>
            </View>
            <Text style={styles.puceRouge}><Tr>{"À afficher à l'accueil / entrée"}</Tr></Text>
          </View>

          <View style={stylesPro.carte}>
            <Text style={stylesPro.titre}><Tr>{"Borne d'Accueil & de Présence"}</Tr></Text>
            <Text style={stylesPro.detail}>
              <Tr>{"Placé à l'entrée ou au comptoir de réception, ce QR code unifié gère automatiquement tout le parcours du voyageur sans manipulation manuelle."}</Tr>
            </Text>
            <Etape icone="login" couleur={colors.otelixRed} titre="1. À l'Arrivée (Check-in)"
              texte="Le voyageur scanne pour confirmer sa présence. Ses informations et sa réservation sont instantanément reconnues et pré-remplies. L'hôtel est notifié et la chambre passe en occupée." />
            <Etape icone="logout" couleur={colors.success} titre="2. Au Départ (Check-out)"
              texte="Le voyageur scanne à nouveau le même QR code en partant. Le système reconnaît qu'il s'en va, clôture son séjour, libère sa chambre pour le ménage et notifie immédiatement la réception." />
          </View>

          <Button label="Imprimer le badge d'accueil" onPress={imprimerBorne} />
          <Button label="Copier le lien" variant="secondary" onPress={() => copier(lienBorne)} />
          <Text style={[stylesPro.petit, { textAlign: "center" }]} selectable>{lienBorne}</Text>
        </ScrollView>
      ) : (
        <FlatList
          data={employes}
          keyExtractor={(e) => e.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
          refreshing={qr.isRefetching}
          onRefresh={() => { qr.refetch(); }}
          ListHeaderComponent={
            <View style={{ gap: 12, marginBottom: 2 }}>
              <Puces options={onglets} valeur={onglet} onChange={(v) => { setOnglet(v); setRecherche(""); }} />
              <View style={[stylesPro.carte, styles.info]}>
                <Icon name="info" size={18} color={colors.otelixRed} />
                <Text style={[stylesPro.detail, { flex: 1 }]}>
                  <Tr>Chaque employé a son QR unique. Il scanne en arrivant et en partant pour enregistrer son temps de présence.</Tr>
                </Text>
              </View>
              <Field label={Tauto("Chercher…")} value={recherche} onChangeText={setRecherche} autoCapitalize="none" />
              {employes.length > 0 ? (
                <Button label={`${Tauto("Tout imprimer")} (${employes.length})`} onPress={imprimerTous} />
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <Text style={stylesPro.vide}>
              {Tauto(recherche ? "Aucun résultat" : "Aucun employé enregistré. Ajoutez des employés dans la page Personnel.")}
            </Text>
          }
          renderItem={({ item: e }) => (
            <View style={[stylesPro.carte, styles.badge]}>
              <Text style={[stylesPro.titre, { textAlign: "center" }]} numberOfLines={2}>{e.prenom} {e.nom}</Text>
              <Text style={styles.role} numberOfLines={1}>{e.role}</Text>
              <Text style={stylesPro.petit} numberOfLines={1}>{e.departement}</Text>
              <View style={styles.qrPetitFond}>
                <Image source={{ uri: urlQr(lienPointage(e.qr_token), 300) }} style={styles.qrPetit} contentFit="contain" />
              </View>
              <View style={styles.actionsBadge}>
                <View style={{ flex: 1 }}>
                  <Button label="Imprimer" variant="secondary" onPress={() => imprimerUn(e)} />
                </View>
                <Button label="Copier" variant="ghost" onPress={() => copier(lienPointage(e.qr_token))} />
              </View>
            </View>
          )}
        />
      )}
    </EcranHotel>
  );
}

function Etape({ icone, couleur, titre, texte }: { icone: "login" | "logout"; couleur: string; titre: string; texte: string }) {
  return (
    <View style={styles.etape}>
      <View style={styles.etapeTitre}>
        <Icon name={icone} size={18} color={couleur} />
        <Text style={[stylesPro.titre, { color: couleur, fontSize: 14 }]}><Tr>{titre}</Tr></Text>
      </View>
      <Text style={stylesPro.petit}><Tr>{texte}</Tr></Text>
    </View>
  );
}

const styles = StyleSheet.create({
  qrBoite: { backgroundColor: "#FFFFFF", borderRadius: 24, padding: 16, alignItems: "center", gap: 6 },
  qrMarque: { color: colors.otelixRed, fontFamily: fonts.interBold, fontSize: 10, letterSpacing: 2 },
  qrGrand: { width: 220, height: 220 },
  qrHotel: { color: "#374151", fontFamily: fonts.interMedium, fontSize: 12, maxWidth: 220 },
  puceRouge: { color: colors.otelixRed, fontFamily: fonts.interMedium, fontSize: 12, backgroundColor: "rgba(229,0,10,0.1)", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: "hidden" },
  etape: { gap: 4, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.white10, marginTop: 6 },
  etapeTitre: { flexDirection: "row", alignItems: "center", gap: 8 },
  info: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  badge: { flex: 1, alignItems: "center" },
  role: { color: colors.otelixRed, fontFamily: fonts.interMedium, fontSize: 12 },
  qrPetitFond: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 8, marginTop: 4 },
  qrPetit: { width: 120, height: 120 },
  actionsBadge: { flexDirection: "row", gap: 6, alignSelf: "stretch", alignItems: "center", marginTop: 4 },
});
