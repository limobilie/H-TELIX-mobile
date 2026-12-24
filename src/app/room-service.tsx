import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DemandeHotelSheet, type GenreDemande } from "@/components/sejour/DemandeHotelSheet";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Sheet } from "@/components/ui/Sheet";
import { Loading, Message } from "@/components/ui/States";
import { api, ApiError } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { fcfa, dateHeure } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";

/** Formes de web/lib/hooks/queries/useRoomService.ts. */
interface MenuItem {
  id: string;
  nom: string;
  description: string;
  prix: number;
  categorie: string;
  photo_url: string;
  temps_preparation: string;
}
interface OrderRecord {
  id: string;
  items: { id: string; nom: string; quantite: number; prix: number }[];
  montant_total: number;
  statut: "en_attente" | "en_preparation" | "en_livraison" | "livre" | "annule";
  created_at: string;
  lieu_service?: "chambre" | "restaurant";
}
interface RoomServiceData {
  stay: { reservationId: string; hotelNom: string; chambreNumero: string | null; restaurantDisponible?: boolean } | null;
  menu: MenuItem[];
  orders: OrderRecord[];
}

const CATEGORIES = [
  { id: "all", label: "Tous les Délices" },
  { id: "africain", label: "Saveurs Africaines" },
  { id: "international", label: "Plats & Grillades" },
  { id: "petit_dejeuner", label: "Petit-Déjeuner" },
  { id: "boissons", label: "Cocktails & Vins" },
  { id: "desserts", label: "Douceurs & Desserts" },
  { id: "orders", label: "Mes Commandes" },
];

const STATUTS: Record<OrderRecord["statut"], string> = {
  en_attente: "Reçue",
  en_preparation: "En cuisine",
  en_livraison: "En route",
  livre: "Livrée",
  annule: "Annulée",
};

/** Les photos par défaut du web sont des chemins relatifs au site. */
const photo = (url: string) => (url?.startsWith("/") ? `${API_URL}${url}` : url);

/**
 * Room service — port de web/app/client/room-service : menu réel de l'hôtel
 * du séjour en cours, panier, commande en chambre ou au restaurant, suivi.
 * Le serveur relit les prix dans le menu (le total affiché est indicatif).
 */
