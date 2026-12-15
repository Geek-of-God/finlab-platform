const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Model representing a user who owns a wallet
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
      // Normalize the email to lowercase before storage to avoid duplicates such as "Ali@..." and "ali@..."
      set(value) {
        if (typeof value === 'string') {
          this.setDataValue('email', value.trim().toLowerCase());
        } else {
          this.setDataValue('email', value);
        }
      },
    },
    // Store only the bcrypt hash, NEVER the plaintext password
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM('user', 'admin'),
      allowNull: false,
      defaultValue: 'user',
    },
    // Hash of the active refresh token: allows revocation on logout or rotation
    refreshTokenHash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: 'users',
    timestamps: true,
    // Automatically converts camelCase (passwordHash) to SQL snake_case (password_hash)
    underscored: true,
  }
);

module.exports = User;