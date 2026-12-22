# FinLab Platform

Plateforme fintech orientée gestion de portefeuilles, opérations financières et fiabilité transactionnelle.

Le dépôt regroupe une API Wallet et son interface web. Le front-end communique avec l’API via HTTP et utilise `VITE_API_URL` pour configurer son adresse.

## Déploiements

- **Application Web (React + Vite)** : [https://web-tau-ten-25.vercel.app](https://web-tau-ten-25.vercel.app)
- **Documentation API (Swagger UI)** : [https://finlab-wallet-api.onrender.com/api-docs](https://finlab-wallet-api.onrender.com/api-docs)
- **Sonde de santé** : [https://finlab-wallet-api.onrender.com/health](https://finlab-wallet-api.onrender.com/health)

## Ce que propose le projet

- **Une API Wallet** construite avec Node.js, Express 5, PostgreSQL et Sequelize.
- **Une authentification** avec inscription, connexion, renouvellement des jetons et déconnexion.
- **Des opérations de portefeuille** : dépôts, retraits et transferts.
- **Un historique des transactions** avec filtres et pagination.
- **Une protection contre les doublons** pour les opérations financières grâce à une clé `Idempotency-Key`.
- **Une interface web React** en cours de développement avec Vite.

## Démarrer

### Prérequis

- Node.js et npm
- PostgreSQL configuré pour l’API

### Lancer l’API

Installer les dépendances et démarrer l’API depuis la racine du dépôt :

```powershell
npm --prefix services/wallet-api install
npm run dev:api
```

Configurez les variables d’environnement nécessaires à l’API avant de la démarrer.

### Lancer l’interface web

Installer les dépendances du front-end :

```powershell
npm --prefix apps/web install
```

Copier le fichier d’exemple de configuration dans PowerShell :

```powershell
Copy-Item apps/web/.env.example apps/web/.env
```

La configuration par défaut utilise `http://localhost:4000` :

```env
VITE_API_URL=http://localhost:4000
```

Puis démarrer le serveur de développement depuis la racine :

```powershell
npm run dev
```

Vite affiche l’adresse locale à ouvrir dans le navigateur, généralement `http://localhost:5173`.

## API Wallet

Base URL par défaut : `http://localhost:4000`

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Créer un compte et un portefeuille |
| `POST` | `/api/auth/login` | Se connecter |
| `POST` | `/api/auth/refresh` | Renouveler les jetons d’accès |
| `POST` | `/api/auth/logout` | Se déconnecter |
| `GET` | `/api/auth/me` | Obtenir le profil et le portefeuille courant |
| `GET` | `/api/wallet` | Obtenir le portefeuille courant |
| `POST` | `/api/wallet/deposit` | Effectuer un dépôt |
| `POST` | `/api/wallet/withdraw` | Effectuer un retrait |
| `POST` | `/api/wallet/transfer` | Transférer des fonds |
| `GET` | `/api/wallet/transactions` | Consulter l’historique des transactions |

Les opérations de dépôt, retrait et transfert requièrent une clé `Idempotency-Key`. Les routes protégées requièrent un jeton d’accès Bearer.

## Scripts

Commande | Rôle
--- | ---
`npm run dev` | Démarrer le front-end Vite depuis la racine
`npm run build` | Construire le front-end pour la production
`npm run dev:api` | Démarrer l’API en mode développement
`npm run test:api` | Exécuter les tests de l’API

Les scripts propres à l’API sont également disponibles dans `services/wallet-api/package.json`.

## Structure

```text
finlab-platform/
├── apps/
│   └── web/                 # Interface React + Vite
│       ├── src/
│       │   └── styles/      # Styles CSS de l’application
│       └── .env.example     # Exemple de configuration du front-end
├── services/
│   └── wallet-api/          # API Node.js / Express / PostgreSQL
├── docs/                    # Documentation et schémas
├── infra/                   # Configuration d’infrastructure
├── docker-compose.yml
└── package.json             # Scripts pratiques à la racine
```

## Stack

- **Front-end** : React, JavaScript, Vite, React Router, Axios, CSS
- **Back-end** : Node.js, Express 5, PostgreSQL, Sequelize
- **Qualité des opérations** : clés d’idempotence pour les opérations financières

## État du projet

L’API Wallet est en place. L’interface web est en cours de construction : son initialisation Vite et son style de base sont configurés, et les pages fonctionnelles sont à compléter.