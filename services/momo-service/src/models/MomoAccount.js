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
    // Stocké en STRING pour éviter tout couplage fort avec le format d'ID de wallet-api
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
    // Le code PIN n'est JAMAIS stocké en clair : uniquement son hash bcryptjs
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
    // Par défaut, pinHash est TOUJOURS exclu des requêtes pour éviter toute fuite accidentelle
    defaultScope: {
      attributes: { exclude: ['pinHash'] },
    },
    // Scope explicite utilisé uniquement quand on doit vérifier le PIN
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