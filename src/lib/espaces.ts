import { router } from "expo-router";
import type { IconName } from "@/components/ui/Icon";

/**
 * Espaces professionnels du site OTELIX accessibles depuis l'appli.
 *
 * Approche hybride : les modules marqués `ecran` ont un écran natif ; les
 * autres s'ouvrent dans l'écran /web (WebView connectée avec la session de
 * l'appli, voir web/app/api/auth/session-web). Les droits (formule Pro,
 * options spa/restaurant…) restent vérifiés par le site, comme sur ordinateur.
 */
export type Module = {
  libelle: string;
  icone: IconName;
  /** Page du site ouverte dans la WebView. */
  chemin: string;
  /** Écran natif de l'appli, s'il existe : prioritaire sur `chemin`. */
  ecran?: string;
  /** Verrouillé en formule gratuite (pro: true de NAV_ADMIN). */
  pro?: true;
  /** Verrouillé pendant la période d'essai (demo: true de NAV_ADMIN). */
  demo?: true;
  /** Masqué si l'établissement n'a pas ce service (requiresFeature). */
  option?: "restaurant" | "spa";
};

export type PlanHotel = { plan: string | null; features: string[] };

/**
 * Même règle que la barre latérale du site (AdminSidebar) : module masqué
 * sans le service coché, verrouillé selon la formule. Renvoie la raison du
 * verrou, ou null si le module est accessible.
 */
export function etatModule(m: Module, p: PlanHotel | null | undefined): "masque" | string | null {
  if (!p) return null;
  if (m.option && !p.features.includes(m.option)) return "masque";
  if (m.pro && p.plan === "gratuit") return "Disponible à partir du plan OTELIX PRIVILÈGE";
  if (m.demo && p.plan === "demo") return "Non disponible pendant la période d'essai";
  return null;
}

export type Espace = { titre: string; accueil: string; modules: Module[] };

/** Reprend NAV_ADMIN (web/lib/design-tokens.ts), dans le même ordre. */
const MODULES_HOTEL: Module[] = [
  { libelle: "Dashboard", icone: "dashboard", chemin: "/admin/dashboard", ecran: "/pro/hotel" },
  { libelle: "Mon Établissement", icone: "store", chemin: "/admin/mon-etablissement", ecran: "/pro/etablissement" },
  { libelle: "Réservations", icone: "calendar-month", chemin: "/admin/reservations", ecran: "/pro/reservations" },
  { libelle: "Abonnement", icone: "groups", chemin: "/admin/abonnement", ecran: "/pro/abonnement" },
  { libelle: "OTELIX Exchange", icone: "swap-horiz", chemin: "/admin/exchange", ecran: "/pro/exchange" },
  { libelle: "Majordome Conseil & Yield", icone: "support-agent", chemin: "/admin/ia-conseil", ecran: "/pro/ia-conseil" },
  { libelle: "Chambres", icone: "bed", chemin: "/admin/chambres", ecran: "/pro/chambres" },
  { libelle: "CRM", icone: "contact-page", chemin: "/admin/crm", ecran: "/pro/crm", pro: true },
  { libelle: "Ménage", icone: "cleaning-services", chemin: "/admin/menage", ecran: "/pro/menage" },
  { libelle: "Maintenance", icone: "build", chemin: "/admin/maintenance", ecran: "/pro/maintenance", pro: true },
  { libelle: "Room service", icone: "room-service", chemin: "/admin/restauration", ecran: "/pro/room-service", option: "restaurant" },
  { libelle: "Restauration", icone: "restaurant", chemin: "/admin/restauration", ecran: "/pro/room-service", option: "restaurant" },
  { libelle: "Spa & Massage", icone: "spa", chemin: "/admin/spa", ecran: "/pro/spa", option: "spa" },
  { libelle: "Facturation", icone: "receipt-long", chemin: "/admin/facturation", ecran: "/pro/facturation", pro: true },
  { libelle: "Finances & Payouts", icone: "payments", chemin: "/admin/finances", ecran: "/pro/finances", pro: true },
  { libelle: "Paiements", icone: "account-balance-wallet", chemin: "/admin/paiements", ecran: "/pro/paiements" },
  { libelle: "Commissions", icone: "percent", chemin: "/admin/commissions", ecran: "/pro/commissions" },
  { libelle: "QR Codes", icone: "qr-code-2", chemin: "/admin/qr-codes", ecran: "/pro/qr-codes" },
  { libelle: "Check-ins", icone: "how-to-reg", chemin: "/admin/check-ins", ecran: "/pro/check-ins" },
  { libelle: "Conciergerie", icone: "support-agent", chemin: "/admin/conciergerie-support", ecran: "/pro/conciergerie", demo: true },
  { libelle: "Personnel", icone: "group", chemin: "/admin/personnel", ecran: "/pro/personnel", pro: true },
  { libelle: "Pointage", icone: "fingerprint", chemin: "/admin/pointage", ecran: "/pro/pointage", pro: true },
  { libelle: "Stocks", icone: "inventory-2", chemin: "/admin/stocks", ecran: "/pro/stocks", pro: true },
  { libelle: "Notifications", icone: "notifications", chemin: "/admin/notifications", ecran: "/pro/notifications" },
  { libelle: "Sécurité", icone: "security", chemin: "/admin/securite", ecran: "/pro/securite", demo: true },
  { libelle: "Favoris", icone: "favorite", chemin: "/admin/favoris", ecran: "/pro/favoris" },
  { libelle: "Paramètres", icone: "settings", chemin: "/admin/parametres", ecran: "/pro/parametres" },
  { libelle: "Support", icone: "help-outline", chemin: "/admin/support", ecran: "/pro/support" },
  { libelle: "Yield Management", icone: "trending-up", chemin: "/ia/yield", ecran: "/pro/ia-yield" },
  { libelle: "Revenue & Tarifs", icone: "attach-money", chemin: "/ia/revenue", ecran: "/pro/ia-revenue" },
  { libelle: "Stocks prédictifs", icone: "insights", chemin: "/ia/stocks", ecran: "/pro/ia-stocks" },
  { libelle: "Simulateur IA", icone: "science", chemin: "/ia/simulateur", ecran: "/pro/ia-simulateur" },
  { libelle: "Rapports IA", icone: "analytics", chemin: "/ia/rapport", ecran: "/pro/ia-rapport" },
  { libelle: "Borne check-in", icone: "tablet-android", chemin: "/borne/check-in", ecran: "/pro/borne" },
];

