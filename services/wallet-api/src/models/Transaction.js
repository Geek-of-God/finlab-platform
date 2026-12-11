const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/database');

// Modèle représentant une intention de mouvement financier (dépôt, retrait ou transfert)
const Transaction = sequelize.define(
  'Transaction',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Référence métier unique lisible (ex: TXN-20261211-XXXX)
    reference: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    type: {
      type: DataTypes.ENUM('deposit', 'withdraw', 'transfer'),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'completed', 'failed'),
      allowNull: false,
      defaultValue: 'completed',
    },
    amount: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: 'XOF',
    },
    // Null dans le cas d'un dépôt (argent entrant depuis l'extérieur)
    sourceWalletId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    // Null dans le cas d'un retrait (argent sortant vers l'extérieur)
    destinationWalletId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    // Clé d'idempotence fournie par le client (header Idempotency-Key) pour empêcher les doubles paiements
    idempotencyKey: {
      type: DataTypes.STRING(128),
      allowNull: true,
    },
    initiatedByUserId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    tableName: 'transactions',
    timestamps: true,
    underscored: true,
    indexes: [
      // Index unique partiel PostgreSQL : garantit qu'un même utilisateur ne peut JAMAIS
      // créer deux transactions avec la même Idempotency-Key, même en cas de requêtes simultanées.
      {
        unique: true,
        fields: ['initiated_by_user_id', 'idempotency_key'],
        where: {
          idempotency_key: { [Op.ne]: null },
        },
      },
      {
        fields: ['source_wallet_id', 'created_at'],
      },
      {
        fields: ['destination_wallet_id', 'created_at'],
      },
    ],
  }
);

module.exports = Transaction;