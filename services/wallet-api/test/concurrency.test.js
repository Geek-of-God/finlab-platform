const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Transaction } = require('../src/models');
const { runReconciliation } = require('../src/services/reconciliation.service');
const { resetDatabase } = require('./helpers/db');

async function createUser(fullName, email) {
  const res = await request(app).post('/api/auth/register').send({
    fullName,
    email,
    password: 'Password123',
  });
  return res.body;
}

describe('Tests de concurrence PostgreSQL (Race conditions & Deadlocks)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('empêche la double dépense : deux transferts simultanés de 700 sur un solde de 1000', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');
    const charlie = await createUser('Charlie', 'charlie@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'conc-dep-001')
      .send({ amount: 1000 });

    // Lance deux transferts concurrents avec deux clés d'idempotence DIFFÉRENTES
    // qui tentent tous les deux de dépenser les mêmes 1000 FCFA
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/wallet/transfer')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .set('Idempotency-Key', 'conc-tr-bob-001')
        .send({ recipientEmail: 'bob@example.com', amount: 700 }),
      request(app)
        .post('/api/wallet/transfer')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .set('Idempotency-Key', 'conc-tr-charlie-001')
        .send({ recipientEmail: 'charlie@example.com', amount: 700 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    // Exactement UN succès (201) et UN refus pour solde insuffisant (400)
    assert.deepEqual(statuses, [201, 400]);

    const failed = res1.status === 400 ? res1 : res2;
    assert.equal(failed.body.error, 'INSUFFICIENT_FUNDS');

    // Solde final d'Alice doit être exactement 300.0000 (jamais -400 !)
    const aliceWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    assert.equal(aliceWallet.body.wallet.balance, '300.0000');

    // Réconciliation comptable doit être 100 % OK
    const report = await runReconciliation();
    assert.equal(report.status, 'OK');
    assert.equal(report.discrepancyCount, 0);
  });

  it('évite tout deadlock lors de transferts croisés simultanés (Alice <-> Bob)', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'cross-dep-a')
      .send({ amount: 1000 });

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .set('Idempotency-Key', 'cross-dep-b')
      .send({ amount: 1000 });

    // 3 vagues de transferts croisés simultanés dans les deux sens
    for (let i = 1; i <= 3; i += 1) {
      const [aToB, bToA] = await Promise.all([
        request(app)
          .post('/api/wallet/transfer')
          .set('Authorization', `Bearer ${alice.accessToken}`)
          .set('Idempotency-Key', `cross-ab-${i}`)
          .send({ recipientEmail: 'bob@example.com', amount: 200 }),
        request(app)
          .post('/api/wallet/transfer')
          .set('Authorization', `Bearer ${bob.accessToken}`)
          .set('Idempotency-Key', `cross-ba-${i}`)
          .send({ recipientEmail: 'alice@example.com', amount: 150 }),
      ]);

      assert.equal(aToB.status, 201);
      assert.equal(bToA.status, 201);
    }

    // Alice : 1000 - 3*200 + 3*150 = 850.0000
    // Bob   : 1000 + 3*200 - 3*150 = 1150.0000
    const aliceWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    const bobWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${bob.accessToken}`);

    assert.equal(aliceWallet.body.wallet.balance, '850.0000');
    assert.equal(bobWallet.body.wallet.balance, '1150.0000');

    const report = await runReconciliation();
    assert.equal(report.status, 'OK');
  });

  it('gère deux requêtes simultanées avec la MÊME Idempotency-Key sans double débit ni erreur 500', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'sim-idem-dep')
      .send({ amount: 1000 });

    // Deux appels parallèles rigoureusement identiques
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/wallet/transfer')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .set('Idempotency-Key', 'same-key-parallel-001')
        .send({ recipientEmail: 'bob@example.com', amount: 400 }),
      request(app)
        .post('/api/wallet/transfer')
        .set('Authorization', `Bearer ${alice.accessToken}`)
        .set('Idempotency-Key', 'same-key-parallel-001')
        .send({ recipientEmail: 'bob@example.com', amount: 400 }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 201]);

    const aliceWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    const bobWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${bob.accessToken}`);

    assert.equal(aliceWallet.body.wallet.balance, '600.0000');
    assert.equal(bobWallet.body.wallet.balance, '400.0000');

    // 1 dépôt + 1 seul transfert
    const txCount = await Transaction.count();
    assert.equal(txCount, 2);

    const report = await runReconciliation();
    assert.equal(report.status, 'OK');
  });
});