const ESPACES: Record<string, Espace> = {
  hotel_admin: { titre: "Espace hôtelier", accueil: "/admin/dashboard", modules: MODULES_HOTEL },
  hotel_staff: { titre: "Espace hôtelier", accueil: "/admin/dashboard", modules: MODULES_HOTEL },
  superadmin: {
    titre: "Superadmin",
    accueil: "/superadmin/dashboard",
    modules: [
      { libelle: "Tableau de bord", icone: "dashboard", chemin: "/superadmin/dashboard", ecran: "/pro/superadmin/dashboard" },
      { libelle: "Hôtels", icone: "apartment", chemin: "/superadmin/hotels", ecran: "/pro/superadmin/hotels" },
      { libelle: "Inscriptions", icone: "how-to-reg", chemin: "/superadmin/inscriptions", ecran: "/pro/superadmin/inscriptions" },
      { libelle: "Utilisateurs", icone: "people", chemin: "/superadmin/utilisateurs", ecran: "/pro/superadmin/utilisateurs" },
      { libelle: "Paiements", icone: "payments", chemin: "/superadmin/paiements", ecran: "/pro/superadmin/paiements" },
      { libelle: "Finances", icone: "account-balance", chemin: "/superadmin/finances", ecran: "/pro/superadmin/finances" },
      { libelle: "Abonnements", icone: "card-membership", chemin: "/superadmin/abonnements", ecran: "/pro/superadmin/abonnements" },
      { libelle: "Commerciaux", icone: "badge", chemin: "/superadmin/commerciaux", ecran: "/pro/superadmin/commerciaux" },
      { libelle: "Créateurs", icone: "video-library", chemin: "/superadmin/createurs", ecran: "/pro/superadmin/createurs" },
      { libelle: "Votes Miss Wê", icone: "how-to-vote", chemin: "/superadmin/miss-we/votes", ecran: "/pro/superadmin/miss-votes" },
      { libelle: "Message de rappel", icone: "campaign", chemin: "/superadmin/rappels", ecran: "/pro/superadmin/rappels" },
      { libelle: "Modération", icone: "gavel", chemin: "/superadmin/moderation", ecran: "/pro/superadmin/moderation" },
      { libelle: "Signalements", icone: "report", chemin: "/superadmin/signalements", ecran: "/pro/superadmin/signalements" },
      { libelle: "Support", icone: "support-agent", chemin: "/superadmin/support", ecran: "/pro/superadmin/support" },
      { libelle: "Analytiques", icone: "insights", chemin: "/superadmin/analytiques", ecran: "/pro/superadmin/analytiques" },
      { libelle: "Paramètres", icone: "settings", chemin: "/superadmin/parametres", ecran: "/pro/superadmin/parametres" },
    ],
  },
  comptable: {
    titre: "Espace comptable",
    accueil: "/comptable/dashboard",
    modules: [
      { libelle: "Tableau de bord", icone: "dashboard", chemin: "/comptable/dashboard", ecran: "/pro/comptable/dashboard" },
      { libelle: "Trésorerie", icone: "account-balance", chemin: "/comptable/tresorerie", ecran: "/pro/comptable/tresorerie" },
      { libelle: "Budget", icone: "pie-chart", chemin: "/comptable/budget", ecran: "/pro/comptable/budget" },
      { libelle: "Journal", icone: "menu-book", chemin: "/comptable/journal", ecran: "/pro/comptable/journal" },
      { libelle: "Paiements", icone: "payments", chemin: "/comptable/paiements", ecran: "/pro/comptable/paiements" },
      { libelle: "Créances", icone: "pending-actions", chemin: "/comptable/creances", ecran: "/pro/comptable/creances" },
      { libelle: "Dépenses", icone: "money-off", chemin: "/comptable/depenses", ecran: "/pro/comptable/depenses" },
      { libelle: "Rapports", icone: "analytics", chemin: "/comptable/rapports", ecran: "/pro/comptable/rapports" },
      { libelle: "Commissions", icone: "handshake", chemin: "/comptable/commerciaux", ecran: "/pro/comptable/commerciaux" },
      { libelle: "Reçus", icone: "receipt-long", chemin: "/comptable/recus", ecran: "/pro/comptable/recus" },
      { libelle: "Logs", icone: "terminal", chemin: "/comptable/logs", ecran: "/pro/comptable/logs" },
    ],
  },
  commercial: {
    titre: "Espace commercial",
    accueil: "/commercial/dashboard",
    modules: [
      { libelle: "Tableau de bord", icone: "dashboard", chemin: "/commercial/dashboard", ecran: "/pro/commercial" },
      { libelle: "Paramètres", icone: "settings", chemin: "/commercial/parametres", ecran: "/pro/commercial-parametres" },
      { libelle: "Assistance", icone: "support-agent", chemin: "/commercial/parametres", ecran: "/pro/support" },
    ],
  },
  responsable_commercial: {
    titre: "Responsable commercial",
    accueil: "/responsable-commercial/dashboard",
    modules: [
      { libelle: "Vue d'ensemble", icone: "dashboard", chemin: "/responsable-commercial/dashboard", ecran: "/pro/responsable-commercial/dashboard" },
      { libelle: "Équipe commerciale", icone: "groups", chemin: "/responsable-commercial/commerciaux", ecran: "/pro/responsable-commercial/commerciaux" },
      { libelle: "Partenaires", icone: "handshake", chemin: "/responsable-commercial/partenaires", ecran: "/pro/responsable-commercial/partenaires" },
      { libelle: "OTELIX Officiel", icone: "verified", chemin: "/responsable-commercial/otelix", ecran: "/pro/responsable-commercial/otelix" },
      { libelle: "Boutique STORIZ", icone: "shopping-bag", chemin: "/responsable-commercial/storiz", ecran: "/pro/responsable-commercial/storiz" },
      { libelle: "Immobilier", icone: "villa", chemin: "/responsable-commercial/immobilier", ecran: "/pro/responsable-commercial/immobilier" },
      { libelle: "Aperçu hôtel", icone: "insights", chemin: "/responsable-commercial/hotel/apercu", ecran: "/pro/responsable-commercial/hotel-apercu" },
      { libelle: "Mon établissement", icone: "apartment", chemin: "/responsable-commercial/hotel/etablissement", ecran: "/pro/responsable-commercial/hotel-etablissement" },
      { libelle: "Réservations", icone: "calendar-month", chemin: "/responsable-commercial/hotel/reservations", ecran: "/pro/responsable-commercial/hotel-reservations" },
      { libelle: "Chambres", icone: "bed", chemin: "/responsable-commercial/hotel/chambres", ecran: "/pro/responsable-commercial/hotel-chambres" },
      { libelle: "Support commerciaux", icone: "support-agent", chemin: "/responsable-commercial/support", ecran: "/pro/responsable-commercial/support" },
    ],
  },
  partenaire: {
    titre: "Espace partenaire",
    accueil: "/partenaire/dashboard",
    modules: [
      { libelle: "Tableau de bord", icone: "dashboard", chemin: "/partenaire/dashboard", ecran: "/pro/partenaire" },
      { libelle: "Catalogue", icone: "inventory", chemin: "/partenaire/catalogue", ecran: "/pro/partenaire-catalogue" },
      { libelle: "Favoris", icone: "favorite", chemin: "/partenaire/favoris", ecran: "/pro/partenaire-favoris" },
    ],
  },
};
ESPACES.super_admin = ESPACES.superadmin;

