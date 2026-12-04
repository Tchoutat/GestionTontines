# Déploiement gratuit : Firebase Hosting + Cloud Run + Neon

Architecture visée, pensée pour rester à 0 € à faible trafic :

| Composant | Service | Palier gratuit |
|---|---|---|
| Frontend (React/Vite) | Firebase Hosting | Gratuit (plan Spark) |
| Backend (NestJS) | Cloud Run | 180 000 vCPU-s, 360 000 GiB-s, 2M requêtes/mois gratuits |
| Base de données Postgres | [Neon](https://neon.tech) | 1 Go de stockage/projet, gratuit en continu, sans carte bancaire |
| Fichiers uploadés | Cloud Storage (= Firebase Storage) | 5 Go gratuits |
| Job planifié (retards) | Cloud Scheduler | 3 jobs gratuits par compte de facturation |
| E-mails transactionnels | Brevo (ou équivalent) | 300 e-mails/jour gratuits |

Le frontend et l'API sont servis sous le **même domaine** (celui de Firebase Hosting, qui proxyfie `/api/**` vers Cloud Run) : pas de souci de cookies cross-site, aucun changement de code nécessaire côté `sameSite`/CORS.

## Prérequis

- Un compte Google Cloud avec facturation activée (Cloud Run et Cloud SQL/Scheduler l'exigent, même pour rester dans les paliers gratuits).
- `gcloud` CLI installé et authentifié (`gcloud auth login`).
- `firebase` CLI installé (`npm install -g firebase-tools`) et authentifié (`firebase login`).
- Un compte [Neon](https://neon.tech) (gratuit, sans carte).

## 1. Base de données (Neon)

1. Créer un projet sur [neon.tech](https://neon.tech).
2. Sur le tableau de bord du projet, section **Connection Details** : Neon affiche **deux** connection strings (sélecteur Pooled / Direct) — récupérer les deux, elles ne servent pas au même usage :
   - **Pooled** (hostname avec `-pooler`) : à utiliser comme `DATABASE_URL` de l'app elle-même (Cloud Run) — c'est la bonne pour du trafic serverless/bursty.
   - **Direct** (hostname sans `-pooler`) : **obligatoire pour les migrations** (`prisma migrate deploy`). La connexion pooled passe par PgBouncer en mode transaction, qui ne supporte pas les opérations de session dont Prisma Migrate a besoin — l'utiliser ici casse les migrations de façon peu explicite (ex. `prepared statement "s0" already exists`).
3. Appliquer les migrations depuis votre poste (une seule fois, ou à chaque déploiement) — **avec la connection string Direct** :
   ```bash
   cd backend
   DATABASE_URL="<connection string Neon — DIRECT, sans -pooler>" npx prisma migrate deploy
   ```

## 2. Bucket de stockage (fichiers uploadés)

```bash
gcloud storage buckets create gs://<projet>-uploads --location=us-central1
```

## 3. Backend sur Cloud Run

Depuis `backend/` (le `Dockerfile` est déjà prêt) :

```bash
cd backend
gcloud run deploy gct-backend \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,STORAGE_DRIVER=gcs,STORAGE_GCS_BUCKET=<projet>-uploads \
  --set-env-vars DATABASE_URL="<connection string Neon — POOLED, avec -pooler>" \
  --set-env-vars JWT_ACCESS_SECRET="<secret aléatoire>",JWT_REFRESH_SECRET="<autre secret>" \
  --set-env-vars INTERNAL_JOBS_SECRET="<secret aléatoire>" \
  --set-env-vars FRONTEND_URL="https://<projet>.web.app"
```

`--allow-unauthenticated` est nécessaire : c'est Firebase Hosting (et les utilisateurs via leur navigateur) qui doivent pouvoir atteindre le service — l'authentification applicative reste gérée par le JWT de l'app, pas par IAM Cloud Run.

Notez l'URL du service renvoyée (`https://gct-backend-xxxx.a.run.app`) — elle ne sera pas appelée directement une fois Hosting branché, mais utile pour tester.

Voir [.env.production.example](backend/.env.production.example) pour la liste complète des variables.

## 4. Frontend + Firebase Hosting

```bash
cd frontend
# Important : ne PAS avoir de .env avec VITE_API_URL défini pour ce build —
# l'absence de cette variable fait appeler /api en relatif (voir .env.example),
# ce qui passe par le rewrite Hosting ci-dessous plutôt que vers localhost.
npm run build
```

À la racine du dépôt :
```bash
firebase use --add   # sélectionner le projet Firebase, ou éditer .firebaserc directement
```

Puis éditer [firebase.json](firebase.json) : remplacer `region` si vous avez déployé Cloud Run ailleurs qu'en `us-central1`, et vérifier que `serviceId` (`gct-backend`) correspond au nom donné à `gcloud run deploy`.

```bash
firebase deploy --only hosting
```

Le site est alors sur `https://<projet>.web.app`, avec `/api/**` transparent vers Cloud Run.

## 5. Job planifié (cotisations en retard)

Le `@Cron` intégré ([late-marking.service.ts](backend/src/contributions/late-marking.service.ts)) ne suffit pas sur Cloud Run : sans trafic, aucune instance ne tourne à l'heure dite. Cloud Scheduler appelle à la place un endpoint protégé par un secret partagé :

```bash
gcloud scheduler jobs create http gct-mark-lates \
  --location us-central1 \
  --schedule "0 1 * * *" \
  --uri "https://<projet>.web.app/api/internal/jobs/mark-lates" \
  --http-method POST \
  --headers "X-Internal-Job-Secret=<même valeur que INTERNAL_JOBS_SECRET>"
```

## 6. E-mails

MailHog n'existe qu'en dev. En production, pointer `MAIL_HOST`/`MAIL_USER`/`MAIL_PASSWORD` vers un relais SMTP gratuit (ex. [Brevo](https://www.brevo.com), 300 e-mails/jour) — aucun changement de code, `NotificationsService` utilise déjà `nodemailer` en SMTP générique.

## Limites à connaître

- **Neon** : 1 Go de stockage par projet sur le plan gratuit, la base se met en veille après 5 min d'inactivité (premier appel après veille un peu plus lent — négligeable pour une tontine à faible usage).
- **Cloud Run** : le palier gratuit est **par compte de facturation**, partagé avec tout autre service Cloud Run du même compte.
- **Cloud Scheduler** : 3 jobs gratuits par compte de facturation — n'en créez pas d'autres sur ce même compte sans vérifier que vous restez sous ce plafond.
- Au-delà de ces paliers, la facturation reprend normalement (voir [cloud.google.com/run/pricing](https://cloud.google.com/run/pricing) et [cloud.google.com/scheduler/pricing](https://cloud.google.com/scheduler/pricing)).
