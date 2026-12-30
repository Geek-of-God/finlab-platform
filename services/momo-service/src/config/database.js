const { Sequelize } = require('sequelize');
const { env } = require('./env');

// Connexion PostgreSQL dédiée uniquement au microservice momo-service
const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  // Désactive le bruit SQL en test pour garder une sortie Mocha lisible
  logging: env.nodeEnv === 'development' ? (msg) => console.log(`[MOMO-SQL] ${msg}`) : false,
});

module.exports = { sequelize };
