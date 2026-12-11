const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Journal d'audit de sécurité : trace les événements sensibles (connexions, échecs, transferts, réconciliation)
const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // Null possible (ex: tentative de connexion sur un email inconnu)
    userId: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    resourceType: {
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    resourceId: {
      type: DataTypes.STRING(64),
      allowNull: true,
    },
    ipAddress: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
  },
  {
    tableName: 'audit_logs',
    timestamps: true,
    updatedAt: false, // Journal immuable
    underscored: true,
    indexes: [{ fields: ['user_id', 'created_at'] }, { fields: ['action'] }],
  }
);

module.exports = AuditLog;