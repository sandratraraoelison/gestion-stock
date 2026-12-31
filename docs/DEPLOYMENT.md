# Déploiement : Vercel (front) + Render (API) + Neon (PostgreSQL)

Architecture cible :

```
Navigateur ──► Vercel (Next.js, apps/web) ──► Render (NestJS Docker, apps/api) ──► Neon (PostgreSQL)
```

Le front est statique + fonctions Next.js sur Vercel. L'API tourne en continu sur Render (image Docker
du dépôt). La base est un PostgreSQL managé sur Neon.

## 1. Créer la base sur Neon

1. Sur https://neon.tech, créer un projet (région proche, par ex. `eu-central-1`).
2. Copier la **chaîne de connexion directe** (celle qui ne contient pas `-pooler`), par exemple :
   `postgresql://user:password@ep-xxx.eu-central-1.aws.neon.tech/duka?sslmode=require`
3. La garder pour l'étape Render sous le nom `DATABASE_URL`.

> Pas besoin de pooler : NestJS est un serveur unique avec le pool de connexions de Prisma.
> Les migrations passent aussi par cette URL directe.

## 2. Déployer l'API sur Render

1. Sur https://render.com : **New → Blueprint**, connecter le dépôt
   `sandratraraoelison/gestion-stock` (branche `main`).
2. Render lit `render.yaml` à la racine et propose le service `duka-api` (Docker, plan gratuit).
3. Renseigner les variables demandées :
   - `DATABASE_URL` : la chaîne Neon de l'étape 1.
   - `WEB_ORIGIN` : l'URL Vercel, par exemple `https://gestion-stock.vercel.app` (modifiable plus tard).
   - `JWT_SECRET` : généré automatiquement.
4. Déployer. Au démarrage, le conteneur exécute `npx prisma migrate deploy` puis lance l'API.
5. Vérifier : `https://<nom-du-service>.onrender.com/api/health` doit répondre `{"status":"ok"}`.

Note : avec le plan gratuit Render, le service s'endort après 15 min sans trafic. Le premier appel
suivant met environ 30 à 60 s à répondre (réveil). C'est acceptable pour une démo.

## 3. Déployer le front sur Vercel

1. Sur https://vercel.com : **Add New → Project**, importer le dépôt GitHub.
2. Réglages du projet :
   - **Root Directory** : `apps/web`
   - **Framework Preset** : Next.js
   - **Include source files outside of the Root Directory** : activé (nécessaire pour le monorepo).
   - Les commandes d'installation et de build sont déjà dans `apps/web/vercel.json`
     (`npm ci` à la racine, build de `@gestion/shared` puis du web).
3. Variables d'environnement (Production et Preview) :
   - `NEXT_PUBLIC_API_URL=https://<nom-du-service>.onrender.com/api`
   - Attention : cette variable est **inlinée au build**. Toute modification demande un redéploiement.
4. Déployer, puis ouvrir `https://<projet>.vercel.app` et cliquer sur **Tester sans compte**.

## 4. Autoriser le domaine Vercel dans l'API (CORS)

Dans Render → service `duka-api` → **Environment**, mettre à jour `WEB_ORIGIN` avec le ou les domaines
du front, séparés par des virgules :

```
WEB_ORIGIN=https://gestion-stock.vercel.app,https://gestion-stock-git-main-sandratraraoelison.vercel.app
```

Pour autoriser toutes les URL de prévisualisation Vercel, vous pouvez mettre `WEB_ORIGIN=*` pour une
démo. Render redéploie automatiquement après enregistrement.

## 5. Vérifications après déploiement

| Point | Comment vérifier |
| --- | --- |
| Santé API | `GET https://<api>.onrender.com/api/health` → `{"status":"ok"}` |
| Connexion démo | « Tester sans compte » sur l'URL Vercel → tableau de bord rempli |
| Hors ligne | DevTools → Network → Offline, vente, puis retour en ligne → vente `V-…` |
| Facture PDF | Ouvrir une vente synchronisée → « Facture PDF » |
| CORS | Aucune erreur rouge dans la console du navigateur lors d'une synchronisation |

## Dépannage

- **`Configuration property "prisma" is deprecated`** : simple avertissement Prisma 6, sans effet.
- **Erreur CORS** : `WEB_ORIGIN` ne correspond pas exactement au domaine appelant (schéma `https://`
  inclus, pas de `/` final). Pour toutes les URL de prévisualisation Vercel, ajoutez `*.vercel.app`
  (ou le suffixe de votre domaine) à la liste séparée par des virgules.
- **Premier chargement lent** : le plan gratuit Render s'endort après 15 min. Le front attend
  45 s ; le dépôt fournit `.github/workflows/keepalive.yml` (ping toutes les 10 min) pour le
  garder éveillé. Les boutiques de démonstration sont purgées automatiquement après 24 h.
- **Limitation de débit** : l'API limite à 300 requêtes/min par adresse IP, et 10/min sur
  connexion/inscription et 5/min sur « Tester sans compte ».
- **Le front appelle `localhost:4000`** : `NEXT_PUBLIC_API_URL` n'était pas définie au moment du build.
  Ajouter la variable puis redéployer (Redeploy sans cache).
- **Build Vercel : `@gestion/shared` introuvable** : l'option « Include source files outside of the Root
  Directory » doit être activée pour que `cd ../..` fonctionne.
- **Migrations** : elles s'appliquent seules au démarrage de l'API. Pour les lancer à la main :
  Render → service → **Shell** → `npx prisma migrate deploy`.
- **Seed de démonstration** (optionnel, pour un compte réel) : Render → **Shell** →
  `npx tsx prisma/seed.ts` (crée `patron@duka.mg` / `demo1234`).
