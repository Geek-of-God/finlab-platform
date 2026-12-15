const { Sequelize } = require('sequelize');
const env = require('./env');

// Single Sequelize instance shared throughout the wallet-api service
const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  // Disable SQL logs during tests to keep the Mocha output readable
  logging: env.nodeEnv === 'development' ? (msg) => console.log(`[SQL] ${msg}`) : false,
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
});

module.exports = { sequelize };