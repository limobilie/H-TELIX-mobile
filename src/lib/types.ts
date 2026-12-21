/**
 * Types des données renvoyées par le web — copiés de web/types/feed.ts et
 * web/lib/hooks/queries (useHotelCatalog, useHotelDetail). À garder
 * synchronisés si le web change ces formes.
 */

export interface HotelRoomSummary {
  id: string;
  type: string;
  tarifNuit: number;
  capacite?: number;
  photoUrl: string | null;
}

export interface HotelFeedItem {
  id: string;
  videoId?: string | null;
  hotelId: string;
  nom: string;
  ville: string;
  pays: string;
  logoUrl: string | null;
  coverUrl: string | null;
  description: string | null;
  title?: string | null;
  category?: string | null;
  thumbnailUrl?: string | null;
  etoiles?: number | null;
  features?: string[];
  chambres?: HotelRoomSummary[];
  videoUrl: string;
  minTarif: number | null;
  videoIndex: number;
  isBoosted?: boolean;
  isPrestige?: boolean;
  isOfficial?: boolean;
  viewsCount?: number;
  authorType: "client" | "hotel" | "superadmin" | "partenaire";
  authorId: string | null;
  authorLink: string;
  authorHandle: string;
  authorName?: string;
  authorUsername?: string;
  authorAvatarUrl: string | null;
  authorIsCertified?: boolean;
  authorStatut?: "createur" | "miss_we" | null;
  authorMissTitre?: string | null;
  partnerId: string | null;
  partnerLien: string | null;
  publishedAt?: string | null;
}

export interface CommentItem {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  likes: number;
  isMine?: boolean;
  editedAt?: string | null;
}

export interface CatalogHotel {
  id: string;
  nom: string;
  pays: string;
  ville: string;
  quartier: string | null;
  type_etablissement: string | null;
  etoiles: number | null;
  logo_url: string | null;
  cover_url: string | null;
  gallery: string[] | null;
  features: string[] | null;
  description: string | null;
  statut: string;
  plan: string | null;
  chambres: { tarif_nuit: number | null }[];
}

export interface HotelRoom {
  id: string;
  type: string;
  numero: string;
  etage: number | null;
  capacite: number | null;
  tarif_nuit: number | null;
  tarif_heure: number | null;
  tarif_mensuel: number | null;
  surface: number | null;
  lits: string | null;
  features: string[] | null;
  photo_url: string | null;
  statut: string;
  description: string | null;
}

export interface HotelDetail {
  id: string;
  nom: string;
  pays: string;
  ville: string;
  quartier: string | null;
  adresse: string | null;
  /** Coordonnées GPS saisies par l'hôtel (itinéraire), sinon null. */
  latitude?: number | string | null;
  longitude?: number | string | null;
  telephone: string | null;
  email: string | null;
  type_etablissement: string | null;
  etoiles: number | null;
  logo_url: string | null;
  cover_url: string | null;
  gallery: string[] | null;
  videos: string[] | null;
  features: string[] | null;
  description: string | null;
  plan: string | null;
  statut: string;
  chambres: HotelRoom[];
}

export interface ClientProfile {
  id: string;
  email: string;
  nom: string;
  prenom: string;
  telephone: string;
  username: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  modeVoyage: string;
  bonusPoints: number;
  tier: string;
  referralCode: string;
  nbSejours: number;
  depensesTotales: number;
}

/** Élément de /api/client/analytics → monAnnee (séjours réels du voyageur). */
export interface SejourTimeline {
  id: string;
  hotelId?: string;
  hotelNom?: string;
  ville?: string;
  pays?: string;
  coverUrl?: string | null;
  logoUrl?: string | null;
  etoiles?: number | null;
  dateArrivee?: string;
  dateDepart?: string;
  nuits?: number;
  montantTotal?: number;
  statut?: string;
  chambreNumero?: string;
  chambreType?: string;
}

export interface ClientNotification {
  id: string;
  type: string;
  title: string | null;
  message: string | null;
  is_read: boolean;
  created_at: string;
  hotel_id: string | null;
  reservation_id: string | null;
  sender_nom: string | null;
  /** Invitation de séjour (guest_reservation) : en_attente, accepte, refuse. */
  statut?: string | null;
  /** lien (chemin du site), video_id, live_id, follower_id… selon le type. */
  metadata?: Record<string, unknown> | null;
}

