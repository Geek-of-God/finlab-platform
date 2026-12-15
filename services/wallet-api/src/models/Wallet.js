const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Model representing a user's digital wallet
const Wallet = sequelize.define(
  'Wallet',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true, // In Module A, each user has one primary wallet
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: 'XOF',
    },
    // DECIMAL(19, 4): exact PostgreSQL type (up to 15 digits before the decimal point and 4 after).
    // Sequelize returns this value as a string ("1000.0000") to preserve precision.
    balance: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: false,
      defaultValue: '0.0000',
    },
    status: {
      type: DataTypes.ENUM('active', 'frozen'),
      allowNull: false,
      defaultValue: 'active',
    },
  },
  {
    tableName: 'wallets',
    timestamps: true,
    underscored: true,
  }
);

module.exports = Wallet;