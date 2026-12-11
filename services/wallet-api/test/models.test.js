const assert = require('node:assert/strict');
const { sequelize, User, Wallet } = require('../src/models');

describe('Modèles Sequelize & contraintes PostgreSQL', () => {
  // Recrée les tables dans finlab_wallet_test avant cette suite pour repartir d'un état propre
  before(async () => {
    await sequelize.sync({ force: true });
  });

  it('crée un User avec email normalisé et un Wallet à 0.0000', async () => {
    const user = await User.create({
      fullName: 'Awa Koné',
      email: '  Awa.Kone@Example.COM ',
      passwordHash: '$2b$10$fakehashforunitmodeltestonly0000000000000000000',
    });

    const wallet = await Wallet.create({
      userId: user.id,
      currency: 'XOF',
    });

    assert.equal(user.email, 'awa.kone@example.com');
    assert.equal(user.role, 'user');
    assert.equal(wallet.balance, '0.0000');
    assert.equal(wallet.status, 'active');
  });

  it('refuse deux utilisateurs avec le même email (contrainte unique)', async () => {
    await assert.rejects(async () => {
      await User.create({
        fullName: 'Doublon',
        email: 'awa.kone@example.com',
        passwordHash: '$2b$10$fakehashforunitmodeltestonly0000000000000000000',
      });
    });
  });
});