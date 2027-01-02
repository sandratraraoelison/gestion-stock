# Architecture et choix techniques

## Vue d'ensemble

Duka est un monorepo npm organisé autour de trois paquets :

- `packages/shared` : types DTO, types des opérations de synchronisation et **règles métier pures**
  (`planSale`, `planPayment`, `computeSaleStatus`). Le même code calcule une vente côté caisse
  (hors ligne) et côté serveur (source de vérité).
- `apps/api` : API NestJS + Prisma + PostgreSQL. Chaque écriture métier passe par un « cœur »
  (`SalesCore`, `InventoryCore`, `CustomersCore`) réutilisé par l'API REST et par la synchronisation.
- `apps/web` : PWA Next.js. L'interface ne parle jamais directement à l'API pour les données : elle
  lit et écrit dans IndexedDB via `lib/offline/repository.ts`. Seuls l'authentification, la
  synchronisation et le téléchargement des factures appellent le réseau.

## Modèle de données

```mermaid
erDiagram
    Shop ||--o{ User : emploie
    Shop ||--o{ Product : vend
    Shop ||--o{ Customer : possede
    Shop ||--o{ Sale : enregistre
    Shop ||--o{ Payment : encaisse
    Shop ||--o{ StockMovement : trace
    Customer ||--o{ Sale : passe
    Customer ||--o{ Payment : regle
    User ||--o{ Sale : realise
    Sale ||--|{ SaleItem : contient
    Sale ||--o{ Payment : recoit
    Product ||--o{ SaleItem : reference
    Product ||--o{ StockMovement : subit

    Shop { string id string name }
    User { string id string shopId string email enum role }
    Product { string id string shopId string sku int price int stockQty int lowStockThreshold int version datetime deletedAt }
    Customer { string id string shopId string name int creditBalance }
    Sale { string id string shopId string number int total int paidAmount enum status datetime createdAt }
    SaleItem { string id string saleId string productId string productName int quantity int unitPrice int lineTotal }
    Payment { string id string shopId string saleId int amount enum method datetime createdAt }
    StockMovement { string id string shopId string productId enum type int quantity string reason }
    Counter { string name int value }
```

Points clés :

- **Montants en entiers** (Ariary, sans centimes) : aucune erreur d'arrondi.
- **Stock dénormalisé** (`Product.stockQty`) pour des lectures rapides, **toujours** mis à jour par
  des requêtes conditionnelles (`updateMany` avec `stockQty >= quantité`) dans la même transaction
  que la vente et ses mouvements. Les mouvements restent la trace d'audit.
- **Crédit client dénormalisé** (`Customer.creditBalance`) mis à jour dans la même transaction que la
  vente à crédit ou le paiement.
- **Suppression logique** des produits (`deletedAt`) : les ventes passées gardent leur référence et
  le pull de synchronisation peut propager la suppression.
- **Version optimiste** sur `Product.version`, incrémentée à chaque modification (vente, édition,
  suppression, ajustement). C'est la base de la détection de conflits.
- **Numérotation** séquentielle par boutique via la table `Counter` incrémentée dans la transaction
  de vente (`V-00001`).
- **Multi-boutique** : toutes les requêtes sont filtrées par `shopId` extrait du jeton JWT. Le bouton
  « Tester sans compte » crée une boutique isolée, donc deux visiteurs ne se marchent jamais dessus.

## Cycle d'une vente

```mermaid
sequenceDiagram
    participant C as Caisse (navigateur)
    participant IDB as IndexedDB
    participant S as SyncService
    participant T as Transaction PostgreSQL

    C->>IDB: createSaleLocal (vente + outbox)
    Note over C,IDB: affichage immédiat, stock effectif recalculé
    C->>S: POST /api/sync { operations: [sale.create], since }
    S->>T: createSaleCore (une transaction)
    T->>T: vérifie client, calcule planSale, stock conditionnel
    T->>T: crée vente + lignes + paiement + crédit + mouvements + n° séquence
    T-->>S: vente avec numéro V-00001
    S-->>C: { results: [applied], changes: { sales, products, customers } }
    C->>IDB: supprime l'opération, fusionne les changements
```

Si le stock a changé entre-temps, la requête conditionnelle ne met à jour aucune ligne :
`DomainError(409, 'insufficient_stock')` annule la transaction et devient un résultat `conflict`
pour le client. La vente locale n'est pas perdue : elle attend une décision du commerçant.

## Protocole de synchronisation

### Requête

```json
POST /api/sync
{
  "since": "2026-12-31T09:00:00.000Z",
  "operations": [
    { "id": "…", "type": "sale.create", "createdAt": "…", "payload": { "sale": { "…": "…" } } }
  ]
}
```

Types d'opérations : `sale.create`, `payment.create`, `product.create`, `product.update`,
`product.delete`, `stock.adjust`, `customer.create`, `customer.update`.

Chaque opération est validée (`sync.validation.ts`) avant d'atteindre la base : champs autorisés,
bornes des entiers, dates, mode de paiement, taille des textes. Une opération invalide reçoit
`rejected` avec un message, sans bloquer les autres.

### Réponse

