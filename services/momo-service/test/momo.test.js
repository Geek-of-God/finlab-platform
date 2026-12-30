const assert = require('assert');
const request = require('supertest');
const app = require('../src/app');
const { sequelize, MomoAccount } = require('../src/models');
const { env } = require('../src/config/env');

const INTERNAL_HEADERS_ALICE = {
  'x-internal-secret': env.internalServiceSecret,
  'x-user-id': 'user-alice-1',
};

const INTERNAL_HEADERS_BOB = {
  'x-internal-secret': env.internalServiceSecret,
  'x-user-id': 'user-bob-2',
};

describe('momo-service (/api/momo)', () => {
  before(async () => {
    await sequelize.sync({ force: true });
  });

  beforeEach(async () => {
    // DELETE au lieu de TRUNCATE pour éviter les verrous longs sous Windows
    await MomoAccount.destroy({ where: {} });
  });

  after(async () => {
    await sequelize.close();
  });

  it('répond 200 sur GET /health', async () => {
    const res = await request(app).get('/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.service, 'momo-service');
  });

  it('refuse un appel direct sans secret interne (403)', async () => {
    const res = await request(app).get('/api/momo/accounts').set('x-user-id', 'user-alice-1');
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.error, 'FORBIDDEN_INTERNAL_CALL');
  });

  it('refuse un appel sans x-user-id (401)', async () => {
    const res = await request(app)
      .get('/api/momo/accounts')
      .set('x-internal-secret', env.internalServiceSecret);
    assert.strictEqual(res.status, 401);
  });

  it('crée un compte avec PIN haché et ne retourne jamais pinHash', async () => {
    const res = await request(app)
      .post('/api/momo/accounts')
      .set(INTERNAL_HEADERS_ALICE)
      .send({
        operator: 'WAVE',
        phoneNumber: '+225 07 01 02 03 04',
        accountName: 'Alice Koné',
        pin: '1234',
      });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.account.operator, 'WAVE');
    assert.strictEqual(res.body.account.phoneNumber, '+2250701020304');
    assert.strictEqual(res.body.account.pinHash, undefined);

    const saved = await MomoAccount.scope('withPin').findByPk(res.body.account.id);
    assert.notStrictEqual(saved.pinHash, '1234');
  });

  it('rejette un doublon de compte pour le même utilisateur (409)', async () => {
    const payload = {
      operator: 'ORANGE_MONEY',
      phoneNumber: '0701020304',
      accountName: 'Alice Koné',
      pin: '4321',
    };

    const first = await request(app).post('/api/momo/accounts').set(INTERNAL_HEADERS_ALICE).send(payload);
    assert.strictEqual(first.status, 201);

    const second = await request(app).post('/api/momo/accounts').set(INTERNAL_HEADERS_ALICE).send(payload);
    assert.strictEqual(second.status, 409);
    assert.strictEqual(second.body.error, 'MOMO_ACCOUNT_EXISTS');
  });

  it('vérifie un code PIN valide (200) et refuse un mauvais PIN (401)', async () => {
    const created = await request(app)
      .post('/api/momo/accounts')
      .set(INTERNAL_HEADERS_ALICE)
      .send({
        operator: 'MTN_MOMO',
        phoneNumber: '0501020304',
        accountName: 'Alice Koné',
        pin: '2580',
      });

    const ok = await request(app)
      .post(`/api/momo/accounts/${created.body.account.id}/verify-pin`)
      .set(INTERNAL_HEADERS_ALICE)
      .send({ pin: '2580' });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.valid, true);

    const ko = await request(app)
      .post(`/api/momo/accounts/${created.body.account.id}/verify-pin`)
      .set(INTERNAL_HEADERS_ALICE)
      .send({ pin: '9999' });
    assert.strictEqual(ko.status, 401);
  });

  it('isole les comptes entre Alice et Bob', async () => {
    const created = await request(app)
      .post('/api/momo/accounts')
      .set(INTERNAL_HEADERS_ALICE)
      .send({
        operator: 'WAVE',
        phoneNumber: '0102030405',
        accountName: 'Alice Koné',
        pin: '1111',
      });

    const bobList = await request(app).get('/api/momo/accounts').set(INTERNAL_HEADERS_BOB);
    assert.strictEqual(bobList.status, 200);
    assert.strictEqual(bobList.body.items.length, 0);

    const bobDelete = await request(app)
      .delete(`/api/momo/accounts/${created.body.account.id}`)
      .set(INTERNAL_HEADERS_BOB);
    assert.strictEqual(bobDelete.status, 404);
  });
});