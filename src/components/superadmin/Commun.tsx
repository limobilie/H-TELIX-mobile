import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { Loading, Message } from "@/components/ui/States";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Tr } from "@/components/ui/Tr";
import { ApiError } from "@/lib/api";
import { mfaRequis } from "@/hooks/superadmin";
import { colors, fonts } from "@/theme";
import { DoubleAuthentification } from "./DoubleAuthentification";
import { BoutonMenuSuperadmin } from "./MenuSuperadmin";

/** Couleurs des données du superadmin web (palette validée : rouge, bleu, émeraude, violet). */
export const COULEURS_SA = {
  rouge: "#E5000A",
  bleu: "#3B6FD9",
  violet: "#8B5CF6",
  emeraude: "#10B981",
  ambre: "#F59E0B",
};

/** Pastilles de statut (StatusBadge de web/app/superadmin/hotels). */
export const STATUTS_HOTEL: Record<string, { libelle: string; couleur: string }> = {
  actif: { libelle: "Actif", couleur: COULEURS_SA.emeraude },
  suspendu: { libelle: "Suspendu", couleur: "#f87171" },
  essai: { libelle: "Essai", couleur: COULEURS_SA.bleu },
  en_attente_validation: { libelle: "En attente de validation", couleur: "#C2650F" },
  rejete: { libelle: "Rejeté", couleur: colors.white50 },
};

/** Rôles (ROLE_META de web/app/superadmin/utilisateurs). */
export const ROLES_SA: Record<string, { libelle: string; couleur: string; icone: IconName }> = {
  superadmin: { libelle: "Super Admin", couleur: "#3B6FD9", icone: "shield" },
  hotel_admin: { libelle: "Propriétaire", couleur: "#d4d8e3", icone: "domain" },
  hotel_staff: { libelle: "Staff hôtel", couleur: "#10B981", icone: "person" },
  client: { libelle: "Client", couleur: "#9aa4b5", icone: "person" },
  commercial: { libelle: "Commercial", couleur: "#E5000A", icone: "campaign" },
  comptable: { libelle: "Comptable", couleur: "#0EA5A4", icone: "receipt" },
  responsable_commercial: { libelle: "Responsable commercial", couleur: "#8B5CF6", icone: "person" },
  partenaire: { libelle: "Partenaire", couleur: "#14b8a6", icone: "domain" },
  createur: { libelle: "Créateur", couleur: "#C9943A", icone: "person" },
  miss_we: { libelle: "Miss Wê", couleur: "#db2777", icone: "person" },
};
export const ROLE_INCONNU_SA = { libelle: "Inconnu", couleur: "#9aa4b5", icone: "person" as IconName };

export function initiales(nom: string): string {
  return nom.split(" ").map((p) => p[0]).filter(Boolean).join("").toUpperCase().slice(0, 2);
}

