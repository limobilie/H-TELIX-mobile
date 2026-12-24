import { useT } from "@/providers/LangProvider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/Button";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { useClientProfile } from "@/hooks/queries";
import { api, ApiError } from "@/lib/api";
import { ajouterJours, dateCourte, fcfa, isoJour, dateHeure } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts } from "@/theme";
import { Tr } from "@/components/ui/Tr";
import { alerte } from "@/lib/alerte";
import { TAXI_ACTIF } from "@/lib/fonctionnalites";

type Vehicule = "berline" | "suv" | "van";

/** Véhicules et tarifs de web/app/client/taxi (le serveur fixe le prix selon le type). */
const VEHICULES: { type: Vehicule; titre: string; detail: string; prix: number; pax: number; bagages: number }[] = [
  { type: "berline", titre: "Berline Prestige", detail: "Mercedes C, BMW 3 ou équiv. · 3 pers. · 2 bagages", prix: 15000, pax: 3, bagages: 2 },
  { type: "suv", titre: "SUV Confort VIP", detail: "Range Rover, Prado ou Lexus RX · 4 pers. · 4 bagages", prix: 25000, pax: 4, bagages: 4 },
  { type: "van", titre: "Van Exécutif", detail: "Mercedes Classe V, HiAce VIP · 7 pers. · 7 bagages", prix: 40000, pax: 7, bagages: 7 },
];
const HEURES = ["06:00", "08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00"];

interface Course {
  id: string;
  lieu_depart: string;
  lieu_destination: string;
  date_heure_prise_en_charge: string;
  type_vehicule: Vehicule;
  montant_total: number;
  statut: string;
  code_validation_qr?: string | null;
}

const STATUTS: Record<string, string> = {
  en_attente: "Assignation…",
  confirme: "Confirmé",
  en_route: "En route",
  a_bord: "À bord",
  termine: "Terminé",
  annule: "Annulé",
};

/** Prix affiché = tarif du véhicule + 5 % OTELIX (même calcul que /api/client/taxi). */
const prixClient = (base: number) => base + Math.round(base * 0.05);

/** Taxi / chauffeur privé — port de web/app/client/taxi (POST /api/client/taxi). */
/** Taxi masqué pour le moment (TAXI_ACTIF) : un lien direct renvoie au compte. */
export default function TaxiRoute() {
  return TAXI_ACTIF ? <TaxiScreen /> : <Redirect href="/compte" />;
}

