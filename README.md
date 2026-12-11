# FinLab Platform

Plateforme Fintech pédagogique orientée paiements, fiabilité transactionnelle et observabilité.

## Architecture (en cours)
- `services/wallet-api` : API Wallet (Node.js / Express 5 / PostgreSQL / Sequelize) — *en cours*
- `apps/web` : Interface React + Vite — *à venir*
- `docs/` : Schémas et préparation orale (`README-ORAL.md`)

# README-ORAL — Module A : Wallet numérique (`wallet-api`)

> Document vivant mis à jour à la fin de chaque bloc pour préparer les entretiens techniques et les exercices de modification en direct.

---

## 1. Carte mentale du projet (Blocs 1 & 2)

* **Infrastructure Docker (`docker-compose.yml` + `infra/postgres/init.sql`)**
  * PostgreSQL 16 Alpine exposé sur le port `5433` (évite tout conflit avec un PostgreSQL local sur `5432`).
  * Deux bases isolées créées dès l'initialisation : `finlab_wallet` (dev) et `finlab_wallet_test` (tests automatisés).
  * `healthcheck` Docker via `pg_isready` et volume persistant `finlab_pgdata`.

* **Configuration & Connexion BDD (`src/config/env.js`, `src/config/database.js`)**
  * Validation *fail-fast* des variables d'environnement requises au démarrage.
  * Bascule automatique entre `DATABASE_URL` et `TEST_DATABASE_URL` selon `NODE_ENV`.
  * Pool de connexions Sequelize unique (`max: 10`), logs SQL actifs en dev et coupés en test.

* **Serveur HTTP & Gestion des erreurs (`src/app.js`, `src/server.js`)**
  * Séparation stricte entre `app.js` (configuration Express + routes) et `server.js` (écoute réseau) pour permettre les tests Supertest sans ouvrir de port TCP.
  * Express 5 : limite JSON à `100kb`, middleware 404 sans `*`, gestionnaire d'erreurs global à 4 paramètres `(err, req, res, next)` capturant nativement les erreurs `async/await`.
  * *Graceful shutdown* sur `SIGINT` et `SIGTERM` : ferme d'abord les requêtes HTTP en cours puis le pool PostgreSQL.

* **Sonde de santé (`src/routes/health.routes.js`)**
  * `GET /health` exécute `sequelize.authenticate()` et retourne `200` (`connected`) ou `503` (`disconnected`) sans jamais exposer la chaîne de connexion au client.

* **Précision financière & Erreurs métier (`src/utils/money.js`, `src/utils/AppError.js`)**
  * Calculs monétaires avec `decimal.js` (`precision: 20`, `ROUND_HALF_UP`), jamais de nombres flottants JS.
  * Rejet strict des montants `<= 0`, non finis ou à plus de 2 décimales via `AppError(message, statusCode, code)`.

* **Modèles de données (`src/models/*.js`, `src/models/index.js`)**
  * 5 tables avec clés primaires UUID v4 et colonnes `snake_case` (`underscored: true`) : `users`, `wallets`, `transactions`, `ledger_entries`, `audit_logs`.
  * Montants stockés en `DECIMAL(19, 4)` (exact en base, retournés en `string` par Sequelize).
  * `LedgerEntry` et `AuditLog` configurés en ajout seul (`updatedAt: false`) pour l'immuabilité comptable et d'audit.
  * Index unique partiel PostgreSQL sur `(initiated_by_user_id, idempotency_key)` (où `idempotency_key IS NOT NULL`).

* **Tests portables Windows / Linux CI (`.mocharc.json`, `test/setup.js`, `test/*.test.js`)**
  * `NODE_ENV=test` défini en JS dans `test/setup.js` (évite la syntaxe `NODE_ENV=test` incompatible avec PowerShell).
  * Fermeture globale du pool Sequelize dans `mochaHooks.afterAll`.
  * Assertions natives `node:assert/strict` + Supertest (ne jamais importer `node:test` dans Mocha).

---

## 2. Choix techniques & alternatives écartées

* **`package.json` indépendant par service** *(écarté : `npm workspaces`)*
  * Builds Docker et déploiements Render/Vercel indépendants sans conflit de dépendances.
* **Séparation `app.js` / `server.js`** *(écarté : tout dans `index.js`)*
  * Permet à Supertest de tester l'application Express en mémoire sans conflit de port.
* **Deux bases `finlab_wallet` / `finlab_wallet_test`** *(écarté : base unique partagée)*
  * Empêche les tests automatisés d'écraser les données de développement.
* **`DECIMAL(19, 4)` + `decimal.js`** *(écarté : `FLOAT` / `DOUBLE` / `Number`)*
  * Élimine les erreurs binaires IEEE 754 (`0.1 + 0.2 !== 0.3`) ; précision exacte au centime.
* **Index unique partiel `(initiated_by_user_id, idempotency_key)`** *(écarté : vérification uniquement en mémoire JS)*
  * Protège contre les doubles paiements même si deux requêtes identiques arrivent à la même milliseconde.

---

## 3. Retours d'expérience réels (débogage vécu)

* **Conflit de port `5432` sous Windows** : le message d'authentification PostgreSQL en français prouvait que Node touchait un PostgreSQL Windows local plutôt que le conteneur Alpine (`en_US.utf8`). Résolu en exposant Docker sur `5433:5432`.
* **Piège `typeof Decimal === 'object'`** : nos tests unitaires `money.test.js` ont détecté que `toDecimal()` rejetait les objets `Decimal` renvoyés par `money.add()`. Corrigé avec `Decimal.isDecimal(value)`.
* **Mélange `node:test` et Mocha** : importer `describe`/`it` depuis `node:test` fausse les compteurs Mocha (`0 passing`) ; Mocha fournit ces fonctions globalement.

---

## 4. Réflexes pour une modification en temps réel (Live Coding)

1. **Localiser** tout de suite le bon dossier (`config/`, `utils/`, `models/`, `routes/`, `services/`, `test/`).
2. **Réutiliser** `money.js` pour tout calcul/comparaison de montant et `AppError` pour les erreurs HTTP.
3. **Tester** en ajoutant ou adaptant au moins un test dans `test/` puis lancer `npm test`.
4. **Vérifier** le changement avec `git diff` avant de conclure.

Exemples d'exercices rapides :
* Ajouter un montant minimum ou maximum → `src/utils/money.js` (`parsePositiveAmount`) + `test/money.test.js`.
* Ajouter un champ sur un utilisateur ou un wallet → `src/models/User.js` ou `Wallet.js` + `test/models.test.js` + `npm run db:sync`.
* Ajouter une info dans `/health` → `src/routes/health.routes.js` + `test/health.test.js`.

---

## 5. Preuves vérifiées (à compléter au fur et à mesure)

* **Bloc 1** : conteneur `finlab-postgres` démarré (`healthy`), 2 bases créées, suite `health` passée (`2 passing`).
* **Bloc 2** : 5 tables vérifiées dans `finlab_wallet` via `\dt` ; tests `money.js` + `models` : `[coller ici le résultat exact de npm test]`.