export function espacePourRole(role: string | null | undefined): Espace | null {
  return role ? ESPACES[role] ?? null : null;
}

/** Premier écran de l'espace pro après connexion (natif pour l'hôtelier). */
export function accueilPro(role: string | null | undefined): string | null {
  const espace = espacePourRole(role);
  if (!espace) return null;
  return espace.modules[0]?.ecran ?? "/pro";
}

/** Destination d'un module : écran natif s'il existe, sinon la WebView. */
export function hrefModule(m: Module): string {
  return m.ecran ?? hrefWeb(m.chemin, m.libelle);
}

export function hrefWeb(chemin: string, titre?: string): string {
  const q = new URLSearchParams({ chemin });
  if (titre) q.set("titre", titre);
  return `/web?${q.toString()}`;
}

/** Pages hôtel hors menu déjà portées en écrans natifs. */
const ECRANS_HOTEL_HORS_MENU: Record<string, string> = {
  "/admin/choisir-plan": "/pro/choisir-plan",
  "/admin/upgrade": "/pro/upgrade",
};

/**
 * Lien interne de l'espace hôtelier (ex. bouton d'une recommandation) :
 * écran natif du module s'il existe, sinon la page du site.
 */
export function ouvrirHotel(chemin: string, titre?: string): void {
  const [base, requete] = chemin.split("?");
  const m = MODULES_HOTEL.find((x) => x.chemin === base);
  const ecran = m?.ecran ?? ECRANS_HOTEL_HORS_MENU[base];
  if (ecran) {
    router.push((requete ? `${ecran}?${requete}` : ecran) as never);
    return;
  }
  router.push(hrefWeb(chemin, titre ?? m?.libelle) as never);
}

