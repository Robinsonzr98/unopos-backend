// routes/orders.js — Ciclo completo de órdenes
const router = require('express').Router();
const pool   = require('../db/pool');
const { authMiddleware, requireRole } = require('../middleware/auth');

// ── HELPER: recalcular totales de una orden ──────────────────
async function recalcOrder(client, orderId) {
  const { rows: items } = await client.query(
    `SELECT SUM(line_total) AS subtotal FROM order_items WHERE order_id = $1`,
    [orderId]
  );
  const { rows: order } = await client.query(
    'SELECT * FROM orders WHERE id = $1', [orderId]
  );
  const o = order[0];
  const subtotal    = parseFloat(items[0].subtotal || 0);
  const discountAmt = subtotal * (parseFloat(o.discount_pct) / 100);
  const taxable     = subtotal - discountAmt;
  const taxAmt      = taxable * parseFloat(o.tax_rate);
  const tipAmt      = taxable * (parseFloat(o.tip_pct) / 100);
  const total       = taxable + taxAmt + tipAmt;

  await client.query(
    `UPDATE orders SET subtotal=$1, discount_amt=$2, tax_amt=$3, tip_amt=$4, total=$5 WHERE id=$6`,
    [subtotal.toFixed(2), discountAmt.toFixed(2), taxAmt.toFixed(2), tipAmt.toFixed(2), total.toFixed(2), orderId]
  );
}

// ── GET /api/orders ─────────────────────────────────────────
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { status, date, limit = 50 } = req.query;
    let query = `
      SELECT o.*, t.number AS table_number, u.name AS server_name,
             COUNT(oi.id) AS item_count
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN users u ON u.id = o.server_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { params.push(status); query += ` AND o.status = $${params.length}`; }
    if (date)   { params.push(date);   query += ` AND DATE(o.created_at) = $${params.length}`; }
    params.push(parseInt(limit));
    query += ` GROUP BY o.id, t.number, u.name ORDER BY o.created_at DESC LIMIT $${params.length}`;

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error obteniendo órdenes' });
  }
});

// ── GET /api/orders/:id ──────────────────────────────────────
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT o.*, t.number AS table_number, u.name AS server_name
      FROM orders o
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      LEFT JOIN users u ON u.id = o.server_id
      WHERE o.id = $1
    `, [req.params.id]);

    if (!rows.length) return res.status(404).json({ error: 'Orden no encontrada' });

    const { rows: items } = await pool.query(`
      SELECT oi.*,
        COALESCE(JSON_AGG(
          JSON_BUILD_OBJECT('group', m.group_name, 'option', m.option_name, 'delta', m.price_delta)
        ) FILTER (WHERE m.id IS NOT NULL), '[]') AS mods
      FROM order_items oi
      LEFT JOIN order_item_mods m ON m.order_item_id = oi.id
      WHERE oi.order_id = $1
      GROUP BY oi.id ORDER BY oi.created_at
    `, [req.params.id]);

    res.json({ ...rows[0], items });
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// ── POST /api/orders — Crear nueva orden ────────────────────
router.post('/', authMiddleware, async (req, res) => {
  const { table_id, type = 'dine_in' } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO orders (table_id, server_id, type, status)
       VALUES ($1, $2, $3, 'open') RETURNING *`,
      [table_id || null, req.user.id, type]
    );
    // Marcar mesa como ocupada
    if (table_id) {
      await client.query(
        `UPDATE restaurant_tables SET status='occupied', server_id=$1 WHERE id=$2`,
        [req.user.id, table_id]
      );
    }
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error creando orden' });
  } finally {
    client.release();
  }
});

// ── POST /api/orders/:id/items — Agregar ítem ───────────────
router.post('/:id/items', authMiddleware, async (req, res) => {
  const { menu_item_id, quantity = 1, mods = [], notes } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Verificar orden abierta
    const { rows: ord } = await client.query(
      'SELECT id FROM orders WHERE id=$1 AND status IN (\'open\',\'sent\')', [req.params.id]
    );
    if (!ord.length) return res.status(400).json({ error: 'Orden cerrada o no existe' });

    // Obtener precio del platillo
    const { rows: mi } = await client.query(
      'SELECT name, price FROM menu_items WHERE id=$1 AND available=TRUE', [menu_item_id]
    );
    if (!mi.length) return res.status(404).json({ error: 'Platillo no encontrado' });

    // Sumar deltas de modificadores
    let modDelta = 0;
    for (const m of mods) {
      const { rows: opt } = await client.query(
        'SELECT price_delta FROM modifier_options WHERE id=$1', [m.option_id]
      );
      if (opt.length) modDelta += parseFloat(opt[0].price_delta);
    }

    const unitPrice = parseFloat(mi[0].price) + modDelta;
    const lineTotal = unitPrice * quantity;

    // Insertar ítem
    const { rows: newItem } = await client.query(
      `INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, line_total, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [req.params.id, menu_item_id, mi[0].name, unitPrice, quantity, lineTotal, notes || null]
    );

    // Insertar modificadores
    for (const m of mods) {
      await client.query(
        `INSERT INTO order_item_mods (order_item_id, group_name, option_name, price_delta)
         VALUES ($1,$2,$3,$4)`,
        [newItem[0].id, m.group_name, m.option_name, m.price_delta || 0]
      );
    }

    // Recalcular totales
    await recalcOrder(client, req.params.id);
    await client.query('COMMIT');

    res.status(201).json(newItem[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error agregando ítem' });
  } finally {
    client.release();
  }
});

