const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { Transaction } = require('../src/models');
const { resetDatabase } = require('./helpers/db');

// Local helper to quickly create a user and retrieve their token and wallet
async function createUser(fullName, email) {
  const res = await request(app).post('/api/auth/register').send({
    fullName,
    email,
    password: 'Password123',
  });
  return res.body;
}

describe('API Wallet (/api/wallet) — Atomique & Idempotence', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('effectue un dépôt puis consulte le solde exact', async () => {
    const alice = await createUser('Alice Kouassi', 'alice@example.com');

    const dep = await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'dep-alice-001')
      .send({ amount: '1500.50', description: 'Dépôt initial' });

    assert.equal(dep.status, 201);
    assert.equal(dep.body.idempotentReplay, false);
    assert.equal(dep.body.wallet.balance, '1500.5000');
    assert.equal(dep.body.transaction.type, 'deposit');

    const me = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${alice.accessToken}`);

    assert.equal(me.status, 200);
    assert.equal(me.body.wallet.balance, '1500.5000');
  });

  it('effectue un retrait valide et refuse un retrait supérieur au solde', async () => {
    const alice = await createUser('Alice Kouassi', 'alice@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'dep-alice-002')
      .send({ amount: 1000 });

    const okWithdraw = await request(app)
      .post('/api/wallet/withdraw')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'wd-alice-001')
      .send({ amount: 400 });

    assert.equal(okWithdraw.status, 201);
    assert.equal(okWithdraw.body.wallet.balance, '600.0000');

    const tooMuch = await request(app)
      .post('/api/wallet/withdraw')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'wd-alice-002')
      .send({ amount: 700 });

    assert.equal(tooMuch.status, 400);
    assert.equal(tooMuch.body.error, 'INSUFFICIENT_FUNDS');

    // Verify that the balance did not change after the failure
    const walletRes = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    assert.equal(walletRes.body.wallet.balance, '600.0000');
  });

  it('effectue un transfert atomique entre Alice et Bob', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'dep-alice-003')
      .send({ amount: 2500 });

    const transfer = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'tr-alice-bob-001')
      .send({
        recipientEmail: 'bob@example.com',
        amount: '750.25',
        description: 'Remboursement dîner',
      });

    assert.equal(transfer.status, 201);
    assert.equal(transfer.body.wallet.balance, '1749.7500');
    assert.equal(transfer.body.transaction.type, 'transfer');

    const bobWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${bob.accessToken}`);
    assert.equal(bobWallet.body.wallet.balance, '750.2500');
  });

  it('refuse le transfert sans Idempotency-Key, vers soi-même, ou vers un inconnu', async () => {
    const alice = await createUser('Alice', 'alice@example.com');

    const noKey = await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ amount: 500 });
    assert.equal(noKey.status, 400);
    assert.equal(noKey.body.error, 'IDEMPOTENCY_KEY_REQUIRED');

    const selfTransfer = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'tr-self-001')
      .send({ recipientEmail: 'alice@example.com', amount: 100 });
    assert.equal(selfTransfer.status, 400);
    assert.equal(selfTransfer.body.error, 'SELF_TRANSFER_FORBIDDEN');

    const unknown = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'tr-unknown-001')
      .send({ recipientEmail: 'inconnu@example.com', amount: 100 });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.error, 'RECIPIENT_NOT_FOUND');
  });

  it("garantit l'idempotence : rejouer un transfert ne débite pas deux fois", async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'dep-alice-004')
      .send({ amount: 1000 });

    // First request -> 201 Created
    const first = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-key-unique-001')
      .send({ recipientEmail: 'bob@example.com', amount: 300 });

    assert.equal(first.status, 201);
    assert.equal(first.body.idempotentReplay, false);
    assert.equal(first.body.wallet.balance, '700.0000');

    // Second request with the SAME key and SAME parameters -> 200 OK (replay)
    const replay = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-key-unique-001')
      .send({ recipientEmail: 'bob@example.com', amount: 300 });

    assert.equal(replay.status, 200);
    assert.equal(replay.body.idempotentReplay, true);
    assert.equal(replay.body.transaction.id, first.body.transaction.id);
    assert.equal(replay.body.wallet.balance, '700.0000');

    // Verify that Bob received only 300 and that there are exactly 2 transactions (1 deposit + 1 transfer)
    const bobWallet = await request(app)
      .get('/api/wallet')
      .set('Authorization', `Bearer ${bob.accessToken}`);
    assert.equal(bobWallet.body.wallet.balance, '300.0000');

    const txCount = await Transaction.count();
    assert.equal(txCount, 2);
  });

  it("rejette avec 409 la réutilisation d'une Idempotency-Key avec un autre montant", async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'dep-alice-005')
      .send({ amount: 1000 });

    await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-conflict-001')
      .send({ recipientEmail: 'bob@example.com', amount: 200 });

    const conflict = await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-conflict-001')
      .send({ recipientEmail: 'bob@example.com', amount: 500 });

    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error, 'IDEMPOTENCY_KEY_CONFLICT');
  });

  it("isole l'idempotence par utilisateur (deux clients peuvent utiliser la même clé)", async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    const depAlice = await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'shared-client-key-01')
      .send({ amount: 500 });

    const depBob = await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .set('Idempotency-Key', 'shared-client-key-01')
      .send({ amount: 800 });

    assert.equal(depAlice.status, 201);
    assert.equal(depBob.status, 201);
    assert.equal(depAlice.body.wallet.balance, '500.0000');
    assert.equal(depBob.body.wallet.balance, '800.0000');
  });
});