export function dateCourte(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

/** Indicatifs proposés à la création d'un commercial (web/lib/commercial-auth.ts). */
export const PAYS_INDICATIFS: { pays: string; indicatif: string }[] = [
  { pays: "Côte d'Ivoire", indicatif: "+225" },
  { pays: "Sénégal", indicatif: "+221" },
  { pays: "Mali", indicatif: "+223" },
  { pays: "Burkina Faso", indicatif: "+226" },
  { pays: "Togo", indicatif: "+228" },
  { pays: "Bénin", indicatif: "+229" },
  { pays: "Ghana", indicatif: "+233" },
  { pays: "Cameroun", indicatif: "+237" },
  { pays: "Nigeria", indicatif: "+234" },
  { pays: "Guinée", indicatif: "+224" },
  { pays: "Niger", indicatif: "+227" },
  { pays: "Gabon", indicatif: "+241" },
  { pays: "Afrique du Sud", indicatif: "+27" },
  { pays: "Algérie", indicatif: "+213" },
  { pays: "Angola", indicatif: "+244" },
  { pays: "Botswana", indicatif: "+267" },
  { pays: "Burundi", indicatif: "+257" },
  { pays: "Cabo Verde", indicatif: "+238" },
  { pays: "Comores", indicatif: "+269" },
  { pays: "Congo", indicatif: "+242" },
  { pays: "Djibouti", indicatif: "+253" },
  { pays: "Égypte", indicatif: "+20" },
  { pays: "Érythrée", indicatif: "+291" },
  { pays: "Eswatini", indicatif: "+268" },
  { pays: "Éthiopie", indicatif: "+251" },
  { pays: "Gambie", indicatif: "+220" },
  { pays: "Guinée équatoriale", indicatif: "+240" },
  { pays: "Guinée-Bissau", indicatif: "+245" },
  { pays: "Kenya", indicatif: "+254" },
  { pays: "Lesotho", indicatif: "+266" },
  { pays: "Liberia", indicatif: "+231" },
  { pays: "Libye", indicatif: "+218" },
  { pays: "Madagascar", indicatif: "+261" },
  { pays: "Malawi", indicatif: "+265" },
  { pays: "Maroc", indicatif: "+212" },
  { pays: "Maurice", indicatif: "+230" },
  { pays: "Mauritanie", indicatif: "+222" },
  { pays: "Mozambique", indicatif: "+258" },
  { pays: "Namibie", indicatif: "+264" },
  { pays: "Ouganda", indicatif: "+256" },
  { pays: "République centrafricaine", indicatif: "+236" },
  { pays: "République démocratique du Congo", indicatif: "+243" },
  { pays: "Rwanda", indicatif: "+250" },
  { pays: "Sao Tomé-et-Principe", indicatif: "+239" },
  { pays: "Seychelles", indicatif: "+248" },
  { pays: "Sierra Leone", indicatif: "+232" },
  { pays: "Somalie", indicatif: "+252" },
  { pays: "Soudan", indicatif: "+249" },
  { pays: "Soudan du Sud", indicatif: "+211" },
  { pays: "Tanzanie", indicatif: "+255" },
  { pays: "Tchad", indicatif: "+235" },
  { pays: "Tunisie", indicatif: "+216" },
  { pays: "Zambie", indicatif: "+260" },
  { pays: "Zimbabwe", indicatif: "+263" },
  { pays: "Afghanistan", indicatif: "+93" },
  { pays: "Albanie", indicatif: "+355" },
  { pays: "Allemagne", indicatif: "+49" },
  { pays: "Andorre", indicatif: "+376" },
  { pays: "Antigua-et-Barbuda", indicatif: "+1268" },
  { pays: "Arabie saoudite", indicatif: "+966" },
  { pays: "Argentine", indicatif: "+54" },
  { pays: "Arménie", indicatif: "+374" },
  { pays: "Australie", indicatif: "+61" },
  { pays: "Autriche", indicatif: "+43" },
  { pays: "Azerbaïdjan", indicatif: "+994" },
  { pays: "Bahamas", indicatif: "+1242" },
  { pays: "Bahreïn", indicatif: "+973" },
  { pays: "Bangladesh", indicatif: "+880" },
  { pays: "Barbade", indicatif: "+1246" },
  { pays: "Belgique", indicatif: "+32" },
  { pays: "Bélarus", indicatif: "+375" },
  { pays: "Belize", indicatif: "+501" },
  { pays: "Bhoutan", indicatif: "+975" },
  { pays: "Bolivie", indicatif: "+591" },
  { pays: "Bosnie-Herzégovine", indicatif: "+387" },
  { pays: "Brésil", indicatif: "+55" },
  { pays: "Brunei", indicatif: "+673" },
  { pays: "Bulgarie", indicatif: "+359" },
  { pays: "Cambodge", indicatif: "+855" },
  { pays: "Canada", indicatif: "+1" },
  { pays: "Chili", indicatif: "+56" },
  { pays: "Chine", indicatif: "+86" },
  { pays: "Chypre", indicatif: "+357" },
  { pays: "Colombie", indicatif: "+57" },
  { pays: "Corée du Nord", indicatif: "+850" },
  { pays: "Corée du Sud", indicatif: "+82" },
  { pays: "Costa Rica", indicatif: "+506" },
  { pays: "Croatie", indicatif: "+385" },
  { pays: "Cuba", indicatif: "+53" },
  { pays: "Danemark", indicatif: "+45" },
  { pays: "Dominique", indicatif: "+1767" },
  { pays: "Émirats arabes unis", indicatif: "+971" },
  { pays: "El Salvador", indicatif: "+503" },
  { pays: "Équateur", indicatif: "+593" },
  { pays: "Espagne", indicatif: "+34" },
  { pays: "Estonie", indicatif: "+372" },
  { pays: "États-Unis", indicatif: "+1" },
  { pays: "Fidji", indicatif: "+679" },
  { pays: "Finlande", indicatif: "+358" },
  { pays: "France", indicatif: "+33" },
  { pays: "Géorgie", indicatif: "+995" },
  { pays: "Grèce", indicatif: "+30" },
  { pays: "Grenade", indicatif: "+1473" },
  { pays: "Guatemala", indicatif: "+502" },
  { pays: "Guyana", indicatif: "+592" },
  { pays: "Haïti", indicatif: "+509" },
  { pays: "Honduras", indicatif: "+504" },
  { pays: "Hongrie", indicatif: "+36" },
  { pays: "Îles Marshall", indicatif: "+692" },
  { pays: "Îles Salomon", indicatif: "+677" },
  { pays: "Inde", indicatif: "+91" },
  { pays: "Indonésie", indicatif: "+62" },
  { pays: "Irak", indicatif: "+964" },
  { pays: "Iran", indicatif: "+98" },
  { pays: "Irlande", indicatif: "+353" },
  { pays: "Islande", indicatif: "+354" },
  { pays: "Israël", indicatif: "+972" },
  { pays: "Italie", indicatif: "+39" },
  { pays: "Jamaïque", indicatif: "+1876" },
  { pays: "Japon", indicatif: "+81" },
  { pays: "Jordanie", indicatif: "+962" },
  { pays: "Kazakhstan", indicatif: "+7" },
  { pays: "Kirghizistan", indicatif: "+996" },
  { pays: "Kiribati", indicatif: "+686" },
  { pays: "Kosovo", indicatif: "+383" },
  { pays: "Koweït", indicatif: "+965" },
  { pays: "Laos", indicatif: "+856" },
  { pays: "Lettonie", indicatif: "+371" },
  { pays: "Liban", indicatif: "+961" },
  { pays: "Liechtenstein", indicatif: "+423" },
  { pays: "Lituanie", indicatif: "+370" },
  { pays: "Luxembourg", indicatif: "+352" },
  { pays: "Macédoine du Nord", indicatif: "+389" },
  { pays: "Malaisie", indicatif: "+60" },
  { pays: "Maldives", indicatif: "+960" },
  { pays: "Malte", indicatif: "+356" },
  { pays: "Mexique", indicatif: "+52" },
  { pays: "Micronésie", indicatif: "+691" },
  { pays: "Moldavie", indicatif: "+373" },
  { pays: "Monaco", indicatif: "+377" },
  { pays: "Mongolie", indicatif: "+976" },
  { pays: "Monténégro", indicatif: "+382" },
  { pays: "Myanmar", indicatif: "+95" },
  { pays: "Nauru", indicatif: "+674" },
  { pays: "Népal", indicatif: "+977" },
  { pays: "Nicaragua", indicatif: "+505" },
  { pays: "Norvège", indicatif: "+47" },
  { pays: "Nouvelle-Zélande", indicatif: "+64" },
  { pays: "Oman", indicatif: "+968" },
  { pays: "Ouzbékistan", indicatif: "+998" },
  { pays: "Pakistan", indicatif: "+92" },
  { pays: "Palaos", indicatif: "+680" },
  { pays: "Palestine", indicatif: "+970" },
  { pays: "Panama", indicatif: "+507" },
  { pays: "Papouasie-Nouvelle-Guinée", indicatif: "+675" },
  { pays: "Paraguay", indicatif: "+595" },
  { pays: "Pays-Bas", indicatif: "+31" },
  { pays: "Pérou", indicatif: "+51" },
  { pays: "Philippines", indicatif: "+63" },
  { pays: "Pologne", indicatif: "+48" },
  { pays: "Portugal", indicatif: "+351" },
  { pays: "Qatar", indicatif: "+974" },
  { pays: "République dominicaine", indicatif: "+1809" },
  { pays: "République tchèque", indicatif: "+420" },
  { pays: "Roumanie", indicatif: "+40" },
  { pays: "Royaume-Uni", indicatif: "+44" },
  { pays: "Russie", indicatif: "+7" },
  { pays: "Saint-Christophe-et-Niévès", indicatif: "+1869" },
  { pays: "Saint-Marin", indicatif: "+378" },
  { pays: "Saint-Vincent-et-les-Grenadines", indicatif: "+1784" },
  { pays: "Sainte-Lucie", indicatif: "+1758" },
  { pays: "Samoa", indicatif: "+685" },
  { pays: "Serbie", indicatif: "+381" },
  { pays: "Singapour", indicatif: "+65" },
  { pays: "Slovaquie", indicatif: "+421" },
  { pays: "Slovénie", indicatif: "+386" },
  { pays: "Sri Lanka", indicatif: "+94" },
  { pays: "Suède", indicatif: "+46" },
  { pays: "Suisse", indicatif: "+41" },
  { pays: "Suriname", indicatif: "+597" },
  { pays: "Syrie", indicatif: "+963" },
  { pays: "Tadjikistan", indicatif: "+992" },
  { pays: "Taïwan", indicatif: "+886" },
  { pays: "Thaïlande", indicatif: "+66" },
  { pays: "Timor oriental", indicatif: "+670" },
  { pays: "Tonga", indicatif: "+676" },
  { pays: "Trinité-et-Tobago", indicatif: "+1868" },
  { pays: "Turkménistan", indicatif: "+993" },
  { pays: "Turquie", indicatif: "+90" },
  { pays: "Tuvalu", indicatif: "+688" },
  { pays: "Ukraine", indicatif: "+380" },
  { pays: "Uruguay", indicatif: "+598" },
  { pays: "Vanuatu", indicatif: "+678" },
  { pays: "Vatican", indicatif: "+379" },
  { pays: "Venezuela", indicatif: "+58" },
  { pays: "Vietnam", indicatif: "+84" },
  { pays: "Yémen", indicatif: "+967" },
];

/** Dégradé des cartes « héros » (web/lib/ui/heroCard.ts). */
export const DEGRADE_HEROS = ["#6e0005", "#E5000A"] as const;

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(0) + "K";
  return String(n);
}