// ── DELETE /api/orders/:id/items/:itemId ─────────────────────
router.delete('/:id/items/:itemId', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM order_items WHERE id=$1 AND order_id=$2', [req.params.itemId, req.params.id]);
    await recalcOrder(client, req.params.id);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Error eliminando ítem' });
  } finally {
    client.release();
  }
});

// ── POST /api/orders/:id/send-to-kds ────────────────────────
router.post('/:id/send-to-kds', authMiddleware, async (req, res) => {
  try {
    await pool.query(`
      UPDATE order_items SET sent_to_kds=TRUE, kds_status='cooking'
      WHERE order_id=$1 AND sent_to_kds=FALSE
    `, [req.params.id]);
    await pool.query(
      'UPDATE orders SET status=\'sent\' WHERE id=$1 AND status=\'open\'', [req.params.id]
    );
    res.json({ ok: true, message: 'Enviado a cocina' });
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// ── PUT /api/orders/:id/tip ──────────────────────────────────
router.put('/:id/tip', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { tip_pct = 0 } = req.body;
    await client.query('UPDATE orders SET tip_pct=$1 WHERE id=$2', [tip_pct, req.params.id]);
    await recalcOrder(client, req.params.id);
    await client.query('COMMIT');
    const { rows } = await pool.query('SELECT total, tip_amt FROM orders WHERE id=$1', [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Error' });
  } finally {
    client.release();
  }
});

// ── POST /api/orders/:id/pay ─────────────────────────────────
router.post('/:id/pay', authMiddleware, async (req, res) => {
  const { method, amount, tip_amount = 0, reference } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: ord } = await client.query('SELECT * FROM orders WHERE id=$1', [req.params.id]);
    if (!ord.length) return res.status(404).json({ error: 'Orden no encontrada' });

    // Registrar pago
    await client.query(
      `INSERT INTO payments (order_id, method, amount, tip_amount, reference)
       VALUES ($1,$2,$3,$4,$5)`,
      [req.params.id, method, amount, tip_amount, reference || null]
    );

    // Cerrar orden
    await client.query(
      `UPDATE orders SET status='closed', closed_at=NOW() WHERE id=$1`, [req.params.id]
    );

    // Liberar mesa
    if (ord[0].table_id) {
      await client.query(
        `UPDATE restaurant_tables SET status='dirty', server_id=NULL WHERE id=$1`,
        [ord[0].table_id]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true, message: 'Pago procesado', order_number: ord[0].order_number });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Error procesando pago' });
  } finally {
    client.release();
  }
});

// ── GET /api/orders/kds/active ─── Para KDS ─────────────────
router.get('/kds/active', authMiddleware, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        o.id, o.order_number, t.number AS table_number, o.created_at,
        JSON_AGG(
          JSON_BUILD_OBJECT(
            'id', oi.id, 'name', oi.name, 'quantity', oi.quantity,
            'kds_status', oi.kds_status, 'notes', oi.notes,
            'mods', (
              SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT('group',m.group_name,'option',m.option_name)),'[]')
              FROM order_item_mods m WHERE m.order_item_id = oi.id
            )
          ) ORDER BY oi.created_at
        ) AS items,
        EXTRACT(EPOCH FROM (NOW() - o.created_at))::INT AS elapsed_seconds
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id AND oi.sent_to_kds = TRUE AND oi.kds_status != 'done'
      LEFT JOIN restaurant_tables t ON t.id = o.table_id
      WHERE o.status IN ('sent','open')
      GROUP BY o.id, t.number
      ORDER BY o.created_at
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error KDS' });
  }
});

// ── PUT /api/orders/kds/item/:itemId ─────────────────────────
router.put('/kds/item/:itemId', authMiddleware, async (req, res) => {
  try {
    const { kds_status } = req.body; // cooking | ready | done
    const valid = ['cooking','ready','done'];
    if (!valid.includes(kds_status)) return res.status(400).json({ error: 'Estado inválido' });
    const { rows } = await pool.query(
      'UPDATE order_items SET kds_status=$1 WHERE id=$2 RETURNING id, kds_status',
      [kds_status, req.params.itemId]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// ── GET /api/orders/reports/daily ────────────────────────────
router.get('/reports/daily', authMiddleware, requireRole('admin','manager'), async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const { rows } = await pool.query(`
      SELECT
        COUNT(*)                          AS total_orders,
        SUM(total)                        AS total_sales,
        AVG(total)                        AS avg_check,
        SUM(tip_amt)                      AS total_tips,
        SUM(tax_amt)                      AS total_tax
      FROM orders
      WHERE DATE(created_at) = $1 AND status = 'closed'
    `, [date]);

    const { rows: byMethod } = await pool.query(`
      SELECT method, COUNT(*) AS count, SUM(amount) AS total
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      WHERE DATE(o.created_at) = $1 AND o.status = 'closed'
      GROUP BY method
    `, [date]);

    const { rows: topItems } = await pool.query(`
      SELECT oi.name, SUM(oi.quantity) AS total_sold, SUM(oi.line_total) AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE DATE(o.created_at) = $1 AND o.status = 'closed'
      GROUP BY oi.name
      ORDER BY total_sold DESC
      LIMIT 10
    `, [date]);

    res.json({ date, summary: rows[0], by_method: byMethod, top_items: topItems });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error generando reporte' });
  }
});

module.exports = router;
