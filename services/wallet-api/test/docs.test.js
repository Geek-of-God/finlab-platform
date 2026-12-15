const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

describe('Documentation OpenAPI / Swagger', () => {
  it('expose la spécification OpenAPI 3.0 sur GET /api/openapi.json', async () => {
    const res = await request(app).get('/api/openapi.json');

    assert.equal(res.status, 200);
    assert.equal(res.body.openapi, '3.0.3');
    assert.ok(res.body.paths['/api/auth/login']);
    assert.ok(res.body.paths['/api/wallet/transfer']);
  });

  it('sert l’interface HTML Swagger UI sur GET /api-docs/', async () => {
    const res = await request(app).get('/api-docs/');

    assert.equal(res.status, 200);
    assert.match(res.text, /Swagger UI/i);
  });
});