// db/setup.js — Script de instalación de la base de datos
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function setup() {
  const pool = new Pool({
    host:     process.env.DB_HOST     || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME     || 'unopos',
    user:     process.env.DB_USER     || 'postgres',
    password: process.env.DB_PASSWORD || '',
  });

  const client = await pool.connect();
  try {
    console.log('\n🚀 Configurando base de datos UnoPOS...\n');

    // 1. Schema
    console.log('📋 Creando tablas...');
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schema);
    console.log('   ✅ Tablas creadas');

    // 2. Seed
    console.log('🌱 Insertando datos de ejemplo...');
    const seed = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');
    await client.query(seed);
    console.log('   ✅ Datos insertados');

    console.log('\n✨ Base de datos lista!\n');
    console.log('   Tablas creadas: users, restaurant_tables, categories,');
    console.log('   menu_items, modifier_groups, modifier_options,');
    console.log('   orders, order_items, order_item_mods, payments\n');

    // Mostrar resumen
    const { rows } = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM users)              AS usuarios,
        (SELECT COUNT(*) FROM restaurant_tables)  AS mesas,
        (SELECT COUNT(*) FROM categories)         AS categorias,
        (SELECT COUNT(*) FROM menu_items)         AS platillos
    `);
    console.log('📊 Resumen:');
    console.log(`   👤 Usuarios:   ${rows[0].usuarios}`);
    console.log(`   🪑 Mesas:      ${rows[0].mesas}`);
    console.log(`   📁 Categorías: ${rows[0].categorias}`);
    console.log(`   🍽️  Platillos:  ${rows[0].platillos}`);
    console.log('\n💡 Usuarios de prueba:');
    console.log('   Admin PIN:   0000');
    console.log('   James PIN:   1234');
    console.log('   Maria PIN:   2345\n');

  } catch (err) {
    console.error('❌ Error durante la instalación:', err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

setup().catch(() => process.exit(1));
