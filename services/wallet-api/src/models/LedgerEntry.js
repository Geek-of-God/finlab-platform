const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Double-entry ledger:
// Each operation creates two balanced entries (1 DEBIT + 1 CREDIT of the same amount).
// Accounting rule: ledger entries are IMMUTABLE (append-only; never updated or deleted).
const LedgerEntry = sequelize.define(
  'LedgerEntry',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    transactionId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    // Null only for the system balancing account (SYSTEM_FLOAT)
    // during external deposits and withdrawals
    walletId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    accountCode: {
      type: DataTypes.ENUM('USER_WALLET', 'SYSTEM_FLOAT'),
      allowNull: false,
      defaultValue: 'USER_WALLET',
    },
    direction: {
      type: DataTypes.ENUM('DEBIT', 'CREDIT'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: false,
    },
    // Snapshot of the wallet balance immediately after this entry (audit and traceability)
    balanceAfter: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: true,
    },
  },
  {
    tableName: 'ledger_entries',
    timestamps: true,
    updatedAt: false, // No updated_at column: the ledger is append-only
    underscored: true,
    indexes: [
      { fields: ['wallet_id', 'created_at'] },
      { fields: ['transaction_id'] },
    ],
  }
);

module.exports = LedgerEntry;