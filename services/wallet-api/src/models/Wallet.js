const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Modèle représentant le portefeuille numérique d'un utilisateur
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
      unique: true, // Dans le Module A, chaque utilisateur possède 1 wallet principal
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: 'XOF',
    },
    // DECIMAL(19, 4) : type exact côté PostgreSQL (jusqu'à 15 chiffres avant la virgule, 4 après).
    // Sequelize retourne cette valeur sous forme de string ("1000.0000") pour préserver la précision.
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