```json
{
  "results": [
    { "operationId": "…", "type": "sale.create", "status": "conflict",
      "error": { "code": "insufficient_stock", "message": "…", "data": { "productId": "…" } } }
  ],
  "changes": {
    "serverTime": "2026-12-31T09:00:03.120Z",
    "products": [], "customers": [], "sales": []
  }
}
```

- `serverTime` est pris **après** le push : la prochaine synchronisation ne manque aucune écriture
  concurrente.
- `changes` contient les entités dont `updatedAt > since` (ou tout si `since` est `null`).
- Côté client (`applySyncResults`), les opérations `applied` et `duplicate` quittent la file, les
  autres restent en statut `conflict`. Les changements serveur sont fusionnés **sauf** pour les
  entités qui ont encore une opération locale active (ensemble calculé par `idsWithPendingOps`).

### Idempotence

Les identifiants (vente, paiement, produit, client, mouvement) sont générés par le client. Une
opération renvoyée après une coupure réseau est reconnue : le serveur répond `duplicate` sans rien
recréer. Aucun doublon de vente ni double décrément de stock n'est possible.

### Stock et crédit effectifs côté client

Le stock stocké dans IndexedDB est le dernier état connu du serveur. L'affichage ajoute les effets
de la file d'attente (`effectiveStock`, `effectiveCredit` dans `lib/offline/overlay.ts`) :

- vente en attente ou en conflit : `- quantité` par article ;
- ajustement en attente ou en conflit : `+ delta` ;
- vente à crédit en attente : `+ (total - payé)` sur le crédit du client ;
- paiement en attente : `- montant` sur le crédit du client.

Quand une opération est appliquée, elle quitte la file et le pull fournit l'état serveur qui inclut
déjà son effet : la valeur affichée ne bouge pas. Quand un conflit est annulé, l'opération quitte la
file et son effet disparaît : le stock revient tout seul.

## Matrice des conflits

| Code | Déclencheur | Statut HTTP (REST) | Résolution UI |
| --- | --- | --- | --- |
| `insufficient_stock` | Vente ou sortie qui rend le stock négatif | 409 | Réessayer / Annuler la vente |
| `stale_version` | `product.update` avec une `baseVersion` dépassée ; le serveur renvoie `serverValue` | 409 | Garder ma version / Version du serveur |
| `overpayment` | Paiement supérieur au reste à payer | 409 | Réessayer / Abandonner |
| `sku_taken` | Code produit déjà utilisé dans la boutique | 409 | Abandonner |
| `customer_required` | Vente à crédit sans client | 400 | Abandonner (règle : crédit = client identifié) |
| `product_not_found`, `sale_not_found`… | Entité supprimée ou inconnue | 404 | Abandonner |
| `invalid_*` | Données invalides | 400 | Abandonner |

## Choix côté web

- **Pas de state manager lourd** : `useLiveQuery` relit IndexedDB à chaque changement local ou
  synchronisation (événement interne `emitLocalChange`). Simple, cohérent, hors ligne par nature.
- **Composants factorisés** : primitives UI (`Button`, `Input`, `Select`, `Modal`, `Badge`, `Card`,
  `StatCard`, `EmptyState`, `Alert`) et composants métier réutilisables (`ProductFormModal`,
  `StockAdjustModal`, `PaymentModal`, `CustomerFormModal`, `SyncBadge`, `SyncPanel`, `AppShell`).
- **Rôles** : la navigation est la même, mais les actions patron (produit, stock) sont masquées
  pour un vendeur — et refusées par l'API (`@Roles('OWNER')`, 403).
- **PWA** : manifest, icônes générées, service worker qui met en cache la coquille et les
  ressources statiques (jamais les appels API). IndexedDB garde les données.
- **Tableau de bord local** : `computeDashboardSummary` est une fonction pure testée, utilisée pour
  rester disponible hors ligne. L'API expose le même calcul (`DashboardService`) pour d'éventuels
  consommateurs externes.

## Sécurité

- Mots de passe hachés avec BCrypt (coût 10), jetons JWT signés (7 jours, `JWT_SECRET`).
- Session dans un cookie httpOnly `duka_session` (repli en en-tête Authorization pour les
  navigateurs qui bloquent le cookie entre deux domaines). Le cookie est SameSite=None/Secure
  en production et SameSite=Lax en local.
- Révocation immédiate : `tokenVersion` sur `User`, incrémenté lors d'un changement de mot de
  passe, d'une réinitialisation, d'une désactivation et d'une réinitialisation patron. Le garde
  JWT compare la version du jeton à celle de la base.
- Confirmation de l'adresse e-mail par lien (24 h) quand le service d'e-mail (Resend) est configuré.
- Toutes les requêtes sont limitées à la boutique du jeton ; aucun identifiant fourni par le client
  n'est utilisé sans vérifier `shopId`.
- Validation `class-validator` sur les DTO REST (`whitelist: true`) et validation manuelle
  exhaustive des opérations de synchronisation.
- CORS restreint aux origines configurées (`WEB_ORIGIN`), méthodes dont PUT.
- Limitation de débit globale (300 req/min/IP) et routes sensibles plus strictes (connexion,
  démo, inscription, mot de passe oublié, confirmation d'e-mail).
- Corps JSON limité à 1 Mo par défaut, 12 Mo pour l'import CSV, 25 Mo pour la restauration.
- Limite de 200 opérations par lot de synchronisation.
