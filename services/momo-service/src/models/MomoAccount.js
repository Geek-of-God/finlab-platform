const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ALLOWED_OPERATORS = ['ORANGE_MONEY', 'MTN_MOMO', 'WAVE'];

const MomoAccount = sequelize.define(
  'MomoAccount',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Stored as STRING to avoid tight coupling with the wallet-api ID format
    userId: {
      type: DataTypes.STRING(64),
      allowNull: false,
      field: 'user_id',
    },
    operator: {
      type: DataTypes.STRING(32),
      allowNull: false,
      validate: {
        isIn: [ALLOWED_OPERATORS],
      },
    },
    phoneNumber: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'phone_number',
    },
    accountName: {
      type: DataTypes.STRING(120),
      allowNull: false,
      field: 'account_name',
    },
    // The PIN code is NEVER stored in plaintext: only its bcryptjs hash
    pinHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'pin_hash',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'ACTIVE',
      validate: {
        isIn: [['ACTIVE', 'SUSPENDED']],
      },
    },
  },
  {
    tableName: 'momo_accounts',
    underscored: true,
    timestamps: true,
    // By default, pinHash is ALWAYS excluded from queries to prevent accidental exposure
    defaultScope: {
      attributes: { exclude: ['pinHash'] },
    },
    // Explicit scope used only when the PIN must be verified
    scopes: {
      withPin: {
        attributes: {},
      },
    },
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'operator', 'phone_number'],
        name: 'unique_user_operator_phone',
      },
    ],
  }
);

module.exports = { MomoAccount, ALLOWED_OPERATORS };