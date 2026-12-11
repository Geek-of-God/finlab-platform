const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Grand livre comptable (Ledger) à double entrée :
// Chaque opération crée 2 lignes équilibrées (1 DEBIT + 1 CREDIT de même montant).
// Règle d'or comptable : une écriture de ledger est IMMUABLE (append-only, jamais modifiée ni supprimée).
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
    // Null uniquement pour le compte technique de contrepartie système (SYSTEM_FLOAT)
    // lors des dépôts/retraits externes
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
    // Instantané du solde du wallet juste après cette écriture (audit & traçabilité)
    balanceAfter: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: true,
    },
  },
  {
    tableName: 'ledger_entries',
    timestamps: true,
    updatedAt: false, // Pas de colonne updated_at : le ledger est en ajout seul (append-only)
    underscored: true,
    indexes: [
      { fields: ['wallet_id', 'created_at'] },
      { fields: ['transaction_id'] },
    ],
  }
);

module.exports = LedgerEntry;