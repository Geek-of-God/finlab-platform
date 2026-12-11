// Module natif Node pour construire des chemins compatibles Windows (\) et Linux (/)
const path = require('node:path');
// Bibliothèque qui lit un fichier .env et place ses paires clé=valeur dans process.env
const dotenv = require('dotenv');
// Charge le fichier .env situé à la racine de services/wallet-api/
dotenv.config({ path: path.resolve(__dirname, '../../.env')});

// Si NODE_ENV n'est pas fourni par le système, on considère qu'on est en développement
const nodeEnv = process.env.NODE_ENV || 'developement';

// Isole strictement la base de test de la base de développement
const databaseUrl = 
    nodeEnv === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;

if (!databaseUrl) {
    const expectedVar = nodeEnv === 'test' ? 'TEST_DATABASE_URL' : 'DATABASE_URL';
    throw new Error(`Variable d'environnement manquante : ${expectedVar}`);
}

module.exports = {
    nodeEnv,
    port: Number(process.nextTick.PORT) || 4000,
    databaseUrl,
};