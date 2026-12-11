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

---

## 6. Architecture Authentification & Audit (Bloc 3)

* **Validation des entrées (`src/utils/validators.js`)**
  * Normalisation de l'email (`trim` + `toLowerCase`) et du nom.
  * Exigence de mot de passe : minimum 8 caractères avec au moins une lettre et un chiffre.

* **Service d'audit (`src/services/audit.service.js`)**
  * Centralise l'écriture dans `audit_logs` (`AUTH_REGISTER`, `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_REFRESH_REUSE_DETECTED`, `AUTH_LOGOUT`).
  * Accepte une `transaction` Sequelize optionnelle pour enregistrer l'audit de manière atomique avec l'opération métier.

* **Service Auth (`src/services/auth.service.js`)**
  * `register` : crée `User` + `Wallet` (solde initial `'0.0000'`, devise `'XOF'`) + `AuditLog` dans une **transaction SQL atomique** (tout ou rien).
  * `login` : message d'erreur unique `401 INVALID_CREDENTIALS` que l'email soit inconnu ou le mot de passe faux (protection anti-énumération).
  * `refresh` : rotation systématique du refresh token + détection de réutilisation (si un ancien refresh token déjà tourné est rejoué, la session complète est révoquée).
  * `logout` & `getProfile` : révocation immédiate du `refreshTokenHash` en base et lecture du profil + solde courant.

* **Middleware de protection (`src/middlewares/authenticate.js`)**
  * Vérifie le header `Authorization: Bearer <token>` avec `JWT_ACCESS_SECRET`.
  * Vérifie `payload.type === 'access'` (empêche d'utiliser un refresh token sur les routes protégées).
  * Distingue un token expiré (`TOKEN_EXPIRED`) d'un token invalide (`UNAUTHORIZED`).

* **Routes (`src/routes/auth.routes.js`)**
  * `POST /api/auth/register` (201), `POST /api/auth/login` (200), `POST /api/auth/refresh` (200), `POST /api/auth/logout` (200, protégée), `GET /api/auth/me` (200, protégée).

---

## 7. Choix techniques Auth & Sécurité (Bloc 3)

* **`bcryptjs`** *(écarté : `bcrypt` natif C++)*
  * Produit le même format de hash `$2a$/$2b$`, mais s'installe en pur JavaScript sans compilation `node-gyp` sur Windows Node 24 ni dans Docker Alpine.
* **`SHA-256` pour stocker le refresh token** *(écarté : `bcrypt` sur le JWT)*
  * `bcrypt` tronque les chaînes au-delà de 72 octets : deux JWT partageant le même début produiraient le même hash. Un JWT ayant déjà une forte entropie cryptographique, `SHA-256` est sûr et exact.
* **Deux secrets JWT séparés + rotation en base** *(écarté : token unique ou refresh stateless)*
  * `JWT_ACCESS_SECRET` (courte durée, 15 min) et `JWT_REFRESH_SECRET` (7 j) isolent les signatures, et le hash en base permet la révocation réelle au `/logout`.
* **Isolation des tests (`test/helpers/db.js` + `BCRYPT_ROUNDS=4` en test)** *(écarté : tests dépendants les uns des autres)*
  * `TRUNCATE ... RESTART IDENTITY CASCADE` entre chaque test garantit des tests indépendants, et le facteur bcrypt à 4 accélère les tests tout en gardant 10+ en dev/prod.

---

## 8. Retour d'expérience réel & Live Coding (Bloc 3)

* **Bug vécu — `SequelizeEagerLoadingError` sur l'alias `wallet`** : écrire `as: Wallet` sans guillemets passe la classe Sequelize (`class extends Model {}`) au lieu de la chaîne `'wallet'`. Toujours mettre les alias `as: '...'` entre guillemets.
* **Exemples de modifs rapides en entretien sur l'Auth** :
  * Changer la règle de complexité du mot de passe → `src/utils/validators.js` + `test/auth.test.js`.
  * Ajouter un champ renvoyé dans `/api/auth/me` → `sanitizeUser` / `sanitizeWallet` dans `src/services/auth.service.js` + `test/auth.test.js`.
  * Ajouter une action auditée → appel à `logAudit(...)` depuis `src/services/audit.service.js`.
* **Preuve vérifiée (Bloc 3)** : suite complète Auth + Health + Models + Money passée (`12 passing`).


5. 3 points à comprendre pour l'oral
Transaction atomique & Rollback : Un transfert touche deux comptes (débiter Alice, créditer Bob) et crée une ligne Transaction + un AuditLog. Tout est dans sequelize.transaction(...) : si une erreur survient à n'importe quelle étape (ou coupure réseau), PostgreSQL annule tout (rollback), empêchant qu'Alice soit débitée sans que Bob soit crédité.
Pourquoi verrouiller avec FOR UPDATE et trier les UUID par ordre croissant ? Sans verrou, deux transferts simultanés pourraient tous les deux lire solde = 1000 et passer (double dépense). LOCK.UPDATE bloque la ligne du wallet jusqu'à la fin de la transaction. Et trier les deux IDs avant de verrouiller évite l'interblocage (deadlock) quand Alice paie Bob au même instant où Bob paie Alice.
Comment fonctionne notre clé d'idempotence ? Si le réseau coupe et que le front ou un partenaire rejoue la requête avec la même Idempotency-Key, le serveur vérifie d'abord l'empreinte des paramètres (requestHash) : si tout correspond, il renvoie la transaction déjà créée (200 OK) sans redébiter ; si les paramètres changent, il refuse avec 409 Conflict. Même en cas de double-clic à la milliseconde, l'index unique PostgreSQL (initiated_by_user_id, idempotency_key) protège la base.
6. À noter dans docs/module-a-wallet/README-ORAL.md

Ajoute ces lignes dans ton fichier (sans tableau) :

Verrouillage pessimiste LOCK.UPDATE trié par UUID (écarté : verrou optimiste seul ou verrou non trié) : évite la double dépense en concurrence et élimine les deadlocks sur transferts croisés.
Idempotency-Key + requestHash + index unique PG (écarté : cache mémoire Map) : résiste aux redémarrages serveur, détecte les conflits de paramètres (409) et gère les arrivées simultanées (SequelizeUniqueConstraintError).
Piège Sequelize/PostgreSQL évité : ne jamais combiner include (jointure LEFT OUTER JOIN) et lock: t.LOCK.UPDATE, car PostgreSQL l'interdit.

# FinLab Platform

Plateforme Fintech orientée paiements, fiabilité transactionnelle et observabilité.

## Architecture
- `services/wallet-api` : API Wallet (Node.js / Express 5 / PostgreSQL / Sequelize)
- `apps/web` : Interface React + Vite *(à venir)*
