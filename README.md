# OTELIX — application mobile (Expo)

Version mobile de l'espace **voyageur** du site OTELIX (`../web`), en React Native + Expo (SDK 58, Expo Router).
L'appli n'a pas de serveur à elle : elle appelle les routes `/api/*` du site web (jeton Supabase envoyé en
`Authorization: Bearer`) et lit Supabase directement avec la clé anon, comme le navigateur.

## Démarrer

```bash
npm install
cp .env.example .env.local   # puis renseigner les valeurs (déjà fait sur ce poste)
npx expo start               # scanner le QR code avec Expo Go
```

`EXPO_PUBLIC_API_URL` doit pointer vers un site **joignable depuis le téléphone** :
`https://otelix.ci` en production, ou l'adresse réseau du PC (`http://192.168.x.x:3000`) pour tester
contre `next dev` — jamais `localhost`.

Vérifications : `npm run typecheck`, `npm run lint`, `npx expo-doctor`.

## Écrans

| Écran | Fichier | Équivalent web |
|---|---|---|
| Accueil (flux vidéo) | `src/app/(tabs)/index.tsx` | `/` (`FeedContainer`) |
| Réel | `src/app/(tabs)/reel.tsx` | `/reel` |
| Hôtel (catalogue) | `src/app/(tabs)/hotels.tsx` | `/hotels` |
| Notifs | `src/app/(tabs)/notifications.tsx` | `/notifications` |
| Profil (carnet de voyage) | `src/app/(tabs)/profil.tsx` | `/client/carnet-voyage` |
| Fiche établissement | `src/app/hotels/[id].tsx` | `/hotels/[id]` |
| Réservation + paiement Jèko | `src/app/reservation.tsx` | `/public/reservation` |
| Connexion / inscription | `src/app/connexion.tsx`, `inscription.tsx` | `/connexion`, `/inscription/client` |

Storiz ouvre `https://www.storiz.ci` dans le navigateur, comme l'onglet du web.

## Routes web ajoutées pour l'appli

- `POST /api/auth/inscription-client` — inscription voyageur (la Server Action du web n'est pas appelable depuis l'appli).
- `GET /api/jeko/retour-app` + champ `retour_app: true` sur `/api/jeko/checkout` — à la fin du paiement,
  Jèko renvoie vers `otelix://paiement` au lieu de la page web.

Ces routes doivent être **déployées** sur le site visé par `EXPO_PUBLIC_API_URL` pour que l'inscription et le
retour de paiement fonctionnent.

## Règles reprises du web

- Invariants feed (`web/AGENTS.md`) : nom complet affiché pour un voyageur (2 mots max), jamais le `@username` ;
  avatar uniquement depuis `avatar_url` ; badge certifié depuis `authorIsCertified`.
- Aucune donnée en dur : tout vient de l'API ou de Supabase.
- Prix affiché = `web/lib/finance/pricing.ts` (copié dans `src/lib/pricing.ts`) ; le serveur recalcule toujours le montant facturé.
- Types copiés de `web/types/feed.ts` dans `src/lib/types.ts` : à garder synchronisés.

## Lives (LiveKit / WebRTC)

Les lives utilisent `@livekit/react-native` (module natif WebRTC), absent d'Expo Go :
dans Expo Go, les écrans de live affichent un message. Pour les tester, il faut un
build de développement : `npx expo run:android` / `npx expo run:ios`, ou
`npx eas-cli@latest build --profile development`.

## Écrans ajoutés

- `/publier` (bouton « Média + ») : publication d'une vidéo de 20 s.
- `/voyageurs/[id]` : profil public d'un voyageur.
- `/sejour`, `/room-service`, `/taxi` : services pendant le séjour.
- `/lives`, `/lives/[id]`, `/lives/diffuser` : lives.
- Signalement et boost depuis la colonne d'actions des vidéos.
