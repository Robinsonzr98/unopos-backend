// routes/menu.js — Categorías y platillos
const router = require('express').Router();
const pool   = require('../db/pool');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/menu — Todo el menú con modificadores
router.get('/', async (req, res) => {
  try {
    // Categorías activas
    const { rows: cats } = await pool.query(
      'SELECT * FROM categories WHERE active = TRUE ORDER BY sort_order'
    );

    // Platillos activos con sus grupos de modificadores
    const { rows: items } = await pool.query(`
      SELECT
        mi.*,
        COALESCE(
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'id', mg.id,
              'name', mg.name,
              'required', mg.required,
              'multi_select', mg.multi_select,
              'options', (
                SELECT COALESCE(JSON_AGG(
                  JSON_BUILD_OBJECT(
                    'id', mo.id,
                    'name', mo.name,
                    'price_delta', mo.price_delta
                  ) ORDER BY mo.sort_order
                ), '[]')
                FROM modifier_options mo
                WHERE mo.modifier_group_id = mg.id
              )
            ) ORDER BY mg.id
          ) FILTER (WHERE mg.id IS NOT NULL), '[]'
        ) AS modifier_groups
      FROM menu_items mi
      LEFT JOIN modifier_groups mg ON mg.menu_item_id = mi.id
      WHERE mi.available = TRUE
      GROUP BY mi.id
      ORDER BY mi.sort_order, mi.id
    `);

    // Agrupar por categoría
    const menu = cats.map(cat => ({
      ...cat,
      items: items.filter(i => i.category_id === cat.id)
    }));

    res.json(menu);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error obteniendo el menú' });
  }
});

// GET /api/menu/items/:id — Un platillo con modificadores
router.get('/items/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM menu_items WHERE id = $1', [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Platillo no encontrado' });

    const { rows: mods } = await pool.query(`
      SELECT mg.*, JSON_AGG(
        JSON_BUILD_OBJECT('id',mo.id,'name',mo.name,'price_delta',mo.price_delta)
        ORDER BY mo.sort_order
      ) AS options
      FROM modifier_groups mg
      JOIN modifier_options mo ON mo.modifier_group_id = mg.id
      WHERE mg.menu_item_id = $1
      GROUP BY mg.id
    `, [req.params.id]);

    res.json({ ...rows[0], modifier_groups: mods });
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// PUT /api/menu/items/:id/toggle — Activar/desactivar (admin/manager)
router.put('/items/:id/toggle', authMiddleware, requireRole('admin','manager'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      'UPDATE menu_items SET available = NOT available WHERE id = $1 RETURNING id, name, available',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// PUT /api/menu/items/:id/price — Actualizar precio
router.put('/items/:id/price', authMiddleware, requireRole('admin','manager'), async (req, res) => {
  try {
    const { price } = req.body;
    if (!price || isNaN(price)) return res.status(400).json({ error: 'Precio inválido' });
    const { rows } = await pool.query(
      'UPDATE menu_items SET price = $1 WHERE id = $2 RETURNING id, name, price',
      [parseFloat(price), req.params.id]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

module.exports = router;
