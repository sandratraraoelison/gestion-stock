# Vidéo de démonstration — 1 minute

Objectif : montrer une **vente hors ligne** puis sa **synchronisation**, dans un navigateur avec les
outils de développement ouverts.

Préparation :

1. Lancer la stack (`docker compose up -d --build`), ouvrir http://localhost:3000.
2. Cliquer sur **Tester sans compte** et attendre que le badge « À jour » soit vert.
3. Ouvrir la console développeur (F12) → onglet **Application** → **Service Workers** (facultatif)
   et onglet **Network**.
4. Préparer un autre appareil ou un second onglet connecté au **même compte** pour le conflit
   (facultatif, voir scène 5).

| Temps | Écran / action | Voix off (ou texte à l'écran) |
| --- | --- | --- |
| 0–5 s | Page de connexion, clic sur **Tester sans compte**. | « Duka, la gestion de boutique qui marche même sans réseau. » |
| 5–12 s | Tableau de bord : ventes du jour, crédits, stock bas, courbe 7 jours. | « Ventes, crédits, alertes de stock : tout est visible en un coup d'œil. » |
| 12–18 s | Onglet **Network** → passer en **Offline**. Le badge en haut passe à « Hors ligne ». | « Coupure de réseau. » |
| 18–30 s | **Nouvelle vente** : ajouter 2 produits au panier, choisir un client, mettre un montant partiel (bouton « Moitié »), valider. Le bandeau vert confirme et le badge indique « Hors ligne · 1 ». | « La vente est enregistrée sur l'appareil : stock, crédit client et ticket sont déjà à jour. » |
| 30–36 s | Ouvrir **Ventes** : la vente est marquée « En attente » / « Partielle ». | « Elle attend simplement son envoi. » |
| 36–44 s | Revenir en **Online** (ou réactiver le Wi-Fi). Le badge passe à « Synchronisation… » puis « À jour ». Ouvrir la vente : elle porte maintenant un numéro `V-…` et la facture PDF se télécharge. | « Le réseau revient : la vente part toute seule vers le serveur et reçoit sa facture. » |
| 44–54 s | **Conflit** : sur un second appareil connecté au même compte, modifier le même produit (ou vendre tout le stock). Hors ligne sur le premier appareil, modifier ce produit. Revenir en ligne → badge rouge « 1 conflit » → ouvrir le panneau **Synchronisation** → « Garder ma version » ou « Version du serveur ». | « En cas de modification concurrente, l'utilisateur choisit : sa version ou celle du serveur. » |
| 54–60 s | Plan final sur le tableau de bord + logo Duka. | « Duka : Next.js, NestJS, PostgreSQL. » |

Encadré final : URL de la démo, dépôt GitHub, « Tester sans compte ».

Conseils de tournage :

- Format 16:9 ou 9:16 (mobile), 1080p, 30 images/s.
- Zoomer sur le badge de synchronisation aux scènes 3, 5 et 7.
- Pour un conflit de stock : hors ligne, vendre une quantité supérieure au stock d'un produit, puis
  passer en ligne après avoir réduit le stock sur le second appareil. La vente passe en « Conflit ».