export function fcfa(n: number): string {
  return `${Math.round(n).toLocaleString("fr-FR")} FCFA`;
}

/**
 * Écran d'un module superadmin : en-tête + états communs (chargement, double
 * authentification exigée par le serveur, accès refusé, erreur) avant le contenu.
 */
export function EcranSuperadmin({
  titre,
  droite,
  chargement,
  erreur,
  onReessayer,
  children,
}: {
  titre: string;
  droite?: ReactNode;
  chargement: boolean;
  erreur: unknown;
  onReessayer: () => void;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const mfa = mfaRequis(erreur);
  // Code validé : la session passe en aal2, on recharge tout le superadmin.
  const apresMfa = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["superadmin"] });
    qc.invalidateQueries({ queryKey: ["gestion"] });
    qc.invalidateQueries({ queryKey: ["partenaire"] });
  }, [qc]);

  return (
    <View style={styles.root}>
      {/* Menu ☰ de tous les éléments du superadmin, sur chaque écran. */}
      <ScreenHeader title={titre} right={<View style={styles.droite}>{droite}<BoutonMenuSuperadmin /></View>} />
      {chargement ? (
        <Loading />
      ) : mfa ? (
        <DoubleAuthentification onValide={apresMfa} />
      ) : erreur ? (
        erreur instanceof ApiError && (erreur.status === 401 || erreur.status === 403) ? (
          <Message icon="lock" title="Accès refusé" text={erreur.message} actionLabel="Retour" onAction={() => router.back()} />
        ) : (
          <Message
            icon="cloud-off"
            title="Chargement impossible"
            text={erreur instanceof Error ? erreur.message : "Vérifiez votre connexion."}
            actionLabel="Réessayer"
            onAction={onReessayer}
          />
        )
      ) : (
        children
      )}
    </View>
  );
}

