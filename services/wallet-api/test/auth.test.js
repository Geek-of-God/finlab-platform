const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const { AuditLog } = require('../src/models');
const { resetDatabase } = require('./helpers/db');

describe('API Auth (/api/auth)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('inscrit un utilisateur, crée son wallet à 0 et ne renvoie jamais le hash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Kouadio Jean',
      email: 'Kouadio@Example.com',
      password: 'Password123',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, 'kouadio@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
    assert.equal(res.body.user.refreshTokenHash, undefined);
    assert.equal(res.body.wallet.balance, '0.0000');
    assert.equal(res.body.wallet.currency, 'XOF');
    assert.ok(res.body.accessToken);
    assert.ok(res.body.refreshToken);
  });

  it('refuse une inscription avec email déjà utilisé (409) ou mot de passe faible (400)', async () => {
    const weak = await request(app).post('/api/auth/register').send({
      fullName: 'Test',
      email: 'test@example.com',
      password: '123',
    });
    assert.equal(weak.status, 400);

    await request(app).post('/api/auth/register').send({
      fullName: 'User 1',
      email: 'dup@example.com',
      password: 'Password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      fullName: 'User 2',
      email: 'dup@example.com',
      password: 'Password123',
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error, 'EMAIL_ALREADY_EXISTS');
  });

  it('connecte un utilisateur valide, protège /me, et journalise un mauvais mot de passe', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Fatou Diallo',
      email: 'fatou@example.com',
      password: 'Password123',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'fatou@example.com',
      password: 'WrongPassword1',
    });
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.body.error, 'INVALID_CREDENTIALS');

    const auditCount = await AuditLog.count({ where: { action: 'AUTH_LOGIN_FAILED' } });
    assert.equal(auditCount, 1);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'fatou@example.com',
      password: 'Password123',
    });
    assert.equal(loginRes.status, 200);

    // Accès à /me sans token -> 401
    const unauth = await request(app).get('/api/auth/me');
    assert.equal(unauth.status, 401);

    // Accès à /me avec accessToken -> 200
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'fatou@example.com');
    assert.equal(me.body.wallet.balance, '0.0000');

    // Accès à /me avec un refreshToken (interdit !) -> 401
    const wrongTokenType = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.refreshToken}`);
    assert.equal(wrongTokenType.status, 401);
  });

  it('effectue la rotation du refresh token, détecte la réutilisation et gère le logout', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Moussa Traoré',
      email: 'moussa@example.com',
      password: 'Password123',
    });

    const oldRefresh = reg.body.refreshToken;

    // 1. Rotation normale : oldRefresh -> newRefresh
    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: oldRefresh });

    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.accessToken);
    assert.ok(refreshed.body.refreshToken);
    assert.notEqual(refreshed.body.refreshToken, oldRefresh);

    // 2. Si quelqu'un rejoue oldRefresh (vol de token !), la session entière est révoquée
    const reuseAttempt = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: oldRefresh });
    assert.equal(reuseAttempt.status, 401);

    // Même newRefresh ne marche plus car la session a été révoquée
    const afterRevoke = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshed.body.refreshToken });
    assert.equal(afterRevoke.status, 401);

    // 3. Reconnexion puis logout révoque le refreshToken
    const relogin = await request(app).post('/api/auth/login').send({
      email: 'moussa@example.com',
      password: 'Password123',
    });
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${relogin.body.accessToken}`);
    assert.equal(logoutRes.status, 200);

    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: relogin.body.refreshToken });
    assert.equal(afterLogout.status, 401);
  });
});