export default function RoomServiceScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [categorie, setCategorie] = useState("all");
  const [panier, setPanier] = useState<Record<string, number>>({});
  const [commande, setCommande] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [lieu, setLieu] = useState<"chambre" | "restaurant">("chambre");
  const [reglement, setReglement] = useState<"chambre" | "direct">("chambre");
  const [demande, setDemande] = useState<GenreDemande | null>(null);

  const donnees = useQuery({
    queryKey: ["room-service"],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: () => api<RoomServiceData>("/api/client/room-service"),
  });

  const envoyer = useMutation({
    mutationFn: () => {
      const d = donnees.data!;
      return api("/api/client/room-service", {
        method: "POST",
        body: {
          reservation_id: d.stay!.reservationId,
          items: Object.entries(panier).map(([id, quantite]) => ({ id, quantite })),
          instructions,
          mode_paiement: reglement,
          lieu_service: d.stay?.restaurantDisponible ? lieu : "chambre",
        },
      });
    },
    onSuccess: () => {
      setPanier({});
      setInstructions("");
      setCommande(false);
      setCategorie("orders");
      alerte("Commande transmise", lieu === "restaurant" ? "Elle vous sera servie au restaurant." : "Votre commande est transmise à la cuisine.");
      queryClient.invalidateQueries({ queryKey: ["room-service"] });
    },
    onError: (e) => alerte("Commande non envoyée", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Room service" />
        <Message icon="room-service" title="Room service" text="Connectez-vous pour commander depuis votre chambre." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }
  if (donnees.isLoading) return <Loading />;
  const d = donnees.data;
  if (!d?.stay) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Room service" />
        <Message icon="room-service" title="Aucun séjour en cours" text="Le room service est disponible pendant votre séjour dans un établissement OTELIX." />
      </View>
    );
  }

  const menu = categorie === "all" ? d.menu : d.menu.filter((m) => m.categorie === categorie);
  const nbArticles = Object.values(panier).reduce((s, q) => s + q, 0);
  const total = Object.entries(panier).reduce((s, [id, q]) => s + (d.menu.find((m) => m.id === id)?.prix ?? 0) * q, 0);
  const changer = (id: string, delta: number) =>
    setPanier((p) => {
      const q = Math.max(0, Math.min(50, (p[id] ?? 0) + delta));
      const suivant = { ...p };
      if (q === 0) delete suivant[id];
      else suivant[id] = q;
      return suivant;
    });

  return (
    <View style={styles.page}>
      <ScreenHeader title="Room service" />
      <Text style={styles.sousTitre}>
        {d.stay.hotelNom}
        {d.stay.chambreNumero ? ` · ${T("Chambre")} ${d.stay.chambreNumero}` : ""}
      </Text>
      <View style={styles.demandes}>
        <Button label="Signaler un problème" icon="build" variant="secondary" onPress={() => setDemande("probleme")} style={{ flex: 1 }} />
        <Button label="Services" icon="room-service" variant="secondary" onPress={() => setDemande("service")} style={{ flex: 1 }} />
      </View>
      <DemandeHotelSheet genre={demande} reservationId={d.stay.reservationId} onClose={() => setDemande(null)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats} style={{ flexGrow: 0 }}>
        {CATEGORIES.map((c) => (
          <Pressable key={c.id} onPress={() => setCategorie(c.id)} style={[styles.cat, categorie === c.id && styles.catActif]}>
            <Text style={[styles.catTxt, categorie === c.id && { color: colors.white }]}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {categorie === "orders" ? (
        <FlatList
          data={d.orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 100 }}
          ListEmptyComponent={<Text style={styles.vide}><Tr>{"Aucune commande pour le moment."}</Tr></Text>}
          renderItem={({ item }) => (
            <View style={styles.commande}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={styles.cmdStatut}>{STATUTS[item.statut] ?? item.statut}</Text>
                <Text style={styles.prix}>{fcfa(item.montant_total)}</Text>
              </View>
              <Text style={styles.muted}>{(item.items ?? []).map((i) => `${i.quantite}× ${i.nom}`).join(", ")}</Text>
              <Text style={styles.muted}>
                {dateHeure(item.created_at)}
                {item.lieu_service === "restaurant" ? <Tr>{" · au restaurant"}</Tr> : ""}
              </Text>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={menu}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 100 }}
          ListEmptyComponent={<Text style={styles.vide}><Tr>{"L’établissement n’a pas encore publié de menu."}</Tr></Text>}
          renderItem={({ item }) => (
            <View style={styles.plat}>
              <Image source={{ uri: photo(item.photo_url) }} style={styles.platImg} contentFit="cover" />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.platNom}>{item.nom}</Text>
                <Text numberOfLines={2} style={styles.muted}>{item.description}</Text>
                <Text style={styles.muted}>{item.temps_preparation}</Text>
                <View style={styles.platBas}>
                  <Text style={styles.prix}>{fcfa(item.prix)}</Text>
                  <View style={styles.qte}>
                    {panier[item.id] ? (
                      <>
                        <Pressable onPress={() => changer(item.id, -1)} style={styles.qteBtn} accessibilityLabel={`${T("Retirer")} ${item.nom}`}>
                          <Icon name="remove" size={18} />
                        </Pressable>
                        <Text style={styles.qteTxt}>{panier[item.id]}</Text>
                      </>
                    ) : null}
                    <Pressable onPress={() => changer(item.id, 1)} style={[styles.qteBtn, styles.qteAjout]} accessibilityLabel={`${T("Ajouter")} ${item.nom}`}>
                      <Icon name="add" size={18} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          )}
        />
      )}

      {nbArticles > 0 ? (
        <View style={[styles.barre, { paddingBottom: insets.bottom + 12 }]}>
          <Button label={`Commander · ${nbArticles} article${nbArticles > 1 ? "s" : ""} · ${fcfa(total)}`} icon="room-service" onPress={() => setCommande(true)} />
        </View>
      ) : null}

      <Sheet visible={commande} onClose={() => setCommande(false)} title="Votre commande" icon="room-service">
        {Object.entries(panier).map(([id, q]) => {
          const m = d.menu.find((x) => x.id === id);
          return m ? (
            <View key={id} style={styles.ligne}>
              <Text style={styles.ligneTxt}>{q}× {m.nom}</Text>
              <Text style={styles.ligneTxt}>{fcfa(m.prix * q)}</Text>
            </View>
          ) : null;
        })}
        {d.stay.restaurantDisponible ? (
          <>
            <Text style={styles.label}><Tr>{"OÙ SOUHAITEZ-VOUS ÊTRE SERVI ?"}</Tr></Text>
            <Choice icon="bed" label="En chambre" selected={lieu === "chambre"} onPress={() => setLieu("chambre")} />
            <Choice icon="restaurant" label="Au restaurant" selected={lieu === "restaurant"} onPress={() => setLieu("restaurant")} />
          </>
        ) : null}
        <Text style={styles.label}><Tr>{"MODE DE RÈGLEMENT"}</Tr></Text>
        <Choice label="📝 Sur la note" detail="Au check-out" selected={reglement === "chambre"} onPress={() => setReglement("chambre")} />
        <Choice
          label="💵 Wave / Espèces"
          detail={lieu === "restaurant" && d.stay.restaurantDisponible ? "À table" : "À la livraison"}
          selected={reglement === "direct"}
          onPress={() => setReglement("direct")}
        />
        <TextInput
          value={instructions}
          onChangeText={setInstructions}
          maxLength={500}
          multiline
          placeholder={T("Instructions (allergies, cuisson…)")}
          placeholderTextColor={colors.white50}
          style={styles.input}
        />
        <Button label={`Confirmer · ${fcfa(total)}`} onPress={() => envoyer.mutate()} loading={envoyer.isPending} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  demandes: { flexDirection: "row", gap: 10, paddingHorizontal: 16, marginBottom: 8 },
  page: { flex: 1, backgroundColor: colors.background },
  sousTitre: { color: colors.white60, fontFamily: fonts.inter, fontSize: 13, paddingHorizontal: 16, paddingTop: 8 },
  cats: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  cat: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.white15, justifyContent: "center" },
  catActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  catTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  vide: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 32 },
  plat: { flexDirection: "row", gap: 12, padding: 10, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  platImg: { width: 92, height: 92, borderRadius: 12, backgroundColor: colors.card },
  platNom: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  platBas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  prix: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 14 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  qte: { flexDirection: "row", alignItems: "center", gap: 8 },
  qteBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  qteAjout: { backgroundColor: colors.otelixRed },
  qteTxt: { color: colors.white, fontFamily: fonts.interBold, fontSize: 14, minWidth: 16, textAlign: "center" },
  barre: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.white10 },
  commande: { padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08, gap: 4 },
  cmdStatut: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  ligne: { flexDirection: "row", justifyContent: "space-between" },
  ligneTxt: { color: colors.white85, fontFamily: fonts.inter, fontSize: 14 },
  label: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 1, marginTop: 4 },
  input: { minHeight: 70, textAlignVertical: "top", padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.white10, backgroundColor: colors.background, color: colors.white, fontFamily: fonts.inter, fontSize: 14 },
});
