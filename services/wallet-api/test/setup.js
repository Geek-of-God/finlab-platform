const fs = require ('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { after } = require('node:test');

// Définit NODE_ENV de façon portable (fonctionne sur PowerShell, cmd et Linux/CI)
process.env.NODE_ENV = 'test';

const testEnvPath = path.resolve(__dirname, '../.env.test');
const defautlEnvPath = path.resolve(__dirname, '../.env');


if (fs.existsSync(testEnvPath)) {
    dotenv.config({ path: testEnvPath });
} else if (fs.existsSync(defautlEnvPath)) {
    dotenv.config({ path: defautlEnvPath});
}

// Ferme le pool Sequelize une seule fois à la fin de toute la suite Mocha
exports.mochaHooks = {
    async afterAll() {
        const { sequelize } = require('../src/config/database');
        await sequelize.close();
    },
};