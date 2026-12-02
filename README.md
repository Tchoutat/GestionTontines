# GCT — Gestion de Comptes de Tontine

Application web de gestion de tontines rotatives, basée sur la spécification fonctionnelle v1.0.

Ce dépôt contient le MVP (Phases 1 et 2 de la spec) : authentification MFA, gestion des groupes rotatifs, membres, cotisations, tirage au sort auditable, distributions, notifications e-mail et tableaux de bord.

## Architecture

```
GestionTontines/
├── backend/        # NestJS 10 + Prisma + PostgreSQL
├── frontend/       # React 18 + Vite + TypeScript + Tailwind
└── docker-compose.yml
```

## Prérequis

- Node.js ≥ 20
- npm ≥ 10
- Docker Desktop (pour Postgres, Redis, MailHog)

## Démarrage

```bash
# 1. Services de dev
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env
npm install
npm run prisma:migrate
npm run seed
npm run start:dev   # http://localhost:3001 — Swagger: /api/docs

# 3. Frontend (dans un autre terminal)
cd frontend
cp .env.example .env
npm install
npm run dev         # http://localhost:5173
```

MailHog pour consulter les e-mails : http://localhost:8025

> **Base de données** : PostgreSQL natif (Windows service) sur le port **5432**, base et utilisateur `gct`. Pour recréer la base sur une autre machine, exécutez avec `psql -U postgres` :
> ```sql
> CREATE USER gct WITH PASSWORD 'gct_dev_password';
> CREATE DATABASE gct OWNER gct;
> GRANT ALL PRIVILEGES ON DATABASE gct TO gct;
> ```
> Puis `cd backend && npm run prisma:migrate && npm run seed`.
>
> Le service `postgres` du `docker-compose.yml` n'est plus requis ; il reste disponible si vous préférez tout containeriser (changez alors `DATABASE_URL` pour pointer sur le port 5433).

## Comptes de démonstration (seed)

| Rôle | Email | Mot de passe |
|---|---|---|
| Super Admin | admin@gct.local | Admin123! |
| Organisateur | organisateur@gct.local | Orga123! |
| Trésorier | tresorier@gct.local | Treso123! |
| Membre 1 | membre1@gct.local | Membre123! |
| Membre 2 | membre2@gct.local | Membre123! |
| Membre 3 | membre3@gct.local | Membre123! |

## Scénario de démo

1. Se connecter en tant qu'organisateur, activer la MFA sur `/me`.
2. Créer un groupe rotatif (5 membres, 100 EUR mensuel, 5 cycles).
3. Inviter 4 e-mails depuis la page membres — consulter MailHog.
4. Saisir manuellement les cotisations du cycle 1.
5. Lancer le tirage au sort — l'ordre devient visible.
6. Distribuer la cagnotte — notification envoyée à tous les membres.

## Tests

```bash
cd backend && npm run test && npm run test:e2e
cd frontend && npm run test
```

## Hors scope MVP

Capital fixe, prêts internes, fonds de solidarité, paiements Mobile Money réels, SMS/push réels, exports PDF/Excel avancés et application mobile native sont réservés aux phases suivantes.
