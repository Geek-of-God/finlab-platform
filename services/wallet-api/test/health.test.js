const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

describe('GET /health & 404', () => {
  it('doit retourner 200 et confirmer la connexion PostgreSQL', async () => {
    const res = await request(app).get('/health');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.service, 'wallet-api');
    assert.equal(res.body.database, 'connected');
    assert.ok(res.body.timestamp);
  });

  it('doit retourner 404 en JSON sur une route inconnue', async () => {
    const res = await request(app).get('/route-inexistante');

    assert.equal(res.status, 404);
    assert.equal(res.body.error, 'NOT_FOUND');
  });
});