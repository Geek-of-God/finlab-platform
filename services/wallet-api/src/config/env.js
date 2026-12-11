const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

const databaseUrl =
  nodeEnv === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;

// Liste des variables obligatoires dès le démarrage (fail-fast)
const requiredVars = [
  ['DATABASE_URL / TEST_DATABASE_URL', databaseUrl],
  ['JWT_ACCESS_SECRET', process.env.JWT_ACCESS_SECRET],
  ['JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET],
];

for (const [name, value] of requiredVars) {
  if (!value) {
    throw new Error(`Variable d'environnement manquante : ${name}`);
  }
}

// Sécurité : deux secrets identiques annuleraient l'isolation entre access et refresh token
if (process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
  throw new Error('JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent être différents.');
}

module.exports = {
  nodeEnv,
  port: Number(process.env.PORT) || 4000,
  databaseUrl,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  // Coût bcrypt : 10-12 en dev/prod, plus bas possible en test pour la rapidité
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
};