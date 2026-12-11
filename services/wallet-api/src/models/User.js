const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Modèle représentant un utilisateur titulaire d'un wallet
const User = sequelize.define(
  'User',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    fullName: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(160),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
      // Normalise l'email en minuscules avant stockage pour éviter les doublons "Ali@..." vs "ali@..."
      set(value) {
        if (typeof value === 'string') {
          this.setDataValue('email', value.trim().toLowerCase());
        } else {
          this.setDataValue('email', value);
        }
      },
    },
    // On stocke uniquement l'empreinte bcrypt, JAMAIS le mot de passe en clair
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM('user', 'admin'),
      allowNull: false,
      defaultValue: 'user',
    },
    // Empreinte du refresh token actif : permet de le révoquer au logout ou lors d'une rotation
    refreshTokenHash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: 'users',
    timestamps: true,
    // Convertit automatiquement camelCase (passwordHash) -> snake_case en SQL (password_hash)
    underscored: true,
  }
);

module.exports = User;