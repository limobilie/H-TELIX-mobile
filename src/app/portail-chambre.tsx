import { useMutation, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Field } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { Tr } from "@/components/ui/Tr";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { fcfa } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useT } from "@/providers/LangProvider";
import { colors, fonts } from "@/theme";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

/** Mêmes lectures que web/app/room-service/[hotelId]/[numeroChambre] (clé anon, RLS). */
interface Hotel { nom: string; adresse: string | null; telephone: string | null; email: string | null; ville: string | null; features: string[] | null }
interface Chambre { id: string; numero: string; type: string; statut: string }
interface Plat { id: string; nom: string; nom_en: string | null; description: string | null; description_en: string | null; prix: number; categorie: string; photo_url: string | null }
interface Soin { id: string; nom: string; nom_en: string | null; description: string | null; description_en: string | null; duree_min: number | null; prix: number; categorie: string; photo_url: string | null }
interface Portail { hotel: Hotel | null; chambre: Chambre | null; menu: Plat[]; soins: Soin[]; hotelId: string; numero: string }

type Service = "roomservice" | "spa" | "signalement" | "menage" | "reveil" | "taxi" | "infos" | "satisfaction" | "depart";

const TUILES: { id: Service; icon: IconName; label: string; sub: string; requiert: string | null }[] = [
  { id: "roomservice", icon: "room-service", label: "Room Service", sub: "Commander à manger", requiert: "restaurant" },
  { id: "spa", icon: "spa", label: "Spa & Massage", sub: "Réserver un soin", requiert: "spa" },
  { id: "signalement", icon: "report-problem", label: "Signaler", sub: "Un problème technique", requiert: null },
  { id: "menage", icon: "cleaning-services", label: "Ménage", sub: "Serviettes, nettoyage", requiert: null },
  { id: "reveil", icon: "alarm", label: "Réveil", sub: "Programmer une alarme", requiert: null },
  { id: "taxi", icon: "local-taxi", label: "Taxi / Transport", sub: "Réserver un trajet", requiert: "airport" },
  { id: "infos", icon: "info", label: "Infos Hôtel", sub: "Contacts et adresse", requiert: null },
  { id: "satisfaction", icon: "star", label: "Satisfaction", sub: "Donner votre avis", requiert: null },
  { id: "depart", icon: "logout", label: "Départ", sub: "Confirmer mon départ", requiert: null },
];

const MENAGE = ["Ménage complet", "Serviettes propres", "Changement de draps", "Vider les poubelles", "Produits d'hygiène", "Oreillers supplémentaires"];
const SIGNALEMENTS: { id: string; label: string; icon: IconName }[] = [
  { id: "climatisation", label: "Climatisation", icon: "ac-unit" },
  { id: "plomberie", label: "Plomberie / eau", icon: "plumbing" },
  { id: "électricité", label: "Électricité", icon: "lightbulb" },
  { id: "serrure", label: "Serrure / porte", icon: "lock" },
  { id: "tv", label: "TV / Télécommande", icon: "tv" },
  { id: "wifi", label: "WiFi", icon: "wifi" },
  { id: "autre", label: "Autre problème", icon: "build" },
];
const NOTES = ["", "Décevant", "Passable", "Correct", "Bien", "Excellent"];
const STATUT_COMMANDE: Record<string, string> = {
  en_attente: "Commande reçue",
  en_preparation: "En préparation",
  en_livraison: "En route",
  livre: "Livrée, bon appétit !",
  annule: "Annulée",
};
const STATUT_COMMANDE_RESTAURANT: Record<string, string> = { ...STATUT_COMMANDE, en_livraison: "Prête à servir", livre: "Servie, bon appétit !" };

const photo = (u: string | null) => (u ? (u.startsWith("/") ? `${API_URL}${u}` : u) : null);

