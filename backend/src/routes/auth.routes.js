const express = require('express');
const router = express.Router();
const { msalCallback, refreshToken, me, logout } = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/authenticate');

router.post('/msal-callback', msalCallback);
router.post('/refresh', refreshToken);
router.get('/me', authenticate, me);
router.post('/logout', authenticate, logout);

module.exports = router;
