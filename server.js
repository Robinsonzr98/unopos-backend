// server.js — Servidor principal UnoPOS
require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app = express();

// ── MIDDLEWARES ──────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET','POST','PUT','DELETE','PATCH'],
  allowedHeaders: ['Content-Type','Authorization'],
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir el frontend estático desde /frontend
app.use(express.static(path.join(__dirname, '../frontend')));

// ── RUTAS API ────────────────────────────────────────────────
app.use('/api/auth',   require('./routes/auth'));
app.use('/api/menu',   require('./routes/menu'));
app.use('/api/tables', require('./routes/tables'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin',  require('./routes/admin'));

// ── HEALTH CHECK ─────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', time: new Date().toISOString() });
});

// ── CATCH-ALL: devolver el frontend para rutas SPA ───────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ── ERROR HANDLER ────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('❌ Error no manejado:', err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// ── INICIAR SERVIDOR ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║         UnoPOS Server v1.0.0         ║');
  console.log('╚══════════════════════════════════════╝');
  console.log(`\n  🚀 Servidor corriendo en:`);
  console.log(`     http://localhost:${PORT}`);
  console.log(`\n  📡 API disponible en:`);
  console.log(`     http://localhost:${PORT}/api`);
  console.log(`\n  🗄️  Base de datos:`);
  console.log(`     ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`);
  console.log('\n  Presiona Ctrl+C para detener\n');
});

module.exports = app;
