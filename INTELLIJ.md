# Démarrage avec IntelliJ IDEA / WebStorm

## Ouverture du projet

1. **File → Open…** → sélectionnez le dossier racine `GestionTontines/` (celui qui contient `backend/`, `frontend/`, `docker-compose.yml`)
2. Acceptez « Trust Project » à l'ouverture
3. À la première ouverture, IntelliJ détecte les `package.json` de `backend/` et `frontend/` et propose d'installer les dépendances — acceptez (ou faites-le manuellement depuis le terminal intégré : `cd backend ; npm.cmd install` puis pareil dans `frontend/`)

## Prérequis

- **Node.js ≥ 20** installé sur votre machine (`C:\Program Files\nodejs\`)
- **Docker Desktop** démarré (ou Postgres natif Windows si vous préférez — voir [README.md](README.md))
- (Optionnel mais pratique) plugin **Prisma ORM** depuis le marketplace pour la coloration syntaxique de `schema.prisma`

### Édition IntelliJ ?

| Édition | Plugin Node.js inclus ? | Quelles configs utiliser ? |
|---|:---:|---|
| IntelliJ IDEA **Ultimate** / **WebStorm** | ✓ inclus | Variante npm (recommandé) |
| IntelliJ IDEA **Community** | ✗ — à installer en option | Variante npm si plugin installé, sinon variante **shell** |

Pour installer le plugin Node.js (gratuit) : **Settings → Plugins → Marketplace → « Node.js » (JetBrains s.r.o.) → Install → Restart**.

## Configurations de run prêtes à l'emploi

Toutes les configurations apparaissent dans la liste déroulante en haut à droite (à côté du bouton ▶). **Deux variantes** sont fournies :

### Variante npm (nécessite le plugin Node.js)

| Configuration | Ce qu'elle fait |
|---|---|
| **GCT All** | Démarre backend + frontend en parallèle (compound) |
| **GCT Backend (dev)** | `npm run start:dev` dans `backend/` — hot-reload NestJS, http://localhost:3001 |
| **GCT Backend Debug** | Lance NestJS avec le debugger attaché — points d'arrêt actifs |
| **GCT Backend Build** | `npm run build` pour compiler vers `dist/` |
| **GCT Frontend (dev)** | `npm run dev` dans `frontend/` — Vite, http://localhost:5173 |
| **GCT Prisma Migrate** | `npm run prisma:migrate` |
| **GCT Seed** | `npm run seed` — recrée le groupe Démo et les utilisateurs de test |

### Variante shell (aucun plugin requis, marche sur Community out-of-the-box)

| Configuration | Équivalent |
|---|---|
| **GCT All — sh** | Compound : backend + frontend (shell) |
| **GCT Backend (dev) — sh** | `npm.cmd run start:dev` dans `backend/` via PowerShell |
| **GCT Frontend (dev) — sh** | `npm.cmd run dev` dans `frontend/` via PowerShell |
| **GCT Backend Build — sh** | `npm.cmd run build` |
| **GCT Prisma Migrate — sh** | `npm.cmd run prisma:migrate` |
| **GCT Seed — sh** | `npm.cmd run seed` |

> Sous-jacent : ces configs utilisent `powershell.exe -Command "npm.cmd ..."`. La sortie s'affiche dans le terminal d'IntelliJ. Pas de debugger backend intégré ; pour ça, soit installez le plugin Node.js, soit utilisez `node --inspect-brk dist/main.js` + **Run → Attach to Node.js/Chrome**.

### Commune aux deux variantes

| Configuration | Ce qu'elle fait |
|---|---|
| **GCT Docker Services** | `docker compose up -d` — démarre Postgres/Redis/MailHog |

## Workflow conseillé

1. **Une fois** au début :
   - Lancer **GCT Docker Services** (si vous ne lancez pas Docker dans un terminal externe)
   - Lancer **GCT Prisma Migrate** puis **GCT Seed**
2. **Au quotidien** :
   - Lancer **GCT All** (ou **GCT All — sh**) → backend + frontend sont up, hot-reload des deux côtés

## Installer les dépendances depuis IntelliJ

- **Avec plugin Node.js** : clic droit sur `backend/package.json` → **Show npm Scripts** → double-clic sur `install`. Idem pour `frontend/package.json`.
- **Sans plugin** : terminal intégré (`Alt+F12`) → `cd backend ; npm.cmd install` puis `cd ..\frontend ; npm.cmd install`

## Déboguer le backend NestJS

1. Sélectionner la configuration **GCT Backend Debug** (variante npm)
2. Cliquer sur l'icône 🐞 (Debug) au lieu de ▶
3. Poser des breakpoints dans `backend/src/**/*.ts`, ils sont touchés à chaque requête HTTP

> Sans plugin Node.js : modifier le `package.json` pour exposer `node --inspect=9229 dist/main.js`, puis créer une config **Attach to Node.js/Chrome** sur le port 9229.

## Déboguer le frontend React

1. Lancer **GCT Frontend (dev)**
2. Ouvrir Chrome avec l'extension **JetBrains IDE Support** (ou utiliser **Run → Attach to Node.js/Chrome**)
3. Alternative simple : `console.log` + DevTools de Chrome — Vite expose le source-mapping complet

## Claude Code dans IntelliJ

- **Plugin officiel** : Settings → Plugins → Marketplace → « Claude Code » (Anthropic) → Install → Restart. Ouvre un panneau de chat Claude intégré, voit/modifie les fichiers du projet.
- **Sans plugin** : terminal intégré (`Alt+F12`) → taper `claude` pour démarrer une session CLI dans la fenêtre IntelliJ.

## Outils IntelliJ utiles

- **Database tool window** (View → Tool Windows → Database) → ajouter une source PostgreSQL : `jdbc:postgresql://localhost:5432/gct` (user `gct` / pwd `gct_dev_password`) pour explorer la base graphiquement
- **HTTP Client** : créer un `.http` à côté des contrôleurs pour tester l'API directement depuis l'IDE (clic droit → New → HTTP Request)
- **TypeScript service** : actif par défaut, donne les erreurs de typage en live

## Points d'accès une fois tout démarré

| URL | Service |
|---|---|
| http://localhost:5173 | Frontend React |
| http://localhost:3001/api | Backend NestJS |
| http://localhost:3001/api/docs | Swagger UI |
| http://localhost:8025 | MailHog (e-mails capturés) |
