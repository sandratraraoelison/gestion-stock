# Duka — Gestion de boutique, même hors ligne

[![CI](https://github.com/sandratraraoelison/gestion-stock/actions/workflows/ci.yml/badge.svg)](https://github.com/sandratraraoelison/gestion-stock/actions/workflows/ci.yml)

**Duka** (« boutique » en malgache) est une application de gestion pour les petits commerces :
stock, ventes, factures PDF et crédits clients. Elle continue de fonctionner **sans connexion** et
synchronise les ventes au retour du réseau, avec une gestion des conflits visible et compréhensible
par le commerçant.

> **Démo en ligne** : https://gestion-stock-bice.vercel.app — cliquez sur
> **« Tester sans compte »** (boutique de démonstration déjà remplie : 18 produits, 3 clients,
> 7 jours de ventes). Le premier chargement peut prendre 30 à 60 s (réveil du serveur gratuit).
> En local : `docker compose up -d --build`, puis http://localhost:3000.

---

## Ce que l'application démontre

| Domaine métier | Ce que ça couvre |
| --- | --- |
| **Rôles** | `Patron` (OWNER) et `Vendeur` (SELLER). Le vendeur vend, encaisse et consulte ; seul le patron modifie produits, prix, stocks et crée des comptes vendeurs. |
| **Stock** | Entrées, sorties de vente, ajustements d'inventaire, seuil de stock bas, historique des mouvements. Unité de mesure par produit (pièce, kg, sac…). Sortie de stock conditionnelle et transactionnelle. |
| **Ventes** | Caisse tactile, panier, client facultatif, paiement total, partiel ou crédit, numérotation séquentielle `V-00001`. |
| **Factures PDF** | Facture A4 générée côté serveur (pdfkit) avec articles, totaux, payé, reste à payer et historique des paiements. |
| **Crédits clients** | Solde de crédit par client, encaissement de paiements partiels, blocage des trop-perçus. |
| **Retours et annulation** | Annulation d'une vente (stock remis, crédit effacé), retours partiels avec avoir numéroté `AV-00001` et PDF. |
| **Achats et fournisseurs** | Fiches fournisseurs, bons de réception `A-00001` (entrée en stock, prix d'achat mis à jour), dettes fournisseurs et paiements partiels. |
| **Inventaire** | Session de comptage du stock réel, écarts calculés puis appliqués au stock à la clôture. |
| **Rapports** | Chiffre d'affaires, bénéfice, marge et retours par période, valorisation du stock, export CSV des ventes. |
| **Comptes** | Page **Vendeurs** dans le menu (patron) : ajout d'un vendeur, désactivation, réinitialisation du mot de passe, affectation aux points de vente, et rappel des droits. Changement de mot de passe et mot de passe oublié. |
| **Points de vente** | Un même compte patron gère plusieurs boutiques : création d'un point de vente et bascule en un clic (données séparées par boutique). |
| **Import CSV** | Import de produits depuis un fichier CSV (nom, code, catégorie, unité, prix, prix d'achat, stock, seuil), modèle téléchargeable, codes existants ignorés. |
| **Codes-barres** | Scan d'un code-barres à la caisse avec la caméra de l'appareil, et impression d'étiquettes produit (nom, prix, code-barres Code 128) en planche A4. |
| **Confidentialité et sécurité** | Politique de confidentialité complète, session dans un cookie httpOnly, révocation des sessions au changement de mot de passe, confirmation de l'adresse e-mail. |
| **Sauvegarde** | Export complet de la boutique en JSON et restauration (remplace les données de la boutique courante). |
| **Audit** | Journal d'audit : qui a changé un prix ou un stock, qui a vendu, annulé, reçu un achat, et quand ; filtres par action, recherche et dates. |
| **Installation** | Bouton « Installer l'application » (fenêtre native du navigateur) et aide pas-à-pas pour ordinateur et téléphone. |
| **Hors ligne** | Base locale IndexedDB, file d'attente d'opérations, synchronisation automatique et manuelle, résolution des conflits. |
| **Tableau de bord** | Ventes du jour, encaissements, crédits, alertes de stock, courbe sur 7 jours, meilleures ventes — calculé localement, donc disponible hors ligne. |

## Captures

Captures réelles de l'application (boutique de démonstration, 31 décembre 2026) :

| Connexion et « Tester sans compte » | Tableau de bord |
| --- | --- |
| ![Connexion](docs/screenshots/01-login.png) | ![Tableau de bord](docs/screenshots/02-dashboard.png) |
| **Caisse : nouvelle vente** | **Vente synchronisée et facture PDF** |
| ![Caisse](docs/screenshots/03-caisse.png) | ![Vente](docs/screenshots/04-vente.png) |
| **Produits, prix et stock** | **Conflit de version dans le panneau Synchronisation** |
| ![Produits](docs/screenshots/05-produits.png) | ![Conflit](docs/screenshots/06-conflit.png) |

## Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js 15 (PWA) — apps/web"]
        UI["Pages & composants React"]
        R["repository.ts<br/>lectures / écritures locales"]
        IDB[("IndexedDB<br/>products · customers · sales · outbox")]
        SE["Moteur de synchro<br/>sync.ts"]
        SW["Service Worker<br/>cache de la coquille"]
        UI --> R --> IDB
        UI --> SE
        SE --> R
        R -- "opérations en file" --> SE
        SW -. cache .-> UI
    end

    subgraph Server["NestJS — apps/api"]
        AUTH["Auth JWT + rôles"]
        SYNC["SyncController / SyncService<br/>push + pull"]
        CORE["Cœurs métier<br/>SalesCore · InventoryCore · CustomersCore"]
        PDF["InvoiceService<br/>pdfkit"]
        REST["API REST<br/>produits · ventes · clients · dashboard"]
        SYNC --> CORE
        REST --> CORE
        CORE --> PDF
    end

    DB[("PostgreSQL")]
    SE -- "POST /api/sync<br/>{ since, operations }" --> SYNC
    SYNC -- "{ results, changes }" --> SE
    CORE --> DB
    AUTH --> DB
```

Détails du protocole de synchronisation, du schéma de données et des choix techniques :
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

### Structure du monorepo

```
.
├── apps/
│   ├── api/                    # NestJS + Prisma + PostgreSQL
│   │   ├── prisma/             # schéma, migrations SQL, seed
│   │   └── src/
│   │       ├── auth/           # JWT, inscription, démo, vendeurs
│   │       ├── common/         # gardes, filtre d'erreurs, sérialisation, dates
│   │       ├── customers/      # cœur + service + contrôleur + DTO
│   │       ├── dashboard/      # agrégats pour le tableau de bord
│   │       ├── demo/           # boutique de démonstration isolée
│   │       ├── health/         # /api/health
│   │       ├── inventory/      # cœur stock (création, modif, ajustements)
│   │       ├── products/       # API REST produits
│   │       ├── sales/          # cœur ventes, factures PDF, API REST
│   │       └── sync/           # validation + push/pull hors ligne
│   └── web/                    # Next.js 15 (App Router) + Tailwind 4 (PWA)
│       ├── public/             # manifest, service worker, icônes
│       └── src/
│           ├── app/            # pages (connexion, dashboard, caisse, ventes, clients)
│           ├── components/     # ui/ (Button, Modal…), layout/, products/, sales/, customers/
│           └── lib/
│               ├── api/        # client HTTP + jeton
│               ├── auth/       # contexte d'authentification
│               ├── domain/     # fonctions pures testées (panier, tableau de bord)
│               ├── hooks/      # useLiveQuery, useSyncState
│               └── offline/    # db.ts, repository.ts, overlay.ts, sync.ts
├── packages/shared/            # types DTO, opérations de sync, règles métier pures
├── docs/                       # architecture, script vidéo, captures
├── scripts/                    # génération des icônes PWA
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Mode hors ligne et synchronisation

**Principe : l'interface ne lit et n'écrit que dans IndexedDB.** Le serveur est la source de vérité
pour le stock et la numérotation, mais l'application reste utilisable sans lui.

1. **Mutation hors ligne** : la vente, le paiement, le produit ou l'ajustement est écrit localement
   et ajouté à la file `outbox` avec un identifiant UUID généré par le client.
2. **Affichage optimiste** : le stock effectif et le crédit client affichés intègrent les opérations
   en attente (`lib/offline/overlay.ts`). Rien n'est perdu au rechargement de la page.
3. **Push** (`POST /api/sync`) : les opérations partent par lots, dans l'ordre chronologique. Chaque
   opération est rejouable sans risque (idempotence par identifiant client) et s'applique dans sa
   propre transaction.
4. **Pull** : la réponse contient tout ce qui a changé depuis le dernier horodatage serveur
   (`since`). Les entités ayant encore une opération locale active ne sont pas écrasées.
5. **Conflits** : chaque opération reçoit un résultat `applied`, `duplicate`, `conflict` ou
   `rejected`. En cas de conflit, l'opération reste dans la file, la vente passe en état
   « Conflit », et le commerçant choisit la résolution dans le panneau **Synchronisation** :

| Conflit | Exemple | Résolution proposée |
| --- | --- | --- |
| `insufficient_stock` | Deux appareils vendent le dernier article hors ligne | **Réessayer** (après un ajustement de stock) ou **Annuler la vente** (le stock local revient) |
| `stale_version` | Le patron modifie un produit sur un autre appareil | **Garder ma version** (renvoyée sur la dernière version serveur) ou **Version du serveur** |
| `overpayment` | Un paiement dépasse le reste à payer (déjà réglé ailleurs) | **Réessayer** (nouveau montant) ou **Abandonner** (paiement local retiré) |
| `sku_taken` / `invalid_*` / introuvable | Référence supprimée entre-temps | **Abandonner** proprement, sans laisser de trace locale |

C'est ce qui distingue le projet : le hors ligne n'est pas un simple cache, c'est une vraie file
d'opérations avec idempotence, contrôle de concurrence optimiste (`version` produit) et résolution
de conflits côté utilisateur.

## Stack et choix techniques

| Brique | Choix | Pourquoi |
| --- | --- | --- |
| Front | **Next.js 15 (App Router) + React 19 + Tailwind CSS 4** | PWA installable, routage simple, déploiement statique ou Node. |
| Base locale | **IndexedDB via `idb`** | Stockage structuré, transactionnel, disponible hors ligne, sans dépendance lourde. |
| API | **NestJS 11 + Prisma 6 + PostgreSQL 16** | Modules clairs, validation des entrées (`class-validator`), migrations SQL versionnées. |
| Auth | **JWT + BCrypt**, gardes globales (`JwtAuthGuard`, `RolesGuard`) | Sans état, simple à utiliser hors ligne ; rôles vérifiés côté serveur. |
| PDF | **pdfkit** | Génération directe dans l'API, aucune dépendance système. |
| Partagé | **`@gestion/shared`** | Les mêmes règles de vente (`planSale`, `planPayment`) tournent côté serveur (source de vérité) et côté caisse (calcul hors ligne). |
| Tests | **Jest + ts-jest** | Règles métier, validation des opérations de sync, gardes de rôles, panier, calcul du tableau de bord, calcul du stock/crédit optimiste. |
| Infra | **Docker + docker compose + GitHub Actions** | Environnement reproductible ; CI : types, tests, builds, images Docker. |

Autres bonnes pratiques : montants en **entiers d'Ariary** (pas de flottants), multi-boutique par
`shopId` (la démo est isolée par visiteur), transactions pour toute écriture de vente, migration SQL
initiale versionnée, validation stricte des opérations reçues du client, erreurs métier typées
(`DomainError` → `conflict` en synchro, code HTTP en REST), composants UI factorisés
(`Button`, `Input`, `Modal`, `Badge`, `Card`, `EmptyState`…).

## Démarrer en local

### Option 1 — Docker (recommandé)

```bash
cp .env.example .env
docker compose up -d --build
```

- Web : http://localhost:3000
- API : http://localhost:4000/api (santé : `/api/health`)

Le conteneur API applique les migrations au démarrage. Compte de seed optionnel :

```bash
docker compose exec api npx tsx prisma/seed.ts
# patron@duka.mg / vendeur@duka.mg — mot de passe : demo1234
```

### Option 2 — Développement manuel

Prérequis : Node 20.9+ (24 recommandé) et une base PostgreSQL (par exemple
`docker compose up -d db`).

```bash
npm install
cp .env.example .env
npm run build:shared
npm run prisma:generate -w @gestion/api
npm run prisma:migrate -w @gestion/api     # crée la base et applique les migrations
npm run db:seed                             # optionnel : patron@duka.mg / demo1234
npm run dev:api                             # http://127.0.0.1:4000/api
npm run dev:web                             # http://127.0.0.1:3000
```

> `DATABASE_URL` est lue par Prisma depuis `apps/api/.env` ou l'environnement. Exemple :
> `DATABASE_URL="postgresql://duka:duka@localhost:5432/duka?schema=public"`.

## Tests et vérifications

```bash
npm run typecheck            # TypeScript API + web
npm run test                 # Jest API (35 tests) + web (16 tests)
npm run build                # build API + web
```

- **API** : règles de vente et de paiement, validation des opérations de synchronisation, garde de
  rôles, calcul des jours locaux (Madagascar UTC+3), formatage des montants.
- **Web** : panier (bornage au stock), calcul du stock et du crédit optimistes avec la file
  d'attente, tableau de bord local.

La CI GitHub Actions (`.github/workflows/ci.yml`) exécute types, tests, builds et construction des
images Docker à chaque push et pull request.

## Tester le mode hors ligne en 2 minutes

1. Ouvrir la caisse, faire une vente.
2. Dans les outils de développement du navigateur : onglet **Network** → **Offline** (ou couper le
   Wi-Fi). Le badge passe à « Hors ligne ».
3. Faire une ou deux ventes, un paiement, un ajustement de stock : tout fonctionne, le badge indique
   le nombre d'opérations en attente.
4. Revenir en ligne : la synchronisation démarre seule. Les ventes locales reçoivent leur numéro
   `V-…` et la facture PDF devient téléchargeable.
5. **Conflit** : hors ligne, vendre plus que le stock puis ajuster le stock à zéro sur un autre
   appareil (ou créer le conflit de version en modifiant un produit déjà modifié ailleurs). Au retour
   en ligne, le panneau Synchronisation propose de réessayer ou d'annuler.

## Déploiement

L'image web intègre `NEXT_PUBLIC_API_URL` **au build** : indiquez l'URL publique de l'API.

```bash
# Exemple : VPS avec Docker et un domaine
NEXT_PUBLIC_API_URL=https://api.mondomaine.mg/api \
WEB_ORIGIN=https://mondomaine.mg \
JWT_SECRET=un-secret-long-et-aleatoire \
docker compose up -d --build
```

Placez ensuite un reverse proxy HTTPS (Caddy, Nginx, Traefik) devant les ports 3000 et 4000.

**Déploiement managé (Vercel + Render + Neon)** : guide pas à pas dans
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). En résumé : le front Next.js sur Vercel (racine
`apps/web`), l'API Docker sur Render via `render.yaml`, et PostgreSQL sur Neon (`DATABASE_URL`).
Variables : `NEXT_PUBLIC_API_URL` côté Vercel, `WEB_ORIGIN` et `JWT_SECRET` côté Render.

## API REST (résumé)

Toutes les routes sont sous `/api` et exigent `Authorization: Bearer <jeton>` sauf les routes
publiques.

| Méthode | Route | Rôle | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | public | Crée une boutique et un patron |
| POST | `/auth/login` | public | Connexion |
| POST | `/auth/demo` | public | Boutique de démo + session patron |
| GET | `/auth/me` | tous | Utilisateur courant |
| POST | `/auth/users` | OWNER | Crée un vendeur |
| POST | `/sync` | tous | Push des opérations + pull des changements |
| GET/POST | `/products` | tous / OWNER | Liste / création de produits |
| PATCH/DELETE | `/products/:id` | OWNER | Modification (avec `baseVersion`) / suppression logique |
| POST | `/products/:id/adjust-stock` | OWNER | Ajustement d'inventaire |
| GET | `/products/movements` | tous | Mouvements de stock |
| GET/POST | `/customers` | tous | Liste / création de clients |
| PATCH | `/customers/:id` | tous | Modification d'un client |
| GET/POST | `/sales` | tous | Liste / création d'une vente |
| GET | `/sales/:id` | tous | Détail d'une vente |
| POST | `/sales/:id/payments` | tous | Paiement partiel ou total |
| GET | `/sales/:id/invoice` | tous | Facture PDF |
| GET | `/dashboard/summary?tzOffset=-180` | tous | Agrégats du tableau de bord |
| POST | `/sales/:id/cancel` | OWNER | Annule une vente et remet le stock |
| POST | `/sales/:id/returns` | OWNER | Retour partiel ou total, crée un avoir |
| GET | `/sales/returns/:id/pdf` | tous | Avoir PDF |
| GET/POST/PATCH | `/suppliers` | tous / OWNER | Fournisseurs et dettes |
| GET/POST | `/purchases` | tous / OWNER | Bons de réception |
| POST | `/purchases/:id/payments` | OWNER | Paiement à un fournisseur |
| GET/POST/PATCH/DELETE | `/inventory-sessions` | OWNER | Inventaire physique |
| GET | `/reports/period`, `/reports/stock`, `/reports/sales.csv` | OWNER | Rapports et exports |
| GET/PATCH | `/shop` | tous / OWNER | Mentions légales (adresse, NIF, STAT) |
| POST | `/auth/change-password`, `/auth/forgot-password`, `/auth/reset-password` | tous / public | Mots de passe |
| GET/POST/PATCH | `/auth/users` | OWNER | Vendeurs (désactivation, réinitialisation) |
| GET/POST | `/auth/points` | tous / OWNER | Points de vente du compte (liste / création) |
| POST | `/auth/switch-shop` | tous | Bascule de session sur un autre point de vente |
| POST | `/products/import` | OWNER | Import de produits depuis un CSV (5000 lignes max) |
| PUT | `/auth/users/:id/shops` | OWNER | Points de vente accessibles à un vendeur |
| GET | `/audit` | OWNER | Journal d'audit (filtres action, recherche, dates) |
| GET/POST | `/backup`, `/backup/restore` | OWNER | Sauvegarde JSON complète / restauration |
| GET | `/health` | public | Santé de l'API |

## Limites connues et pistes

- Le service worker met en cache la coquille ; la première visite doit se faire en ligne.
- Les achats, l'inventaire, les rapports, les retours, l'import CSV, la sauvegarde/restauration, le journal d'audit, les points de vente et la gestion des comptes demandent la connexion (la caisse, les produits et les clients restent hors ligne).
- La restauration remplace toutes les données de la boutique courante et régénère les identifiants internes. La sauvegarde ne contient ni les comptes ni les mots de passe.
- Le mot de passe oublié envoie un lien par e-mail si `RESEND_API_KEY` et `MAIL_FROM` sont définis ; sinon le lien est écrit dans les journaux de l'API et le patron peut réinitialiser le mot de passe d'un vendeur.
- Les suppressions de clients ne sont pas gérées (hors périmètre).
- La vidéo d'une minute reste à enregistrer : le script détaillé est fourni dans
  [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md).

Version anglaise : [`README.en.md`](README.en.md).
