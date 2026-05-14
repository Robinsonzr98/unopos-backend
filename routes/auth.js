// routes/auth.js — Login por PIN
const router = require('express').Router();
const jwt    = require('jsonwebtoken');
const pool   = require('../db/pool');
const { authMiddleware } = require('../middleware/auth');

// POST /api/auth/login  { pin: "1234" }
router.post('/login', async (req, res) => {
  try {
    const { pin } = req.body;
    if (!pin) return res.status(400).json({ error: 'PIN requerido' });

    const { rows } = await pool.query(
      'SELECT id, name, role FROM users WHERE pin = $1 AND active = TRUE',
      [pin]
    );
    if (!rows.length) return res.status(401).json({ error: 'PIN incorrecto' });

    const user = rows[0];
    const token = jwt.sign(
      { id: user.id, name: user.name, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
    );

    res.json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