/** Carte titrée (ChartCard du web). */
export function CarteSA({ titre, action, compact = false, children }: { titre: string; action?: ReactNode; compact?: boolean; children: ReactNode }) {
  return (
    <View style={[styles.carte, compact && styles.carteCompacte]}>
      <View style={styles.carteEntete}>
        <Text style={[styles.carteTitre, compact && { fontSize: 14 }]}><Tr>{titre}</Tr></Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Lien de la liste « Accès rapides ». */
export function AccesRapide({ icone, libelle, desc, couleur, onPress }: { icone: IconName; libelle: string; desc: string; couleur: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.acces, pressed && { opacity: 0.7 }]}>
      <View style={[styles.accesRond, { backgroundColor: couleur }]}>
        <Icon name={icone} size={18} color={colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.accesTitre} numberOfLines={1}><Tr>{libelle}</Tr></Text>
        <Text style={styles.accesDesc} numberOfLines={1}><Tr>{desc}</Tr></Text>
      </View>
    </Pressable>
  );
}

/**
 * Barres verticales (BarChart du web) : une ou plusieurs séries par catégorie.
 * Hauteurs proportionnelles à la plus grande valeur ; valeurs réelles affichées.
 */
export function Barres({
  categories,
  series,
  hauteur = 140,
  formatValeur,
  afficherValeurs = false,
}: {
  categories: string[];
  series: { cle: string; libelle: string; couleur: string; valeurs: number[] }[];
  hauteur?: number;
  formatValeur?: (v: number) => string;
  afficherValeurs?: boolean;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.valeurs));
  const vide = series.every((s) => s.valeurs.every((v) => v === 0));
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.barres, { height: hauteur }]}>
        {categories.map((c, i) => (
          <View key={`${c}-${i}`} style={styles.groupe}>
            <View style={styles.groupeBarres}>
              {series.map((s) => {
                const v = s.valeurs[i] ?? 0;
                return (
                  <View key={s.cle} style={styles.colonne}>
                    {afficherValeurs && v > 0 ? (
                      <Text style={styles.valeur} numberOfLines={1}>{formatValeur ? formatValeur(v) : fmtCompact(v)}</Text>
                    ) : null}
                    <View style={[styles.barre, { height: Math.max(v > 0 ? 3 : 0, (v / max) * (hauteur - 22)), backgroundColor: s.couleur }]} />
                  </View>
                );
              })}
            </View>
            <Text style={styles.categorie} numberOfLines={1}>{c}</Text>
          </View>
        ))}
      </View>
      {vide ? <Text style={styles.vide}><Tr>{"Aucune donnée sur la période."}</Tr></Text> : null}
      {series.length > 1 ? (
        <View style={styles.legende}>
          {series.map((s) => (
            <View key={s.cle} style={styles.legendeItem}>
              <View style={[styles.legendePoint, { backgroundColor: s.couleur }]} />
              <Text style={styles.legendeTexte}><Tr>{s.libelle}</Tr></Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Mini-courbe en barres fines (Sparkline du web). */
export function MiniSerie({ valeurs, couleur, largeur = 80, hauteur = 28 }: { valeurs: number[]; couleur: string; largeur?: number; hauteur?: number }) {
  if (valeurs.length < 2) return null;
  const max = Math.max(1, ...valeurs);
  const min = Math.min(...valeurs);
  const ecart = Math.max(1, max - min);
  return (
    <View style={{ width: largeur, height: hauteur, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
      {valeurs.map((v, i) => (
        <View key={i} style={{ flex: 1, height: 3 + ((v - min) / ecart) * (hauteur - 3), borderRadius: 2, backgroundColor: couleur, opacity: 0.5 + (0.5 * (i + 1)) / valeurs.length }} />
      ))}
    </View>
  );
}

export const stylesSA = StyleSheet.create({
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.white10 },
  rond: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  titre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  detail: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12 },
  lien: { color: colors.otelixRed, fontFamily: fonts.interSemiBold, fontSize: 12 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  carte: { borderRadius: 20, padding: 16, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10, gap: 14 },
  droite: { flexDirection: "row", alignItems: "center", gap: 8 },
  carteCompacte: { borderRadius: 16, padding: 12, gap: 10 },
  carteEntete: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  carteTitre: { color: colors.white, fontFamily: fonts.syneBold, fontSize: 16, flexShrink: 1 },
  acces: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: "rgba(16,18,26,0.85)", borderWidth: 1, borderColor: colors.white10 },
  accesRond: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  accesTitre: { color: colors.white, fontFamily: fonts.interSemiBold, fontSize: 14 },
  accesDesc: { color: colors.white60, fontFamily: fonts.inter, fontSize: 12, marginTop: 2 },
  barres: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  groupe: { flex: 1, alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" },
  groupeBarres: { flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 2, alignSelf: "stretch", justifyContent: "center" },
  colonne: { flex: 1, maxWidth: 22, alignItems: "center", justifyContent: "flex-end" },
  barre: { width: "100%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  valeur: { color: colors.white60, fontFamily: fonts.inter, fontSize: 8, marginBottom: 2 },
  categorie: { color: colors.white50, fontFamily: fonts.inter, fontSize: 9 },
  vide: { color: colors.white50, fontFamily: fonts.inter, fontSize: 12, textAlign: "center" },
  legende: { flexDirection: "row", gap: 14, justifyContent: "center" },
  legendeItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendePoint: { width: 8, height: 8, borderRadius: 4 },
  legendeTexte: { color: colors.white70, fontFamily: fonts.inter, fontSize: 11 },
});