function TaxiScreen() {
  const { T } = useT();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { data: profil } = useClientProfile();
  const queryClient = useQueryClient();
  const [onglet, setOnglet] = useState<"reserver" | "courses">("reserver");
  const [depart, setDepart] = useState("");
  const [destination, setDestination] = useState("");
  const [vehicule, setVehicule] = useState<Vehicule>("berline");
  const [immediat, setImmediat] = useState(true);
  const [jour, setJour] = useState(isoJour(0));
  const [heure, setHeure] = useState("10:00");
  const [passagers, setPassagers] = useState(1);
  const [bagages, setBagages] = useState(1);
  const [nomSaisi, setNom] = useState<string | null>(null);
  const [telSaisi, setTel] = useState<string | null>(null);
  const nom = nomSaisi ?? (profil ? `${profil.prenom} ${profil.nom}`.trim() : "");
  const tel = telSaisi ?? profil?.telephone ?? "";

  const courses = useQuery({
    queryKey: ["taxi"],
    enabled: Boolean(session),
    queryFn: async () => (await api<{ trips: Course[] }>("/api/client/taxi")).trips ?? [],
  });

  const reserver = useMutation({
    mutationFn: () =>
      api<{ message?: string }>("/api/client/taxi", {
        method: "POST",
        body: {
          passagerNom: nom.trim(),
          passagerTelephone: tel.trim(),
          lieuDepart: depart.trim(),
          lieuDestination: destination.trim(),
          dateHeurePriseEnCharge: immediat
            ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
            : new Date(`${jour}T${heure}:00`).toISOString(),
          passagers,
          bagages,
          typeVehicule: vehicule,
        },
      }),
    onSuccess: (r) => {
      alerte("Course réservée", r.message ?? "Votre course est enregistrée.");
      setOnglet("courses");
      setDepart("");
      setDestination("");
      queryClient.invalidateQueries({ queryKey: ["taxi"] });
    },
    onError: (e) => alerte("Réservation impossible", e instanceof ApiError ? e.message : "Réessayez dans un instant."),
  });

  if (!session) {
    return (
      <View style={styles.page}>
        <ScreenHeader title="Taxi" />
        <Message icon="local-taxi" title="Chauffeur privé" text="Connectez-vous pour réserver une course." actionLabel="Se connecter" onAction={() => router.push("/connexion")} />
      </View>
    );
  }

  const v = VEHICULES.find((x) => x.type === vehicule)!;
  const valider = () => {
    if (!depart.trim() || !destination.trim() || !nom.trim() || !tel.trim()) {
      alerte("Champs manquants", "Veuillez renseigner le départ, la destination ainsi que vos coordonnées.");
      return;
    }
    if (!immediat && new Date(`${jour}T${heure}:00`).getTime() < Date.now()) {
      alerte("Horaire passé", "Choisissez une heure de prise en charge à venir.");
      return;
    }
    reserver.mutate();
  };

  return (
    <View style={styles.page}>
      <ScreenHeader title="Taxi" />
      <View style={styles.onglets}>
        {(["reserver", "courses"] as const).map((o) => (
          <Pressable key={o} onPress={() => setOnglet(o)} style={[styles.onglet, onglet === o && styles.ongletActif]}>
            <Text style={[styles.ongletTxt, onglet === o && { color: colors.white }]}>{o === "reserver" ? T("Réserver") : T("Mes courses")}</Text>
          </Pressable>
        ))}
      </View>

      {onglet === "courses" ? (
        courses.isLoading ? (
          <Loading />
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}>
            {(courses.data ?? []).length === 0 ? <Text style={styles.vide}><Tr>{"Aucune course pour le moment."}</Tr></Text> : null}
            {(courses.data ?? []).map((c) => (
              <View key={c.id} style={styles.course}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={styles.courseStatut}>{STATUTS[c.statut] ?? c.statut}</Text>
                  <Text style={styles.prix}>{fcfa(c.montant_total)}</Text>
                </View>
                <Text style={styles.trajet}>{c.lieu_depart} → {c.lieu_destination}</Text>
                <Text style={styles.muted}>
                  {dateHeure(c.date_heure_prise_en_charge)}
                  {" · "}
                  {VEHICULES.find((x) => x.type === c.type_vehicule)?.titre ?? c.type_vehicule}
                </Text>
                {c.code_validation_qr ? <Text style={styles.code}><Tr>Code :</Tr> {c.code_validation_qr}</Text> : null}
              </View>
            ))}
          </ScrollView>
        )
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }} keyboardShouldPersistTaps="handled">
            <Champ icon="trip-origin" placeholder="Lieu de départ" value={depart} onChange={setDepart} />
            <Pressable onPress={() => { setDepart(destination); setDestination(depart); }} style={styles.swap} accessibilityLabel={T("Inverser départ et destination")}>
              <Icon name="swap-vert" size={20} color={colors.white70} />
            </Pressable>
            <Champ icon="place" placeholder="Destination" value={destination} onChange={setDestination} />

            <Text style={styles.label}><Tr>{"VÉHICULE"}</Tr></Text>
            {VEHICULES.map((x) => (
              <Choice key={x.type} icon={x.type === "van" ? "airport-shuttle" : "directions-car"} label={x.titre} detail={x.detail} right={fcfa(prixClient(x.prix))} selected={vehicule === x.type} onPress={() => setVehicule(x.type)} />
            ))}

            <Text style={styles.label}><Tr>{"PRISE EN CHARGE"}</Tr></Text>
            <View style={styles.wrap}>
              <Puce label="Maintenant (≈ 15 min)" actif={immediat} onPress={() => setImmediat(true)} />
              <Puce label="Planifier" actif={!immediat} onPress={() => setImmediat(false)} />
            </View>
            {!immediat ? (
              <>
                <View style={styles.stepper}>
                  <Text style={styles.stepperLabel}><Tr>{"Date"}</Tr></Text>
                  <Pressable onPress={() => jour > isoJour(0) && setJour(ajouterJours(jour, -1))} style={styles.stepBtn}><Text style={styles.stepTxt}>−</Text></Pressable>
                  <Text style={styles.stepVal}>{dateCourte(jour)}</Text>
                  <Pressable onPress={() => setJour(ajouterJours(jour, 1))} style={styles.stepBtn}><Text style={styles.stepTxt}>+</Text></Pressable>
                </View>
                <View style={styles.wrap}>
                  {HEURES.map((h) => <Puce key={h} label={h} actif={heure === h} onPress={() => setHeure(h)} />)}
                </View>
              </>
            ) : null}

            <View style={styles.stepper}>
              <Text style={styles.stepperLabel}><Tr>{"Passagers"}</Tr></Text>
              <Pressable onPress={() => setPassagers((p) => Math.max(1, p - 1))} style={styles.stepBtn}><Text style={styles.stepTxt}>−</Text></Pressable>
              <Text style={styles.stepVal}>{passagers}</Text>
              <Pressable onPress={() => setPassagers((p) => Math.min(v.pax, p + 1))} style={styles.stepBtn}><Text style={styles.stepTxt}>+</Text></Pressable>
            </View>
            <View style={styles.stepper}>
              <Text style={styles.stepperLabel}><Tr>{"Bagages"}</Tr></Text>
              <Pressable onPress={() => setBagages((b) => Math.max(0, b - 1))} style={styles.stepBtn}><Text style={styles.stepTxt}>−</Text></Pressable>
              <Text style={styles.stepVal}>{bagages}</Text>
              <Pressable onPress={() => setBagages((b) => Math.min(v.bagages, b + 1))} style={styles.stepBtn}><Text style={styles.stepTxt}>+</Text></Pressable>
            </View>

            <Text style={styles.label}><Tr>{"PASSAGER"}</Tr></Text>
            <Champ icon="person" placeholder="Nom complet" value={nom} onChange={setNom} />
            <Champ icon="call" placeholder="Téléphone" value={tel} onChange={setTel} clavier="phone-pad" />

            <Button label={`Réserver · ${fcfa(prixClient(v.prix))}`} icon="local-taxi" onPress={valider} loading={reserver.isPending} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

function Champ({ icon, placeholder, value, onChange, clavier }: { icon: "trip-origin" | "place" | "person" | "call"; placeholder: string; value: string; onChange: (v: string) => void; clavier?: "phone-pad" }) {
  return (
    <View style={styles.champ}>
      <Icon name={icon} size={18} color={colors.white50} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.white50} keyboardType={clavier} style={styles.input} />
    </View>
  );
}

