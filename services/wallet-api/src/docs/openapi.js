/**
 * Spécification OpenAPI 3.0.3 complète du service wallet-api.
 * Permet d'afficher la documentation interactive Swagger UI (/api-docs)
 * et d'exporter le contrat JSON (/api/openapi.json) pour Postman.
 */
const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'FinLab — Wallet API (Module A)',
    version: '1.0.0',
    description:
      'API de portefeuille numérique Fintech : authentification JWT, transactions SQL atomiques, clé d’idempotence, grand livre à double entrée et réconciliation.',
  },
  servers: [
    {
      url: '/',
      description: 'Serveur courant (local ou production)',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    parameters: {
      IdempotencyKeyHeader: {
        name: 'Idempotency-Key',
        in: 'header',
        required: true,
        description:
          'Clé unique fournie par le client (8 à 128 caractères) empêchant tout double paiement lors d’un rejeu réseau.',
        schema: { type: 'string', minLength: 8, maxLength: 128, example: 'tx-20261215-0001' },
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string', example: 'INSUFFICIENT_FUNDS' },
          message: { type: 'string', example: 'Solde insuffisant pour effectuer ce transfert.' },
        },
      },
      AmountInput: {
        type: 'object',
        required: ['amount'],
        properties: {
          amount: {
            oneOf: [{ type: 'string', example: '1500.50' }, { type: 'number', example: 1500.5 }],
          },
          description: { type: 'string', example: 'Recharge Mobile Money' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Système'],
        summary: 'Vérifie l’état de l’API et la connexion PostgreSQL',
        responses: {
          200: { description: 'API et base de données opérationnelles' },
          503: { description: 'Base de données inaccessible' },
        },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Authentification'],
        summary: 'Inscrit un utilisateur et crée son wallet à 0.0000',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['fullName', 'email', 'password'],
                properties: {
                  fullName: { type: 'string', example: 'Awa Koné' },
                  email: { type: 'string', format: 'email', example: 'awa@example.com' },
                  password: { type: 'string', example: 'Password123' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Compte et wallet créés, tokens retournés' },
          400: { description: 'Données invalides' },
          409: { description: 'Email déjà utilisé' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Authentification'],
        summary: 'Connecte un utilisateur et retourne accessToken + refreshToken',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'awa@example.com' },
                  password: { type: 'string', example: 'Password123' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Connexion réussie' },
          401: { description: 'Identifiants invalides' },
          429: { description: 'Trop de tentatives' },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Authentification'],
        summary: 'Renouvelle la paire de tokens avec rotation sécurisée',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Nouveaux tokens générés' },
          401: { description: 'Token invalide, expiré ou réutilisation détectée' },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        tags: ['Authentification'],
        summary: 'Révoque le refresh token actif en base',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Déconnexion effectuée' }, 401: { description: 'Non authentifié' } },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Authentification'],
        summary: 'Retourne le profil connecté et le solde courant de son wallet',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Profil et wallet' }, 401: { description: 'Non authentifié' } },
      },
    },
    '/api/wallet': {
      get: {
        tags: ['Wallet'],
        summary: 'Consulte le wallet de l’utilisateur connecté',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Détails du wallet' } },
      },
    },
    '/api/wallet/deposit': {
      post: {
        tags: ['Wallet'],
        summary: 'Crédite le wallet (atomique + double entrée + idempotence)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/IdempotencyKeyHeader' }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/AmountInput' } } },
        },
        responses: {
          201: { description: 'Dépôt effectué' },
          200: { description: 'Rejeu idempotent sans double crédit' },
          409: { description: 'Idempotency-Key réutilisée avec un montant différent' },
        },
      },
    },
    '/api/wallet/withdraw': {
      post: {
        tags: ['Wallet'],
        summary: 'Débite le wallet (vérification solde sous verrou SQL)',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/IdempotencyKeyHeader' }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/AmountInput' } } },
        },
        responses: {
          201: { description: 'Retrait effectué' },
          200: { description: 'Rejeu idempotent' },
          400: { description: 'Solde insuffisant ou montant invalide' },
        },
      },
    },
    '/api/wallet/transfer': {
      post: {
        tags: ['Wallet'],
        summary: 'Transfert atomique vers un autre utilisateur par email',
        security: [{ bearerAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/IdempotencyKeyHeader' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['recipientEmail', 'amount'],
                properties: {
                  recipientEmail: { type: 'string', format: 'email', example: 'bob@example.com' },
                  amount: { type: 'string', example: '500.00' },
                  description: { type: 'string', example: 'Remboursement' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Transfert effectué' },
          200: { description: 'Rejeu idempotent sans double débit' },
          400: { description: 'Solde insuffisant ou transfert vers soi-même' },
          404: { description: 'Destinataire introuvable' },
          409: { description: 'Conflit d’Idempotency-Key' },
        },
      },
    },
    '/api/wallet/transactions': {
      get: {
        tags: ['Wallet'],
        summary: 'Historique filtré et paginé des transactions',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['deposit', 'withdraw', 'transfer'] } },
          { name: 'direction', in: 'query', schema: { type: 'string', enum: ['in', 'out'] } },
        ],
        responses: { 200: { description: 'Liste paginée des transactions' } },
      },
    },
    '/api/wallet/ledger': {
      get: {
        tags: ['Wallet'],
        summary: 'Écritures comptables DEBIT / CREDIT du wallet',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Écritures paginées du grand livre' } },
      },
    },
    '/api/admin/reconciliation/run': {
      post: {
        tags: ['Admin'],
        summary: 'Déclenche la réconciliation soldes vs grand livre (rôle admin)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Rapport de réconciliation' }, 403: { description: 'Accès refusé' } },
      },
    },
    '/api/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'Consulte les journaux d’audit de sécurité (rôle admin)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Journaux paginés' }, 403: { description: 'Accès refusé' } },
      },
    },
  },
};

module.exports = openapiSpec;