/** web/lib/hooks/queries/useTravelerPublicProfile.ts (GET /api/traveler/[id]). */
export interface TravelerVisitedHotel {
  id: string;
  nom: string;
  ville: string;
  pays: string;
  cover_url: string | null;
  logo_url: string | null;
  etoiles: number;
}

export interface TravelerVideo {
  id: string;
  video_url: string;
  caption: string | null;
  duration_seconds?: number;
  hotel_id?: string | null;
  hotel_nom?: string | null;
  hotel_ville?: string | null;
  hotel_cover?: string | null;
  likes?: number;
  views?: number;
  created_at: string;
}

export interface TravelerPublicProfile {
  id: string;
  nom: string;
  prenom: string;
  fullName: string;
  username: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  modeVoyage: string;
  tier: string;
  nbSejours: number;
  isCertified?: boolean;
  memberSince: string | null;
  ville?: string | null;
  pays?: string | null;
  bio?: string | null;
  totalLikes: number;
  missWe?: { titre: string } | null;
  estCreateur?: boolean;
  followersCount: number;
  followingCount?: number;
  visitedHotels: TravelerVisitedHotel[];
  videos: TravelerVideo[];
  /** Vidéos masquées : renvoyées par le serveur au propriétaire du profil seulement. */
  hiddenVideos?: TravelerHiddenVideo[];
}

/** Vidéo masquée du propriétaire (GET /api/traveler/[id], vue propriétaire). */
export interface TravelerHiddenVideo {
  id: string;
  video_url: string;
  caption: string | null;
  hotel_id: string | null;
  hotel_nom: string | null;
  created_at: string;
  status_reason: string | null;
  hidden_at: string | null;
  canRestore: boolean;
}

/** GET /api/client/bonus — solde réel et historique des points. */
export interface BonusTransaction {
  id: string;
  date: string;
  type: string;
  label: string;
  points: number;
  valeurFcfa: number;
  createdAt: string;
  /** false : gain lié à une réservation non confirmée (non présenté comme cadeau). */
  cadeauValide: boolean;
}

export interface BonusSolde {
  currentPoints: number;
  currentFcfa: number;
  hasReservation: boolean;
  reservationsCount: number;
  transactions: BonusTransaction[];
}

/** GET /api/feed/likes?mine=true — établissements dont le voyageur a aimé une vidéo. */
export interface CoupDeCoeur {
  hotelId: string;
  nom: string;
  ville: string;
  pays: string;
  logoUrl: string | null;
  coverUrl: string | null;
  etoiles: number | null;
  minTarif: number | null;
  likedAt: string;
}

/** GET /api/client/bonus/dot — grattages « point rouge » (1 par réservation confirmée). */
export interface PointRouge {
  canScratch: boolean;
  available: number;
  scratchesDone?: number;
  actionsDone?: number;
  /** Actions qui donnent un grattage (libellés du serveur). */
  actions?: { key: string; label: string; count: number }[];
}

/** GET /api/client/analytics?period=… */
export interface StatsVoyage {
  totalDepenses: number;
  nuitsPassees: number;
  sejoursTermines: number;
  reservationsActives?: number;
  villesVisitees: { ville: string; count: number }[];
}

/** GET /api/client/comments */
export interface MonCommentaire {
  id: string;
  content: string;
  likesCount: number;
  createdAt: string;
  hotelId: string;
  hotelNom: string;
  hotelVille: string;
}

/** GET /api/client/reviews?mes_avis=true (lignes hotel_reviews). */
export interface MonAvis {
  id: string;
  reservation_id?: string | null;
  hotel_id?: string | null;
  rating_global: number;
  titre: string | null;
  commentaire: string | null;
  reponse_hotel: string | null;
  created_at: string;
  hotels: { id: string; nom: string; ville: string | null } | null;
}

/** GET /api/feed/favorites?list=true — établissements suivis. */
export interface Abonnement {
  id: string;
  hotelId: string;
  partnerId?: string | null;
  nom: string;
  ville: string;
  pays: string;
  logoUrl: string | null;
  coverUrl: string | null;
  etoiles: number | null;
}
