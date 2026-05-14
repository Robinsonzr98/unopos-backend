// routes/admin.js — Panel de Administración Completo
const router = require('express').Router();
const pool   = require('../db/pool');
const { authMiddleware, requireRole } = require('../middleware/auth');

// Solo admin y manager pueden acceder
router.use(authMiddleware);
router.use(requireRole('admin', 'manager'));

/* ════════════════════════════════════════
   USUARIOS
════════════════════════════════════════ */

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, pin, role, active, created_at FROM users ORDER BY role, name'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error obteniendo usuarios' });
  }
});

// POST /api/admin/users
router.post('/users', async (req, res) => {
  try {
    const { name, pin, role } = req.body;
    if (!name || !pin || !role) return res.status(400).json({ error: 'Nombre, PIN y rol son requeridos' });
    if (pin.length < 4 || pin.length > 6) return res.status(400).json({ error: 'El PIN debe tener 4-6 dígitos' });
    if (!/^\d+$/.test(pin)) return res.status(400).json({ error: 'El PIN solo puede contener números' });

    // Verificar PIN duplicado
    const { rows: existing } = await pool.query('SELECT id FROM users WHERE pin = $1', [pin]);
    if (existing.length) return res.status(400).json({ error: 'Ese PIN ya está en uso' });

    const { rows } = await pool.query(
      'INSERT INTO users (name, pin, role) VALUES ($1, $2, $3) RETURNING id, name, pin, role, active',
      [name, pin, role]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error creando usuario' });
  }
});

// PUT /api/admin/users/:id
router.put('/users/:id', async (req, res) => {
  try {
    const { name, pin, role, active } = req.body;
    if (pin) {
      if (pin.length < 4 || pin.length > 6) return res.status(400).json({ error: 'PIN debe tener 4-6 dígitos' });
      if (!/^\d+$/.test(pin)) return res.status(400).json({ error: 'PIN solo puede contener números' });
      const { rows: existing } = await pool.query('SELECT id FROM users WHERE pin = $1 AND id != $2', [pin, req.params.id]);
      if (existing.length) return res.status(400).json({ error: 'Ese PIN ya está en uso' });
    }
    const { rows } = await pool.query(
      `UPDATE users SET
        name = COALESCE($1, name),
        pin  = COALESCE($2, pin),
        role = COALESCE($3, role),
        active = COALESCE($4, active)
       WHERE id = $5 RETURNING id, name, pin, role, active`,
      [name||null, pin||null, role||null, active!==undefined?active:null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error actualizando usuario' });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', requireRole('admin'), async (req, res) => {
  try {
    // No borrar el último admin
    const { rows: admins } = await pool.query("SELECT id FROM users WHERE role='admin' AND active=TRUE");
    const { rows: user } = await pool.query("SELECT role FROM users WHERE id=$1", [req.params.id]);
    if (user[0]?.role === 'admin' && admins.length <= 1) {
      return res.status(400).json({ error: 'No puedes eliminar el único administrador' });
    }
    await pool.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando usuario' });
  }
});

/* ════════════════════════════════════════
   CATEGORÍAS
════════════════════════════════════════ */

// GET /api/admin/categories
router.get('/categories', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT *, (SELECT COUNT(*) FROM menu_items WHERE category_id=categories.id) AS item_count FROM categories ORDER BY sort_order'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// POST /api/admin/categories
router.post('/categories', async (req, res) => {
  try {
    const { name, emoji, sort_order } = req.body;
    if (!name) return res.status(400).json({ error: 'Nombre requerido' });
    const { rows } = await pool.query(
      'INSERT INTO categories (name, emoji, sort_order) VALUES ($1, $2, $3) RETURNING *',
      [name, emoji||'🍽️', sort_order||0]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error creando categoría' });
  }
});

// PUT /api/admin/categories/:id
router.put('/categories/:id', async (req, res) => {
  try {
    const { name, emoji, sort_order, active } = req.body;
    const { rows } = await pool.query(
      `UPDATE categories SET
        name = COALESCE($1, name),
        emoji = COALESCE($2, emoji),
        sort_order = COALESCE($3, sort_order),
        active = COALESCE($4, active)
       WHERE id = $5 RETURNING *`,
      [name||null, emoji||null, sort_order!==undefined?sort_order:null, active!==undefined?active:null, req.params.id]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// DELETE /api/admin/categories/:id
router.delete('/categories/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando categoría' });
  }
});

/* ════════════════════════════════════════
   PLATILLOS
════════════════════════════════════════ */

// GET /api/admin/items
router.get('/items', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT mi.*, c.name AS category_name, c.emoji AS category_emoji
      FROM menu_items mi
      JOIN categories c ON c.id = mi.category_id
      ORDER BY c.sort_order, mi.sort_order, mi.id
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// POST /api/admin/items
router.post('/items', async (req, res) => {
  try {
    const { category_id, name, description, price, emoji, tags } = req.body;
    if (!category_id || !name || !price) return res.status(400).json({ error: 'Categoría, nombre y precio son requeridos' });
    const { rows } = await pool.query(
      `INSERT INTO menu_items (category_id, name, description, price, emoji, tags)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [category_id, name, description||'', parseFloat(price), emoji||'🍽️', tags||[]]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error creando platillo' });
  }
});

// PUT /api/admin/items/:id
router.put('/items/:id', async (req, res) => {
  try {
    const { category_id, name, description, price, emoji, tags, available } = req.body;
    const { rows } = await pool.query(
      `UPDATE menu_items SET
        category_id = COALESCE($1, category_id),
        name        = COALESCE($2, name),
        description = COALESCE($3, description),
        price       = COALESCE($4, price),
        emoji       = COALESCE($5, emoji),
        tags        = COALESCE($6, tags),
        available   = COALESCE($7, available)
       WHERE id = $8 RETURNING *`,
      [category_id||null, name||null, description||null, price?parseFloat(price):null,
       emoji||null, tags||null, available!==undefined?available:null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Platillo no encontrado' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error actualizando platillo' });
  }
});

// DELETE /api/admin/items/:id
router.delete('/items/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM menu_items WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando platillo' });
  }
});

/* ════════════════════════════════════════
   CONFIGURACIÓN
════════════════════════════════════════ */

// GET /api/admin/settings
router.get('/settings', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM settings ORDER BY key');
    const settings = {};
    rows.forEach(r => settings[r.key] = r.value);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// PUT /api/admin/settings
router.put('/settings', requireRole('admin'), async (req, res) => {
  try {
    const updates = req.body;
    for (const [key, value] of Object.entries(updates)) {
      await pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2',
        [key, String(value)]
      );
    }
    res.json({ ok: true, message: 'Configuración guardada' });
  } catch (err) {
    res.status(500).json({ error: 'Error guardando configuración' });
  }
});

/* ════════════════════════════════════════
   MESAS
════════════════════════════════════════ */

// GET /api/admin/tables
router.get('/tables', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM restaurant_tables ORDER BY section, number');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// POST /api/admin/tables
router.post('/tables', async (req, res) => {
  try {
    const { number, seats, section } = req.body;
    if (!number) return res.status(400).json({ error: 'Número de mesa requerido' });
    const { rows } = await pool.query(
      'INSERT INTO restaurant_tables (number, seats, section) VALUES ($1, $2, $3) RETURNING *',
      [number, seats||4, section||'Main']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Ese número de mesa ya existe' });
    res.status(500).json({ error: 'Error creando mesa' });
  }
});

// PUT /api/admin/tables/:id
router.put('/tables/:id', async (req, res) => {
  try {
    const { number, seats, section } = req.body;
    const { rows } = await pool.query(
      'UPDATE restaurant_tables SET number=COALESCE($1,number), seats=COALESCE($2,seats), section=COALESCE($3,section) WHERE id=$4 RETURNING *',
      [number||null, seats||null, section||null, req.params.id]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// DELETE /api/admin/tables/:id
router.delete('/tables/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM restaurant_tables WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Error eliminando mesa' });
  }
});

module.exports = router;