/** Pages superadmin hors menu déjà portées en écrans natifs. */
const ECRANS_SUPERADMIN_HORS_MENU: Record<string, string> = {
  "/superadmin/roles": "/pro/superadmin/roles",
  "/superadmin/plans": "/pro/superadmin/plans",
  "/superadmin/recompenses": "/pro/superadmin/recompenses",
  "/superadmin/commissions": "/pro/superadmin/commissions",
  "/superadmin/logs": "/pro/superadmin/logs",
  "/superadmin/contenu": "/pro/superadmin/contenu",
  "/superadmin/publicites": "/pro/superadmin/publicites",
  "/superadmin/partenaires": "/pro/superadmin/partenaires",
  "/superadmin/comptes-partenaires": "/pro/superadmin/comptes-partenaires",
  "/superadmin/miss-we": "/pro/superadmin/miss-we",
  "/superadmin/miss-we/votes": "/pro/superadmin/miss-votes",
  "/superadmin/rappels": "/pro/superadmin/rappels",
  "/superadmin/avis": "/pro/superadmin/avis",
  "/superadmin/aides": "/pro/superadmin/aides",
  "/superadmin/storiz": "/pro/superadmin/storiz",
  "/superadmin/immobilier": "/pro/superadmin/immobilier",
  "/superadmin/otelix": "/pro/superadmin/otelix",
  "/superadmin/comptable": "/pro/superadmin/comptable",
  "/superadmin/responsable-commercial": "/pro/superadmin/responsable-commercial",
};

/**
 * Lien interne du superadmin : écran natif du module s'il existe, sinon la
 * page du site (en attendant son portage natif).
 */

export function ouvrirSuperadmin(chemin: string, titre?: string): void {
  // Fiche d'un hôtel : écran natif.
  const fiche = /^\/superadmin\/hotels\/([0-9a-f-]{36})$/i.exec(chemin);
  if (fiche) {
    router.push(`/pro/superadmin/hotel/${fiche[1]}` as never);
    return;
  }
  // Fiche d'un commercial : écran natif.
  const commercial = /^\/superadmin\/commerciaux\/([0-9a-f-]{36})$/i.exec(chemin);
  if (commercial) {
    router.push(`/pro/superadmin/commercial/${commercial[1]}` as never);
    return;
  }
  // Ticket d'assistance (/superadmin/support?ticket=…) : fil natif.
  const ticket = /^\/superadmin\/support\?(?:.*&)?ticket=([0-9a-f-]{36})/i.exec(chemin);
  if (ticket) {
    router.push(`/pro/superadmin/ticket/${ticket[1]}` as never);
    return;
  }
  // Les paramètres (?tab=…&statut=…) suivent vers l'écran natif.
  const [base, requete] = chemin.split("?");
  const m = ESPACES.superadmin.modules.find((x) => x.chemin === base);
  const ecran = m?.ecran ?? ECRANS_SUPERADMIN_HORS_MENU[base];
  if (ecran) {
    router.push((requete ? `${ecran}?${requete}` : ecran) as never);
    return;
  }
  router.push(hrefWeb(chemin, titre ?? m?.libelle) as never);
}
