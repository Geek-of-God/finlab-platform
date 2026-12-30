const path = require('path');
const dotenv = require('dotenv');

// Load the .env file from the root of services/momo-service
dotenv.config({ path: path.resolve(__dirname, '../../../momo-service/.env' )});

// Retrieve a required variable and fail fast if it is missing
function requireEnv(name) {
    const value = process.env[name];
    if (!value || !value.trim()) {
        throw new Error(`Missing environment variable: ${name}`);
    }
    return value.trim();
}

const env = {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 4001),
    // In test mode, switch to finlab_momo_test if TEST_DATABASE_URL is provided
    databaseUrl:
        process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL
            ? process.env.TEST_DATABASE_URL
            : requireEnv('DATABASE_URL'),
    internalServiceSecret: requireEnv('INTERNAL_SERVICE_SECRET'),
    // bcryptjs hashing cost (lower in tests to speed up Mocha)
    bcryptRounds: process.env. NODE_ENV === 'test' ? 4 : 10,
};

module.exports = { env };