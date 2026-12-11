const { sequelize } = require('../config/database');
const User = require('./User');
const Wallet = require('./Wallet');
const Transaction = require('./Transaction');
const LedgerEntry = require('./LedgerEntry');
const AuditLog = require('./AuditLog');


// --- Définition des relations (clés étrangères) ---

// 1 User <-> 1 Wallet
User.hasOne(Wallet, { foreignKey: 'userId', as: Wallet, onDelete: 'RESTRICT' });
Wallet.belongsTo(User, {foreignKey: 'userId', as: 'User'});

// 1 User -> N Transactions initiées
User.hasMany(Transaction, { foreignKey: 'initiatedByUserId', as: 'transactions' });
Transaction.belongsTo(User, { foreignKey: 'initiatedByUserId', as: 'initiator' });

// Relations source et destination entre Wallet et Transaction
Wallet.hasMany(Transaction, { foreignKey: 'sourceWalletId', as: 'outgoingTransactions' });
Wallet.hasMany(Transaction, { foreignKey: 'destinationWalletId', as: 'incomingTransactions' });
Transaction.belongsTo(Wallet, { foreignKey: 'sourceWalletId', as: 'sourceWallet' });
Transaction.belongsTo(Wallet, { foreignKey: 'destinationWalletId', as: 'destinationWallet' });

// 1 Transaction -> N écritures comptables (toujours 2 en double entrée : 1 DEBIT + 1 CREDIT)
Transaction.hasMany(LedgerEntry, { foreignKey: 'transactionId', as: 'ledgerEntries' });
LedgerEntry.belongsTo(Transaction, { foreignKey: 'transactionId', as: 'transaction' });

// 1 Wallet -> N écritures comptables
Wallet.hasMany(LedgerEntry, { foreignKey: 'walletId', as: 'ledgerEntries' });
LedgerEntry.belongsTo(Wallet, { foreignKey: 'walletId', as: 'wallet' });

// 1 User -> N logs d'audit
User.hasMany(AuditLog, { foreignKey: 'userId', as: 'auditLogs' });
AuditLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

module.exports = {
  sequelize,
  User,
  Wallet,
  Transaction,
  LedgerEntry,
  AuditLog,
};