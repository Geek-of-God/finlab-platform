const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

// Security audit log: tracks sensitive events (logins, failures, transfers, reconciliation)
const AuditLog = sequelize.define(
  'AuditLog',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    // May be null (e.g., login attempt with an unknown email)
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
    updatedAt: false, // Immutable audit log
    underscored: true,
    indexes: [{ fields: ['user_id', 'created_at'] }, { fields: ['action'] }],
  }
);

module.exports = AuditLog;