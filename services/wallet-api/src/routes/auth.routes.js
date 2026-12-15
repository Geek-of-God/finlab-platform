const express = require('express');
const authenticate = require('../middlewares/authenticate');
const authService = require('../services/auth.service');
const { validateRegisterInput, validateLoginInput } = require('../utils/validators');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const input = validateRegisterInput(req.body);
  const result = await authService.register({
    ...input,
    ipAddress: req.ip,
  });

  return res.status(201).json(result);
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const input = validateLoginInput(req.body);
  const result = await authService.login({
    ...input,
    ipAddress: req.ip,
  });

  return res.status(200).json(result);
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const tokens = await authService.refresh({
    refreshToken: req.body?.refreshToken,
    ipAddress: req.ip,
  });

  return res.status(200).json(tokens);
});

// POST /api/auth/logout (requires a valid access token)
router.post('/logout', authenticate, async (req, res) => {
  await authService.logout({
    userId: req.user.id,
    ipAddress: req.ip,
  });

  return res.status(200).json({ message: 'Déconnexion réussie.' });
});

// GET /api/auth/me (protected route returning profile and wallet balance)
router.get('/me', authenticate, async (req, res) => {
  const profile = await authService.getProfile(req.user.id);
  return res.status(200).json(profile);
});

module.exports = router;