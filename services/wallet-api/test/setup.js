const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

process.env.NODE_ENV = 'test';

const testEnvPath = path.resolve(__dirname, '../.env.test');
const defaultEnvPath = path.resolve(__dirname, '../.env');

if (fs.existsSync(testEnvPath)) {
  dotenv.config({ path: testEnvPath });
} else if (fs.existsSync(defaultEnvPath)) {
  dotenv.config({ path: defaultEnvPath });
}

// Valeurs par défaut sécurisées pour les tests (utile sur GitHub Actions CI sans fichier .env)
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_access_secret_finlab_minimum_32_chars';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_finlab_minimum_32_chars';
// Coût bcrypt à 4 pendant les tests uniquement (évite de ralentir la suite de tests)
process.env.BCRYPT_ROUNDS = '4';

exports.mochaHooks = {
  async beforeAll() {
    // Synchronise le schéma une seule fois dans finlab_wallet_test avant toute la suite
    const { sequelize } = require('../src/models');
    await sequelize.sync({ force: true });
  },
  async afterAll() {
    const { sequelize } = require('../src/config/database');
    await sequelize.close();
  },
};