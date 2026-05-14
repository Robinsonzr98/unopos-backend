-- ============================================================
--  UnoPOS - Database Schema
--  PostgreSQL 14+
-- ============================================================

-- Limpiar si existe
DROP TABLE IF EXISTS payments          CASCADE;
DROP TABLE IF EXISTS order_item_mods   CASCADE;
DROP TABLE IF EXISTS order_items       CASCADE;
DROP TABLE IF EXISTS orders            CASCADE;
DROP TABLE IF EXISTS modifier_options  CASCADE;
DROP TABLE IF EXISTS modifier_groups   CASCADE;
DROP TABLE IF EXISTS menu_items        CASCADE;
DROP TABLE IF EXISTS categories        CASCADE;
DROP TABLE IF EXISTS restaurant_tables CASCADE;
DROP TABLE IF EXISTS users             CASCADE;
DROP TABLE IF EXISTS settings          CASCADE;

-- ============================================================
-- SETTINGS
-- ============================================================
CREATE TABLE settings (
  key   VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL
);

-- ============================================================
-- USERS (empleados)
-- ============================================================
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  pin           VARCHAR(6) NOT NULL,          -- PIN de 4-6 dígitos
  role          VARCHAR(20) NOT NULL DEFAULT 'server', -- admin | manager | server | cashier
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLES (mesas)
-- ============================================================
CREATE TABLE restaurant_tables (
  id         SERIAL PRIMARY KEY,
  number     INTEGER NOT NULL UNIQUE,
  seats      INTEGER NOT NULL DEFAULT 4,
  section    VARCHAR(50) NOT NULL DEFAULT 'Main',  -- Main | Patio | Bar
  status     VARCHAR(20) NOT NULL DEFAULT 'available', -- available | occupied | reserved | dirty
  server_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- CATEGORIES
-- ============================================================
CREATE TABLE categories (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  emoji      VARCHAR(10)  NOT NULL DEFAULT '🍽️',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============================================================
-- MENU ITEMS
-- ============================================================
CREATE TABLE menu_items (
  id            SERIAL PRIMARY KEY,
  category_id   INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name          VARCHAR(150) NOT NULL,
  description   TEXT,
  price         NUMERIC(10,2) NOT NULL,
  emoji         VARCHAR(10)   NOT NULL DEFAULT '🍽️',
  tags          TEXT[]        NOT NULL DEFAULT '{}',  -- veg, hot, pop
  available     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- MODIFIER GROUPS (ej: "Temperatura", "Tamaño", "Extras")
-- ============================================================
CREATE TABLE modifier_groups (
  id           SERIAL PRIMARY KEY,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name         VARCHAR(100) NOT NULL,
  required     BOOLEAN NOT NULL DEFAULT FALSE,
  multi_select BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============================================================
-- MODIFIER OPTIONS (ej: "Rare", "Med-Rare", "Medium")
-- ============================================================
CREATE TABLE modifier_options (
  id                  SERIAL PRIMARY KEY,
  modifier_group_id   INTEGER NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
  name                VARCHAR(100) NOT NULL,
  price_delta         NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  sort_order          INTEGER NOT NULL DEFAULT 0
);

-- ============================================================
-- ORDERS
-- ============================================================
CREATE TABLE orders (
  id            SERIAL PRIMARY KEY,
  order_number  VARCHAR(10) NOT NULL UNIQUE,
  table_id      INTEGER REFERENCES restaurant_tables(id) ON DELETE SET NULL,
  server_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'open', -- open | sent | ready | closed | void
  type          VARCHAR(20) NOT NULL DEFAULT 'dine_in', -- dine_in | takeout | delivery | online
  subtotal      NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  discount_pct  NUMERIC(5,2)  NOT NULL DEFAULT 0.00,
  discount_amt  NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  tax_rate      NUMERIC(5,4)  NOT NULL DEFAULT 0.08875,
  tax_amt       NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  tip_pct       NUMERIC(5,2)  NOT NULL DEFAULT 0.00,
  tip_amt       NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  total         NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at     TIMESTAMPTZ
);

-- ============================================================
-- ORDER ITEMS
-- ============================================================
CREATE TABLE order_items (
  id           SERIAL PRIMARY KEY,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  name         VARCHAR(150) NOT NULL,  -- snapshot del nombre
  unit_price   NUMERIC(10,2) NOT NULL,
  quantity     INTEGER NOT NULL DEFAULT 1,
  line_total   NUMERIC(10,2) NOT NULL,
  sent_to_kds  BOOLEAN NOT NULL DEFAULT FALSE,
  kds_status   VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | cooking | ready | done
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ORDER ITEM MODIFIERS
-- ============================================================
CREATE TABLE order_item_mods (
  id            SERIAL PRIMARY KEY,
  order_item_id INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  group_name    VARCHAR(100) NOT NULL,
  option_name   VARCHAR(100) NOT NULL,
  price_delta   NUMERIC(10,2) NOT NULL DEFAULT 0.00
);

-- ============================================================
-- PAYMENTS
-- ============================================================
CREATE TABLE payments (
  id             SERIAL PRIMARY KEY,
  order_id       INTEGER NOT NULL REFERENCES orders(id),
  method         VARCHAR(30) NOT NULL, -- card | cash | apple_pay | google_pay | gift_card | loyalty | split
  amount         NUMERIC(10,2) NOT NULL,
  tip_amount     NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  reference      VARCHAR(100),          -- transaction ID del procesador
  status         VARCHAR(20) NOT NULL DEFAULT 'completed', -- completed | refunded | voided
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- ÍNDICES
-- ============================================================
CREATE INDEX idx_orders_status     ON orders(status);
CREATE INDEX idx_orders_created    ON orders(created_at);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_kds   ON order_items(kds_status) WHERE sent_to_kds = TRUE;
CREATE INDEX idx_menu_category     ON menu_items(category_id);

-- ============================================================
-- FUNCIÓN: auto-actualizar updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_orders_updated
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_tables_updated
  BEFORE UPDATE ON restaurant_tables
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- FUNCIÓN: generar order_number
-- ============================================================
CREATE SEQUENCE order_number_seq START 1001;

CREATE OR REPLACE FUNCTION generate_order_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    NEW.order_number := '#' || LPAD(nextval('order_number_seq')::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_order_number
  BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION generate_order_number();
