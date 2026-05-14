// routes/tables.js — Gestión de mesas
const router = require('express').Router();
const pool   = require('../db/pool');
const { authMiddleware } = require('../middleware/auth');

// GET /api/tables — Todas las mesas con info del servidor
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        t.*,
        u.name AS server_name,
        o.id AS active_order_id,
        o.total AS active_order_total,
        o.created_at AS order_started_at
      FROM restaurant_tables t
      LEFT JOIN users u ON u.id = t.server_id
      LEFT JOIN orders o ON o.table_id = t.id AND o.status IN ('open','sent')
      ORDER BY t.section, t.number
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error obteniendo mesas' });
  }
});

// PUT /api/tables/:id/status  { status: "occupied"|"available"|"dirty"|"reserved" }
router.put('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status, server_id } = req.body;
    const valid = ['available','occupied','reserved','dirty'];
    if (!valid.includes(status)) return res.status(400).json({ error: 'Estado inválido' });

    const { rows } = await pool.query(
      'UPDATE restaurant_tables SET status=$1, server_id=$2 WHERE id=$3 RETURNING *',
      [status, server_id || null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Mesa no encontrada' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error actualizando mesa' });
  }
});

module.exports = router;