function Puce({ label, actif, onPress }: { label: string; actif: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, actif && styles.chipActif]}>
      <Text style={[styles.chipTxt, actif && { color: colors.white }]}><Tr>{label}</Tr></Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  onglets: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.white08 },
  onglet: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent" },
  ongletActif: { borderBottomColor: colors.otelixRed },
  ongletTxt: { color: colors.white50, fontFamily: fonts.syneBold, fontSize: 14 },
  vide: { color: colors.white50, fontFamily: fonts.inter, textAlign: "center", marginTop: 32 },
  course: { padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08, gap: 4 },
  courseStatut: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 15 },
  trajet: { color: colors.white85, fontFamily: fonts.interSemiBold, fontSize: 14 },
  prix: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 14 },
  muted: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  code: { color: colors.hospitalityGold, fontFamily: fonts.interBold, fontSize: 13, marginTop: 4 },
  label: { color: colors.white70, fontFamily: fonts.interSemiBold, fontSize: 11, letterSpacing: 1, marginTop: 6 },
  champ: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white10 },
  input: { flex: 1, minHeight: 48, color: colors.white, fontFamily: fonts.inter, fontSize: 15 },
  swap: { alignSelf: "flex-end", marginVertical: -8, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.white15, justifyContent: "center" },
  chipActif: { backgroundColor: colors.otelixRed, borderColor: colors.otelixRed },
  chipTxt: { color: colors.white70, fontFamily: fonts.interMedium, fontSize: 13 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.white08 },
  stepperLabel: { flex: 1, color: colors.white70, fontFamily: fonts.interMedium, fontSize: 14 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  stepTxt: { color: colors.white, fontSize: 20, lineHeight: 22 },
  stepVal: { minWidth: 90, textAlign: "center", color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
});
