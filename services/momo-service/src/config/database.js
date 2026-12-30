const { Sequelize } = require('sequelize');
const { env } = require('./env');

// PostgreSQL connection dedicated only to the momo-service microservice
const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  // Disable SQL noise in tests to keep Mocha output readable
  logging: env.nodeEnv === 'development' ? (msg) => console.log(`[MOMO-SQL] ${msg}`) : false,
});

module.exports = { sequelize };
