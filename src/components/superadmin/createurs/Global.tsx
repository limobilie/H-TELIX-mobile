import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Puces } from "@/components/pro/Commun";
import { Choice } from "@/components/ui/Choice";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { Tr } from "@/components/ui/Tr";
import { qs } from "@/lib/api";
import { useT } from "@/providers/LangProvider";
import { colors } from "@/theme";
import {
  appelCR,
  BoiteCR,
  BtnCR,
  dateCR,
  dateValideCR,
  fcfaCR,
  KpiCR,
  moisLongCR,
  nbCR,
  stylesCR,
  useActionsCR,
  useCR,
} from "./Kit";

type Option = { id: string; label: string };
type Stats = {
  filtres?: { du: string; au: string };
  options?: { createurs?: Option[]; hotels?: Option[] };
  alertes: { signalementsOuverts: number; vuesEnAttente: number; contestations: number; propositionsHotels: number };
  createurs: { total: number; parStatut: Record<string, number> };
  videos: number;
  vues: { totales: number; exclues: number; enAttente: number; eligibles: number };
  objectifs: { atteints: number; moisEvalues: number; nonAtteints: number; enCours: number };
  hotels: { recrutes: number; parFormule: Record<string, number>; parrainagesParStatut: Record<string, number> };
  abonnementsEncaisses: { montant: number; nb: number };
  commissions: { dues: number; aValider: number; payees: number; suspendues: number };
  remunerationsVues: { calculees: number; aValider: number; validees: number; payees: number; suspendues: number };
  paiements: { enAttente: number; effectues: number; echoues: number };
  objectifsParMois: { mois: string; atteints: number; nonAtteints: number; enCours: number }[];
};

const FORMULES = [
  { cle: "", libelle: "Toutes formules" },
  { cle: "privilege", libelle: "Privilège" },
  { cle: "prestige", libelle: "Prestige" },
  { cle: "essentiel", libelle: "Essentiel" },
];
const STATUTS_PAIEMENT = [
  { cle: "", libelle: "Tous paiements" },
  { cle: "en_attente", libelle: "Commission en attente" },
  { cle: "validee", libelle: "Commission validée" },
  { cle: "payee", libelle: "Commission payée" },
  { cle: "en_attente_validation", libelle: "Relevé à valider" },
  { cle: "valide", libelle: "Relevé validé" },
  { cle: "paye", libelle: "Relevé payé" },
  { cle: "en_attente_paiement", libelle: "En attente de paiement" },
  { cle: "suspendue", libelle: "Suspendu(e)" },
];

const detailParStatut = (o: Record<string, unknown>) =>
  Object.entries(o).map(([k, v]) => `${k.replace(/_/g, " ")} : ${v}`).join(" · ") || "—";

