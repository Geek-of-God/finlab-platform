const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { User } = require('../src/models');
const { resetDatabase } = require('./helpers/db');

describe('Sécurité HTTP (Helmet, CORS, Rate Limiting, Audit Logs)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('applique les en-têtes Helmet et masque X-Powered-By', async () => {
    const res = await request(app).get('/health');

    assert.equal(res.status, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('autorise CORS pour localhost:5173 et bloque une origine non autorisée', async () => {
    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');

    const blocked = await request(app)
      .get('/health')
      .set('Origin', 'https://malicious-site.example.com');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error, 'CORS_FORBIDDEN');
  });

  it('bloque les tentatives excessives sur /api/auth avec 429 Too Many Requests', async () => {
    // In test mode with x-enable-rate-limit: true, the threshold is fixed at 3 requests
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .set('x-enable-rate-limit', 'true')
        .send({ email: 'nobody@example.com', password: 'WrongPassword1' });
      assert.equal(res.status, 401);
    }

    const rateLimited = await request(app)
      .post('/api/auth/login')
      .set('x-enable-rate-limit', 'true')
      .send({ email: 'nobody@example.com', password: 'WrongPassword1' });

    assert.equal(rateLimited.status, 429);
    assert.equal(rateLimited.body.error, 'TOO_MANY_REQUESTS');
  });

  it('renvoie 400 sur JSON malformé et protège GET /api/admin/audit-logs', async () => {
    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{ "email": "cassé" ');
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error, 'INVALID_JSON');

    const userRes = await request(app).post('/api/auth/register').send({
      fullName: 'Standard User',
      email: 'user@example.com',
      password: 'Password123',
    });

    const forbidden = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${userRes.body.accessToken}`);
    assert.equal(forbidden.status, 403);

    await User.update({ role: 'admin' }, { where: { id: userRes.body.user.id } });

    const adminLogs = await request(app)
      .get('/api/admin/audit-logs?action=AUTH_REGISTER')
      .set('Authorization', `Bearer ${userRes.body.accessToken}`);
    assert.equal(adminLogs.status, 200);
    assert.equal(adminLogs.body.items.length, 1);
    assert.equal(adminLogs.body.items[0].action, 'AUTH_REGISTER');
  });
});