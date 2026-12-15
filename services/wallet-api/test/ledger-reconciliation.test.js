const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { User, Wallet, LedgerEntry, AuditLog } = require('../src/models');
const { runReconciliation } = require('../src/services/reconciliation.service');
const money = require('../src/utils/money');
const { resetDatabase } = require('./helpers/db');

async function createUser(fullName, email) {
  const res = await request(app).post('/api/auth/register').send({
    fullName,
    email,
    password: 'Password123',
  });
  return res.body;
}

describe('Ledger double entrée, Historique & Réconciliation', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('crée 2 écritures équilibrées (DEBIT + CREDIT) par opération et conserve l’équilibre global', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'led-dep-001')
      .send({ amount: 1000 });

    await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'led-tr-001')
      .send({ recipientEmail: 'bob@example.com', amount: '350.50' });

    await request(app)
      .post('/api/wallet/withdraw')
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .set('Idempotency-Key', 'led-wd-001')
      .send({ amount: 100 });

    // 3 opérations = 6 lignes exactement dans ledger_entries
    const entries = await LedgerEntry.findAll();
    assert.equal(entries.length, 6);

    let totalDebit = money.toDecimal('0');
    let totalCredit = money.toDecimal('0');
    for (const entry of entries) {
      if (entry.direction === 'DEBIT') totalDebit = money.add(totalDebit, entry.amount);
      if (entry.direction === 'CREDIT') totalCredit = money.add(totalCredit, entry.amount);
    }

    assert.equal(money.isEqual(totalDebit, totalCredit), true);
  });

  it('filtre et pagine l’historique (y compris transferts reçus par le destinataire)', async () => {
    const alice = await createUser('Alice', 'alice@example.com');
    const bob = await createUser('Bob', 'bob@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'hist-dep-001')
      .send({ amount: 2000 });

    await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'hist-tr-001')
      .send({ recipientEmail: 'bob@example.com', amount: 300 });

    await request(app)
      .post('/api/wallet/transfer')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'hist-tr-002')
      .send({ recipientEmail: 'bob@example.com', amount: 200 });

    // Pagination page=1&limit=2 sur les 3 transactions d'Alice
    const alicePage1 = await request(app)
      .get('/api/wallet/transactions?page=1&limit=2')
      .set('Authorization', `Bearer ${alice.accessToken}`);

    assert.equal(alicePage1.status, 200);
    assert.equal(alicePage1.body.items.length, 2);
    assert.equal(alicePage1.body.pagination.totalItems, 3);
    assert.equal(alicePage1.body.pagination.totalPages, 2);

    // Filtre par type=transfer et direction=in côté Bob
    const bobReceived = await request(app)
      .get('/api/wallet/transactions?type=transfer&direction=in')
      .set('Authorization', `Bearer ${bob.accessToken}`);

    assert.equal(bobReceived.status, 200);
    assert.equal(bobReceived.body.items.length, 2);
    assert.equal(bobReceived.body.items[0].directionForUser, 'IN');

    // Relevé ledger personnel d'Alice
    const aliceLedger = await request(app)
      .get('/api/wallet/ledger')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    assert.equal(aliceLedger.status, 200);
    assert.equal(aliceLedger.body.items.length, 3);

    // Filtre invalide -> 400
    const badFilter = await request(app)
      .get('/api/wallet/transactions?type=pirate')
      .set('Authorization', `Bearer ${alice.accessToken}`);
    assert.equal(badFilter.status, 400);
  });

  it('valide une réconciliation saine puis détecte un écart si un solde est corrompu', async () => {
    const alice = await createUser('Alice', 'alice@example.com');

    await request(app)
      .post('/api/wallet/deposit')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'rec-dep-001')
      .send({ amount: 1000 });

    // 1. Cas sain : solde == somme du ledger
    const okReport = await runReconciliation();
    assert.equal(okReport.status, 'OK');
    assert.equal(okReport.checkedWallets, 1);
    assert.equal(okReport.discrepancyCount, 0);
    assert.equal(okReport.ledgerBalanced, true);

    const auditCount = await AuditLog.count({ where: { action: 'RECONCILIATION_RUN' } });
    assert.equal(auditCount, 1);

    // 2. Simulation de corruption/fraude directe en base sans écriture dans le ledger
    await Wallet.update({ balance: '9999.0000' }, { where: { id: alice.wallet.id } });

    const alertReport = await runReconciliation();
    assert.equal(alertReport.status, 'DISCREPANCY_DETECTED');
    assert.equal(alertReport.discrepancyCount, 1);
    assert.equal(alertReport.discrepancies[0].recordedBalance, '9999.0000');
    assert.equal(alertReport.discrepancies[0].ledgerBalance, '1000.0000');
    assert.equal(alertReport.discrepancies[0].difference, '8999.0000');
  });

  it('protège POST /api/admin/reconciliation/run par rôle admin', async () => {
    const normalUser = await createUser('User', 'user@example.com');
    const adminUser = await createUser('Admin', 'admin@example.com');

    // Utilisateur standard -> 403 Forbidden
    const forbidden = await request(app)
      .post('/api/admin/reconciliation/run')
      .set('Authorization', `Bearer ${normalUser.accessToken}`);
    assert.equal(forbidden.status, 403);

    // Passe le compte en admin en base
    await User.update({ role: 'admin' }, { where: { id: adminUser.user.id } });

    const allowed = await request(app)
      .post('/api/admin/reconciliation/run')
      .set('Authorization', `Bearer ${adminUser.accessToken}`);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.status, 'OK');
  });
});