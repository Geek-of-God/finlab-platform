const { Sequelize } = require('sequelize');
const env = require('./env');

// Instance Sequelize unique partagée dans tout le service wallet-api
const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  // Coupe les logs SQL pendant les tests pour garder la sortie Mocha lisible
  logging: env.nodeEnv === 'development' ? (msg) => console.log(`[SQL] ${msg}`) : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

module.exports = { sequelize };