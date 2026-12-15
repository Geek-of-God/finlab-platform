const { sequelize } = require('../config/database');
const User = require('./User');
const Wallet = require('./Wallet');
const Transaction = require('./Transaction');
const LedgerEntry = require('./LedgerEntry');
const AuditLog = require('./AuditLog');

// 1 User <-> 1 Wallet
User.hasOne(Wallet, { foreignKey: 'userId', as: 'wallet', onDelete: 'RESTRICT' });
Wallet.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// 1 User -> N Initiated Transactions
User.hasMany(Transaction, { foreignKey: 'initiatedByUserId', as: 'transactions' });
Transaction.belongsTo(User, { foreignKey: 'initiatedByUserId', as: 'initiator' });

// Source and destination relationships between Wallet and Transaction
Wallet.hasMany(Transaction, { foreignKey: 'sourceWalletId', as: 'outgoingTransactions' });
Wallet.hasMany(Transaction, { foreignKey: 'destinationWalletId', as: 'incomingTransactions' });
Transaction.belongsTo(Wallet, { foreignKey: 'sourceWalletId', as: 'sourceWallet' });
Transaction.belongsTo(Wallet, { foreignKey: 'destinationWalletId', as: 'destinationWallet' });

// 1 Transaction -> N Ledger Entries
Transaction.hasMany(LedgerEntry, { foreignKey: 'transactionId', as: 'ledgerEntries' });
LedgerEntry.belongsTo(Transaction, { foreignKey: 'transactionId', as: 'transaction' });

// 1 Wallet -> N Ledger Entries
Wallet.hasMany(LedgerEntry, { foreignKey: 'walletId', as: 'ledgerEntries' });
LedgerEntry.belongsTo(Wallet, { foreignKey: 'walletId', as: 'wallet' });

// 1 User -> N Audit Logs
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