/** Vue globale (cahier §13) — GET /api/superadmin/createurs/stats. */
export function OngletGlobal() {
  const { T } = useT();
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [createur, setCreateur] = useState("");
  const [hotel, setHotel] = useState("");
  const [formule, setFormule] = useState("");
  const [statutPaiement, setStatutPaiement] = useState("");
  const [choix, setChoix] = useState<"createur" | "hotel" | null>(null);

  const q = useCR<Stats>(
    `/stats${qs({ du: dateValideCR(du) ? du : "", au: dateValideCR(au) ? au : "", createur, hotel, formule, statutPaiement })}`,
  );
  const s = q.data;
  const options = choix === "createur" ? s?.options?.createurs ?? [] : s?.options?.hotels ?? [];
  const libelleChoix = (liste: Option[] | undefined, id: string, defaut: string) => liste?.find((o) => o.id === id)?.label ?? defaut;

  return (
    <View style={{ gap: 16 }}>
      <BoiteCR>
        <View style={{ gap: 10 }}>
          <View style={stylesCR.rang}>
            <ChampDate libelle="Du" valeur={du} onChange={setDu} />
            <ChampDate libelle="Au" valeur={au} onChange={setAu} />
          </View>
          <View style={stylesCR.rang}>
            <Selecteur libelle={libelleChoix(s?.options?.createurs, createur, T("Tous les créateurs"))} actif={!!createur} onPress={() => setChoix("createur")} />
            <Selecteur libelle={libelleChoix(s?.options?.hotels, hotel, T("Tous les hôtels"))} actif={!!hotel} onPress={() => setChoix("hotel")} />
          </View>
          <Puces valeur={formule} onChange={setFormule} options={FORMULES} />
          <Puces valeur={statutPaiement} onChange={setStatutPaiement} options={STATUTS_PAIEMENT} />
          {s?.filtres ? (
            <Text style={stylesCR.petit}>
              {T("Période analysée")} : {T("du")} {dateCR(s.filtres.du)} {T("au")} {dateCR(s.filtres.au)} ({T("3 derniers mois par défaut")}).
            </Text>
          ) : null}
        </View>
      </BoiteCR>

      {q.error ? <Text style={stylesCR.erreur}>{q.error instanceof Error ? q.error.message : T("Erreur")}</Text> : null}
      {!s ? (
        q.isLoading ? <Text style={stylesCR.detail}><Tr>{"Chargement d'OTELIX Créateur…"}</Tr></Text> : null
      ) : (
        <>
          <Section titre="Alertes à traiter">
            <KpiCR libelle="Signalements ouverts" valeur={nbCR(s.alertes.signalementsOuverts)} ton={s.alertes.signalementsOuverts ? "alerte" : undefined} />
            <KpiCR libelle="Vues en attente de vérification" valeur={nbCR(s.alertes.vuesEnAttente)} ton={s.alertes.vuesEnAttente ? "alerte" : undefined} />
            <KpiCR libelle="Contestations en cours" valeur={nbCR(s.alertes.contestations)} ton={s.alertes.contestations ? "alerte" : undefined} />
            <KpiCR libelle="Hôtels proposés à vérifier" valeur={nbCR(s.alertes.propositionsHotels)} ton={s.alertes.propositionsHotels ? "alerte" : undefined} />
          </Section>
          <Section titre="Activité">
            <KpiCR libelle="Créateurs inscrits" valeur={nbCR(s.createurs.total)} aide={detailParStatut(s.createurs.parStatut)} />
            <KpiCR libelle="Vidéos publiées" valeur={nbCR(s.videos)} />
            <KpiCR libelle="Vues totales" valeur={nbCR(s.vues.totales)} aide={`${nbCR(s.vues.exclues)} ${T("exclues")} · ${nbCR(s.vues.enAttente)} ${T("en attente")}`} />
            <KpiCR libelle="Vues éligibles" valeur={nbCR(s.vues.eligibles)} ton="ok" />
            <KpiCR
              libelle="Mois « objectif atteint »"
              valeur={`${nbCR(s.objectifs.atteints)} / ${nbCR(s.objectifs.moisEvalues)}`}
              aide={`${nbCR(s.objectifs.nonAtteints)} ${T("non atteints")} · ${nbCR(s.objectifs.enCours)} ${T("en cours")}`}
            />
            <KpiCR libelle="Hôtels recrutés" valeur={nbCR(s.hotels.recrutes)} aide={Object.entries(s.hotels.parFormule).map(([k, v]) => `${k} : ${v}`).join(" · ") || "—"} />
            <KpiCR libelle="Abonnements encaissés (hôtels parrainés)" valeur={fcfaCR(s.abonnementsEncaisses.montant)} aide={`${nbCR(s.abonnementsEncaisses.nb)} ${T("paiement(s)")}`} />
            <KpiCR
              libelle="Parrainages"
              valeur={nbCR(Object.values(s.hotels.parrainagesParStatut).reduce((a, b) => a + Number(b), 0))}
              aide={detailParStatut(s.hotels.parrainagesParStatut)}
            />
          </Section>
          <Section titre="Finances">
            <KpiCR libelle="Commissions dues" valeur={fcfaCR(s.commissions.dues)} aide={`${T("dont")} ${fcfaCR(s.commissions.aValider)} ${T("à valider")}`} />
            <KpiCR
              libelle="Commissions payées"
              valeur={fcfaCR(s.commissions.payees)}
              ton="ok"
              aide={s.commissions.suspendues ? `${fcfaCR(s.commissions.suspendues)} ${T("suspendues")}` : undefined}
            />
            <KpiCR
              libelle="Rémunérations de vues calculées"
              valeur={fcfaCR(s.remunerationsVues.calculees)}
              aide={`${fcfaCR(s.remunerationsVues.aValider)} ${T("à valider")} · ${fcfaCR(s.remunerationsVues.validees)} ${T("validées")}`}
            />
            <KpiCR
              libelle="Rémunérations de vues payées"
              valeur={fcfaCR(s.remunerationsVues.payees)}
              ton="ok"
              aide={s.remunerationsVues.suspendues ? `${fcfaCR(s.remunerationsVues.suspendues)} ${T("suspendues")}` : undefined}
            />
            <KpiCR libelle="Paiements en attente" valeur={fcfaCR(s.paiements.enAttente)} ton={s.paiements.enAttente ? "alerte" : undefined} />
            <KpiCR libelle="Paiements effectués" valeur={fcfaCR(s.paiements.effectues)} ton="ok" />
            <KpiCR libelle="Paiements échoués" valeur={nbCR(s.paiements.echoues)} ton={s.paiements.echoues ? "alerte" : undefined} />
          </Section>
          {s.objectifsParMois.length > 0 ? (
            <BoiteCR titre="Objectifs par mois">
              {s.objectifsParMois.map((m) => (
                <View key={m.mois} style={[stylesCR.ligne, stylesCR.entre]}>
                  <Text style={[stylesCR.nom, { textTransform: "capitalize" }]}>{moisLongCR(m.mois)}</Text>
                  <Text style={stylesCR.detail}>
                    ✓ {m.atteints} · ✗ {m.nonAtteints} · {T("en cours")} {m.enCours}
                  </Text>
                </View>
              ))}
            </BoiteCR>
          ) : null}
        </>
      )}

      <Sheet visible={choix !== null} onClose={() => setChoix(null)} title={choix === "createur" ? "Créateur" : "Hôtel"}>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8 }}>
          <Choice
            label={T("Tous")}
            selected={choix === "createur" ? !createur : !hotel}
            onPress={() => {
              if (choix === "createur") setCreateur("");
              else setHotel("");
              setChoix(null);
            }}
          />
          {options.map((o) => (
            <Choice
              key={o.id}
              label={o.label}
              selected={(choix === "createur" ? createur : hotel) === o.id}
              onPress={() => {
                if (choix === "createur") setCreateur(o.id);
                else setHotel(o.id);
                setChoix(null);
              }}
            />
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={stylesCR.nom}><Tr>{titre}</Tr></Text>
      <View style={stylesCR.grille}>{children}</View>
    </View>
  );
}

function Selecteur({ libelle, actif, onPress }: { libelle: string; actif: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[stylesCR.champ, { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }, actif && { borderColor: colors.otelixRed }]}>
      <Text style={[stylesCR.detail, { flex: 1, color: colors.white }]} numberOfLines={1}>{libelle}</Text>
      <Icon name="expand-more" size={18} color={colors.white60} />
    </Pressable>
  );
}

