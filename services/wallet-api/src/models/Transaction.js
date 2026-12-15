const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/database');

// Model representing a financial movement request (deposit, withdrawal, or transfer)
const Transaction = sequelize.define(
  'Transaction',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Human-readable unique business reference (e.g., TXN-20261211-XXXX)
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
    // Null for deposits (money entering from outside)
    sourceWalletId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    // Null for withdrawals (money leaving the system)
    destinationWalletId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    // Idempotency key supplied by the client (Idempotency-Key header) to prevent duplicate payments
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
      // PostgreSQL partial unique index: ensures that a user can NEVER create two transactions
      // with the same Idempotency-Key, even for concurrent requests.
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