/**
 * Portail de la chambre — port natif de web/app/room-service/[hotelId]/[numeroChambre]
 * (QR collé sur la porte, sans compte). Le jeton signé du QR est renvoyé aux routes
 * /api/room-service/ticket, /commande et /api/chambre/checkin|checkout, qui le vérifient.
 * L'ancien QR /chambre/<id> est résolu ici vers le même portail.
 */
export default function PortailChambreScreen() {
  const params = useLocalSearchParams<{ hotel?: string; chambre?: string; chambreId?: string; token?: string }>();
  const token = params.token ?? "";
  const insets = useSafeAreaInsets();
  const { T, lang } = useT();
  const [service, setService] = useState<Service | null>(null);
  const [statut, setStatut] = useState<string | null>(null);

  const portail = useQuery({
    queryKey: ["portail-chambre", params.hotel, params.chambre, params.chambreId],
    queryFn: async (): Promise<Portail | null> => {
      let hotelId = params.hotel ?? "";
      let numero = params.chambre ?? "";
      if (params.chambreId) {
        const { data } = await supabase.from("chambres").select("numero, hotel_id").eq("id", params.chambreId).maybeSingle();
        if (!data) return null;
        hotelId = data.hotel_id as string;
        numero = String(data.numero);
      }
      if (!hotelId || !numero) return null;
      const [h, ch, m, s] = await Promise.all([
        supabase.from("hotels").select("nom,adresse,telephone,email,ville,features").eq("id", hotelId).maybeSingle(),
        supabase.from("chambres").select("id,numero,type,statut").eq("hotel_id", hotelId).eq("numero", numero).maybeSingle(),
        supabase.from("menu_items").select("*").eq("hotel_id", hotelId).eq("disponible", true).order("categorie"),
        supabase.from("services_spa").select("*").eq("hotel_id", hotelId).eq("disponible", true).order("categorie"),
      ]);
      return {
        hotel: (h.data as Hotel | null) ?? null,
        chambre: (ch.data as Chambre | null) ?? null,
        menu: (m.data as Plat[] | null) ?? [],
        soins: (s.data as Soin[] | null) ?? [],
        hotelId,
        numero,
      };
    },
  });

  const arrivee = useMutation({
    mutationFn: () => api<{ statut: string }>("/api/chambre/checkin", { method: "POST", body: { chambreId: portail.data!.chambre!.id, token } }),
    onSuccess: () => setStatut("occupee"),
  });

  if (portail.isLoading) return <Loading />;
  const p = portail.data;
  if (!p?.chambre) {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message icon="error-outline" title="Chambre introuvable" text="Ce QR code ne correspond à aucune chambre active." />
      </View>
    );
  }
  const statutChambre = statut ?? p.chambre.statut;
  const nomHotel = p.hotel?.nom ?? "";
  const tr = (fr: string, en: string | null) => (lang === "en" && en ? en : fr);

  if (statutChambre === "depart") {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message icon="check-circle" title="Départ confirmé" text="Merci pour votre séjour ! L'équipe de l'hôtel a été prévenue." actionLabel="Fermer" onAction={() => router.back()} />
      </View>
    );
  }

  if (statutChambre === "reservee") {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <View style={styles.centre}>
          <View style={styles.rond}><Icon name="meeting-room" size={40} color={colors.white} /></View>
          <Text style={styles.grandTitre}><Tr>{"Bienvenue !"}</Tr></Text>
          <Text style={styles.texte}><Tr>{"Vous venez d'arriver dans votre chambre ? Confirmez pour activer les services (room service, ménage, etc.)."}</Tr></Text>
          <Text style={styles.pastille}>{nomHotel} · {T("Chambre")} {p.numero}</Text>
          {arrivee.isError ? <Text style={styles.erreur}>{arrivee.error instanceof ApiError ? arrivee.error.message : T("Erreur réseau. Réessayez.")}</Text> : null}
          <Button label="Confirmer mon arrivée" icon="how-to-reg" loading={arrivee.isPending} onPress={() => arrivee.mutate()} style={{ alignSelf: "stretch" }} />
        </View>
      </View>
    );
  }

  if (statutChambre !== "occupee") {
    return (
      <View style={styles.page}>
        <ScreenHeader />
        <Message
          icon="no-accounts"
          title="Service indisponible"
          text="Cette chambre n'est pas encore occupée par un client. Les services ne sont accessibles qu'après l'enregistrement (check-in) à la réception."
        />
      </View>
    );
  }

  const features = p.hotel?.features ?? [];
  const tuiles = TUILES.filter((t) => (t.id !== "taxi" || TAXI_ACTIF) && (!t.requiert || features.includes(t.requiert)));

  return (
    <View style={styles.page}>
      <ScreenHeader title={nomHotel} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 16 }}>
        <View style={{ alignItems: "center", gap: 4 }}>
          <View style={styles.rond}><Icon name="hotel" size={30} color={colors.white} /></View>
          <Text style={styles.texte}>{T("Chambre")} {p.numero} · {T("Bienvenue !")}</Text>
        </View>
        <View style={styles.grille}>
          {tuiles.map((t) => (
            <Pressable key={t.id} onPress={() => setService(t.id)} style={styles.tuile}>
              <Icon name={t.icon} size={26} color={t.id === "depart" ? colors.white70 : colors.otelixRed} />
              <Text style={styles.tuileTitre}><Tr>{t.label}</Tr></Text>
              <Text style={styles.tuileSub}><Tr>{t.sub}</Tr></Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {service === "roomservice" ? (
        <RoomService p={p} token={token} restaurant={features.includes("restaurant")} tr={tr} onClose={() => setService(null)} />
      ) : null}
      {service === "infos" ? <Infos hotel={p.hotel} onClose={() => setService(null)} /> : null}
      {service === "depart" ? (
        <Depart chambreId={p.chambre.id} token={token} onDone={() => setStatut("depart")} onClose={() => setService(null)} />
      ) : null}
      {service && service !== "roomservice" && service !== "infos" && service !== "depart" ? (
        <Demande service={service} p={p} token={token} tr={tr} onClose={() => setService(null)} />
      ) : null}
    </View>
  );
}

/** Ticket du portail : POST /api/room-service/ticket { hotelId, numeroChambre, token, type, description, priorite }. */
function useTicket(p: Portail, token: string) {
  return useMutation({
    mutationFn: (t: { type: string; description: string; priorite: string }) =>
      api("/api/room-service/ticket", { method: "POST", body: { hotelId: p.hotelId, numeroChambre: p.numero, token, ...t } }),
  });
}

function Demande({ service, p, token, tr, onClose }: { service: Exclude<Service, "roomservice" | "infos" | "depart">; p: Portail; token: string; tr: (fr: string, en: string | null) => string; onClose: () => void }) {
  const { T } = useT();
  const ticket = useTicket(p, token);
  const [choix, setChoix] = useState<string[]>([]);
  const [heure, setHeure] = useState("");
  const [texte, setTexte] = useState("");
  const [destination, setDestination] = useState("");
  const [passagers, setPassagers] = useState("1");
  const [note, setNote] = useState(0);
  const [erreur, setErreur] = useState("");

  const titres: Record<typeof service, string> = {
    spa: "Spa & Massage",
    signalement: "Signaler un problème",
    menage: "Ménage",
    reveil: "Réveil",
    taxi: "Taxi / Transport",
    satisfaction: "Votre satisfaction",
  };

  const envoyer = () => {
    setErreur("");
    let t: { type: string; description: string; priorite: string } | null = null;
    if (service === "spa") {
      const soin = p.soins.find((s) => s.id === choix[0]);
      const libelle = p.soins.length > 0 ? soin?.nom : texte.trim();
      if (!libelle || !heure.trim()) return setErreur(T("Type de soin et heure obligatoires."));
      const description = soin
        ? `${soin.nom} (${soin.duree_min ? `${soin.duree_min} min, ` : ""}${fcfa(soin.prix)}) — ${heure.trim()}${texte.trim() ? ` — ${texte.trim()}` : ""}`
        : `${texte.trim()} — ${heure.trim()}`;
      t = { type: "Spa", description, priorite: "moyenne" };
    } else if (service === "signalement") {
      if (!choix[0] || texte.trim().length < 3) return setErreur(T("Choisissez le type de problème et décrivez-le."));
      t = { type: choix[0], description: texte.trim(), priorite: "haute" };
    } else if (service === "menage") {
      if (choix.length === 0) return setErreur(T("Sélectionnez au moins une option."));
      t = { type: "Ménage", description: `${choix.join(", ")}${texte.trim() ? ` — Note: ${texte.trim()}` : ""}`, priorite: "basse" };
    } else if (service === "reveil") {
      if (!heure.trim()) return setErreur(T("Veuillez saisir l'heure."));
      t = { type: "Réveil", description: `Réveil demandé pour ${heure.trim()}${texte.trim() ? ` — ${texte.trim()}` : ""}`, priorite: "haute" };
    } else if (service === "taxi") {
      if (!heure.trim() || !destination.trim()) return setErreur(T("Heure et destination obligatoires."));
      t = { type: "Taxi", description: `Taxi pour ${destination.trim()} à ${heure.trim()} — ${passagers} passager(s)${texte.trim() ? ` — ${texte.trim()}` : ""}`, priorite: "haute" };
    } else {
      if (!note) return setErreur(T("Veuillez sélectionner une note."));
      t = { type: "Feedback", description: `Note: ${note}/5 (${NOTES[note]})${texte.trim() ? ` — ${texte.trim()}` : ""}`, priorite: "basse" };
    }
    ticket.mutate(t);
  };

  const basculer = (v: string, unique: boolean) => setChoix((c) => (unique ? [v] : c.includes(v) ? c.filter((x) => x !== v) : [...c, v]));

  return (
    <Sheet visible onClose={onClose} title={titres[service]} subtitle={p.hotel?.nom ?? undefined}>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {ticket.isSuccess ? (
          <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
            <Icon name="check-circle" size={40} color={colors.success} />
            <Text style={styles.ok}><Tr>{service === "satisfaction" ? "Merci pour votre avis !" : "Votre demande a été transmise à l'équipe de l'hôtel."}</Tr></Text>
            <Button label="Fermer" onPress={onClose} style={{ alignSelf: "stretch" }} />
          </View>
        ) : (
          <>
            {service === "spa" && p.soins.length > 0
              ? p.soins.map((s) => (
                  <Choice
                    key={s.id}
                    brut
                    label={`${tr(s.nom, s.nom_en)} · ${s.duree_min ? `${s.duree_min} min · ` : ""}${fcfa(s.prix)}`}
                    icon="spa"
                    selected={choix[0] === s.id}
                    onPress={() => basculer(s.id, true)}
                  />
                ))
              : null}
            {service === "signalement"
              ? SIGNALEMENTS.map((s) => <Choice key={s.id} label={s.label} icon={s.icon} selected={choix[0] === s.id} onPress={() => basculer(s.id, true)} />)
              : null}
            {service === "menage"
              ? MENAGE.map((m) => <Choice key={m} label={m} icon="cleaning-services" selected={choix.includes(m)} onPress={() => basculer(m, false)} />)
              : null}
            {service === "satisfaction" ? (
              <View style={styles.etoiles}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => setNote(n)} accessibilityLabel={`${n}/5`}>
                    <Icon name={n <= note ? "star" : "star-border"} size={38} color={n <= note ? "#F5B301" : colors.white50} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            {service === "satisfaction" && note ? <Text style={[styles.texte, { textAlign: "center" }]}><Tr>{NOTES[note]}</Tr></Text> : null}
            {service === "taxi" ? <Field label="Destination" value={destination} onChangeText={(v) => setDestination(v.slice(0, 200))} /> : null}
            {service === "spa" || service === "reveil" || service === "taxi" ? (
              <Field label="Heure souhaitée" value={heure} onChangeText={(v) => setHeure(v.slice(0, 40))} placeholder="ex. 07h30" />
            ) : null}
            {service === "taxi" ? <Field label="Passagers" value={passagers} onChangeText={(v) => setPassagers(v.replace(/\D/g, "").slice(0, 2) || "1")} keyboardType="number-pad" /> : null}
            <Field
              label={
                service === "signalement"
                  ? "Décrivez le problème"
                  : service === "spa" && p.soins.length === 0
                    ? "Soin souhaité"
                    : service === "satisfaction"
                      ? "Commentaire (facultatif)"
                      : "Précisions (facultatif)"
              }
              value={texte}
              onChangeText={(v) => setTexte(v.slice(0, 1000))}
              multiline
              style={{ minHeight: 70, textAlignVertical: "top" }}
            />
            {erreur || ticket.isError ? (
              <Text style={styles.erreur}>{erreur || (ticket.error instanceof ApiError ? ticket.error.message : T("Erreur, réessayez."))}</Text>
            ) : null}
            <Button label={service === "satisfaction" ? "Envoyer mon avis" : "Envoyer la demande"} icon="send" loading={ticket.isPending} onPress={envoyer} />
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

function RoomService({ p, token, restaurant, tr, onClose }: { p: Portail; token: string; restaurant: boolean; tr: (fr: string, en: string | null) => string; onClose: () => void }) {
  const { T } = useT();
  const [categorie, setCategorie] = useState("Tout");
  const [panier, setPanier] = useState<Record<string, number>>({});
  const [etape, setEtape] = useState<"menu" | "panier">("menu");
  const [notes, setNotes] = useState("");
  const [lieu, setLieu] = useState<"chambre" | "restaurant">("chambre");
  const [suivi, setSuivi] = useState<{ id: string; statut: string } | null>(null);

  const commande = useMutation({
    mutationFn: () =>
      api<{ id: string; statut: string }>("/api/room-service/commande", {
        method: "POST",
        body: {
          hotelId: p.hotelId,
          numeroChambre: p.numero,
          token,
          items: Object.entries(panier).map(([id, quantite]) => ({ id, quantite })),
          notes,
          lieu_service: restaurant ? lieu : "chambre",
        },
      }),
    onSuccess: (r) => setSuivi({ id: r.id, statut: r.statut ?? "en_attente" }),
  });

  // Suivi en temps réel, comme le portail web (UPDATE sur commandes_room_service).
  const commandeId = suivi?.id;
  useEffect(() => {
    if (!commandeId) return;
    const canal = supabase
      .channel(`order-${commandeId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "commandes_room_service", filter: `id=eq.${commandeId}` }, (e) =>
        setSuivi((s) => (s ? { ...s, statut: (e.new as { statut: string }).statut } : s)),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [commandeId]);

  const categories = ["Tout", ...Array.from(new Set(p.menu.map((m) => m.categorie)))];
  const plats = categorie === "Tout" ? p.menu : p.menu.filter((m) => m.categorie === categorie);
  const nb = Object.values(panier).reduce((s, q) => s + q, 0);
  const total = Object.entries(panier).reduce((s, [id, q]) => s + (p.menu.find((m) => m.id === id)?.prix ?? 0) * q, 0);
  const changer = (id: string, d: number) =>
    setPanier((x) => {
      const q = Math.max(0, Math.min(50, (x[id] ?? 0) + d));
      const n = { ...x };
      if (q === 0) delete n[id];
      else n[id] = q;
      return n;
    });

  return (
    <Sheet visible onClose={onClose} title="Room Service" subtitle={p.hotel?.nom ?? undefined} icon="room-service">
      {suivi ? (
        <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
          <Icon name="check-circle" size={40} color={colors.success} />
          <Text style={styles.ok}><Tr>{(lieu === "restaurant" ? STATUT_COMMANDE_RESTAURANT : STATUT_COMMANDE)[suivi.statut] ?? "Commande reçue"}</Tr></Text>
          <Text style={styles.texte}><Tr>{"Le statut se met à jour automatiquement."}</Tr></Text>
          <Button label="Fermer" onPress={onClose} style={{ alignSelf: "stretch" }} />
        </View>
      ) : etape === "menu" ? (
        <View style={{ gap: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {categories.map((c) => (
              <Pressable key={c} onPress={() => setCategorie(c)} style={[styles.filtre, categorie === c && styles.filtreActif]}>
                <Text style={[styles.filtreTexte, categorie === c && { color: colors.black }]}>{c === "Tout" ? T("Tout") : c}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView style={{ maxHeight: 400 }} contentContainerStyle={{ gap: 8 }}>
            {plats.length === 0 ? <Text style={styles.texte}><Tr>{"Le menu n'est pas encore disponible."}</Tr></Text> : null}
            {plats.map((m) => (
              <View key={m.id} style={styles.plat}>
                {photo(m.photo_url) ? <Image source={{ uri: photo(m.photo_url)! }} style={styles.platPhoto} contentFit="cover" /> : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.platNom}>{tr(m.nom, m.nom_en)}</Text>
                  {m.description ? <Text style={styles.platDesc} numberOfLines={2}>{tr(m.description, m.description_en)}</Text> : null}
                  <Text style={styles.platPrix}>{fcfa(m.prix)}</Text>
                </View>
                <View style={styles.qte}>
                  {panier[m.id] ? (
                    <>
                      <Pressable onPress={() => changer(m.id, -1)} style={styles.qteBtn} accessibilityLabel={T("Retirer")}><Icon name="remove" size={16} /></Pressable>
                      <Text style={styles.qteTexte}>{panier[m.id]}</Text>
                    </>
                  ) : null}
                  <Pressable onPress={() => changer(m.id, 1)} style={styles.qteBtn} accessibilityLabel={T("Ajouter")}><Icon name="add" size={16} /></Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
          <Button label={nb ? `${T("Voir le panier")} · ${fcfa(total)}` : T("Votre panier est vide")} disabled={!nb} onPress={() => setEtape("panier")} />
        </View>
      ) : (
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
          {Object.entries(panier).map(([id, q]) => {
            const m = p.menu.find((x) => x.id === id);
            return m ? (
              <View key={id} style={styles.ligne}>
                <Text style={[styles.platNom, { flex: 1 }]}>{q} × {tr(m.nom, m.nom_en)}</Text>
                <Text style={styles.platPrix}>{fcfa(m.prix * q)}</Text>
              </View>
            ) : null;
          })}
          <View style={styles.ligne}>
            <Text style={[styles.platNom, { flex: 1 }]}><Tr>{"Total indicatif"}</Tr></Text>
            <Text style={styles.platPrix}>{fcfa(total)}</Text>
          </View>
          {restaurant ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><Choice label="En chambre" icon="bed" selected={lieu === "chambre"} onPress={() => setLieu("chambre")} /></View>
              <View style={{ flex: 1 }}><Choice label="Au restaurant" icon="restaurant" selected={lieu === "restaurant"} onPress={() => setLieu("restaurant")} /></View>
            </View>
          ) : null}
          <Field label="Instructions (facultatif)" value={notes} onChangeText={(v) => setNotes(v.slice(0, 500))} multiline style={{ minHeight: 60, textAlignVertical: "top" }} />
          {commande.isError ? <Text style={styles.erreur}>{commande.error instanceof ApiError ? commande.error.message : T("Erreur, réessayez.")}</Text> : null}
          <Button label="Commander" icon="send" loading={commande.isPending} onPress={() => commande.mutate()} />
          <Button label="Retour au menu" variant="secondary" onPress={() => setEtape("menu")} />
        </ScrollView>
      )}
    </Sheet>
  );
}

/** Seules les coordonnées réelles de l'hôtel sont affichées (aucun horaire inventé). */
function Infos({ hotel, onClose }: { hotel: Hotel | null; onClose: () => void }) {
  const lignes: { icon: IconName; label: string; valeur: string; action?: () => void }[] = [];
  if (hotel?.telephone) lignes.push({ icon: "call", label: "Réception (tél.)", valeur: hotel.telephone, action: () => Linking.openURL(`tel:${hotel.telephone}`) });
  if (hotel?.email) lignes.push({ icon: "email", label: "Email", valeur: hotel.email, action: () => Linking.openURL(`mailto:${hotel.email}`) });
  if (hotel?.adresse) lignes.push({ icon: "location-on", label: "Adresse", valeur: `${hotel.adresse}${hotel.ville ? `, ${hotel.ville}` : ""}` });
  return (
    <Sheet visible onClose={onClose} title="Infos pratiques" subtitle={hotel?.nom ?? undefined} icon="info">
      <View style={{ gap: 8 }}>
        {lignes.length === 0 ? <Text style={styles.texte}><Tr>{"Renseignez-vous auprès de la réception."}</Tr></Text> : null}
        {lignes.map((l) => (
          <Pressable key={l.label} disabled={!l.action} onPress={l.action} style={styles.info}>
            <Icon name={l.icon} size={20} color={colors.otelixRed} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tuileSub}><Tr>{l.label}</Tr></Text>
              <Text style={styles.platNom}>{l.valeur}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

function Depart({ chambreId, token, onDone, onClose }: { chambreId: string; token: string; onDone: () => void; onClose: () => void }) {
  const { T } = useT();
  const depart = useMutation({
    mutationFn: () => api("/api/chambre/checkout", { method: "POST", body: { chambreId, token } }),
    onSuccess: () => {
      onClose();
      onDone();
    },
  });
  return (
    <Sheet visible onClose={onClose} title="Départ" subtitle="Confirmer mon départ" icon="logout">
      <View style={{ gap: 10 }}>
        <Text style={styles.texte}><Tr>{"Vous quittez la chambre ? L'équipe sera prévenue pour préparer la chambre."}</Tr></Text>
        {depart.isError ? <Text style={styles.erreur}>{depart.error instanceof ApiError ? depart.error.message : T("Erreur réseau. Réessayez.")}</Text> : null}
        <Button label="Confirmer mon départ" icon="logout" loading={depart.isPending} onPress={() => depart.mutate()} />
        <Button label="Annuler" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  centre: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  rond: { width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(229,0,10,0.15)", alignItems: "center", justifyContent: "center" },
  grandTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 24, textAlign: "center" },
  texte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 14, lineHeight: 20, textAlign: "center" },
  pastille: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 12, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tuile: { width: "48%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.white08 },
  tuileTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  tuileSub: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12 },
  ok: { color: colors.success, fontFamily: fonts.interSemiBold, fontSize: 15, textAlign: "center" },
  erreur: { color: "#FF4D55", fontFamily: fonts.interMedium, fontSize: 13 },
  etoiles: { flexDirection: "row", justifyContent: "center", gap: 6, paddingVertical: 8 },
  filtre: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: colors.white20 },
  filtreActif: { backgroundColor: colors.white, borderColor: colors.white },
  filtreTexte: { color: colors.white85, fontFamily: fonts.interMedium, fontSize: 13 },
  plat: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, padding: 10 },
  platPhoto: { width: 56, height: 56, borderRadius: 8, backgroundColor: colors.skeleton },
  platNom: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  platDesc: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  platPrix: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 14 },
  qte: { flexDirection: "row", alignItems: "center", gap: 6 },
  qteBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.white10, alignItems: "center", justifyContent: "center" },
  qteTexte: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14, minWidth: 16, textAlign: "center" },
  ligne: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.white08 },
  info: { flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: colors.surface, borderRadius: 12, padding: 12 },
});