/** Saisie de date « AAAA-MM-JJ » (filtres du web en <input type="date">). */
export function ChampDate({ libelle, valeur, onChange }: { libelle: string; valeur: string; onChange: (v: string) => void }) {
  const { T } = useT();
  const invalide = valeur.length > 0 && !dateValideCR(valeur);
  return (
    <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
      <Text style={stylesCR.petit}><Tr>{libelle}</Tr></Text>
      <TextInput
        value={valeur}
        onChangeText={(v) => onChange(v.replace(/[^\d-]/g, "").slice(0, 10))}
        placeholder={T("AAAA-MM-JJ")}
        placeholderTextColor={colors.white50}
        keyboardType="numbers-and-punctuation"
        style={[stylesCR.champ, invalide && { borderColor: colors.error }]}
      />
    </View>
  );
}

/**
 * Paiements Jèko restés « en vérification » après une réponse incertaine.
 * « Relancer » renvoie le même paiement (même clé d'idempotence) : pas de double versement (§17.4).
 */
export function PaiementsAVerifier() {
  const { T } = useT();
  const { occupe, executer, confirmer } = useActionsCR();
  const q = useCR<{
    aVerifier?: { id: string; destinataire_nom: string; montant: number; type: string; created_at: string; erreur: string | null }[];
  }>("/paiements");
  const lignes = q.data?.aVerifier ?? [];
  if (!lignes.length) return null;
  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: "rgba(245,158,11,0.6)", backgroundColor: "rgba(245,158,11,0.12)" }}>
      <Text style={stylesCR.nom}>⚠ {lignes.length} {T("paiement(s) Jèko à vérifier")}</Text>
      <Text style={stylesCR.detail}>
        <Tr>
          {"Jèko n'a pas répondu clairement : ces paiements ont peut-être été versés. Ils restent bloqués (aucun nouvel envoi possible). « Relancer » renvoie le même paiement, sans risque de double versement."}
        </Tr>
      </Text>
      {lignes.map((p) => (
        <View key={p.id} style={[stylesCR.ligne, stylesCR.entre]}>
          <View style={{ flex: 1 }}>
            <Text style={stylesCR.nom}>{p.destinataire_nom}</Text>
            <Text style={stylesCR.detail}>
              {fcfaCR(p.montant)} · {p.type === "remuneration_createur" ? T("rémunération des vues") : T("commissions")} · {dateCR(p.created_at)}
            </Text>
            {p.erreur ? <Text style={stylesCR.petit}>{p.erreur}</Text> : null}
          </View>
          <BtnCR
            libelle="Relancer"
            ton="principal"
            desactive={occupe}
            onPress={async () => {
              if (!(await confirmer("Relancer le paiement", `Renvoyer à Jèko le paiement de ${fcfaCR(p.montant)} à ${p.destinataire_nom} (même référence) ?`))) return;
              await executer(() => appelCR("/paiements", "POST", { kind: "relance", payoutId: p.id }), "Paiement renvoyé à Jèko.");
            }}
          />
        </View>
      ))}
    </View>
  );
}
