-- ============================================================
--  UnoPOS - Seed Data (datos de ejemplo)
-- ============================================================

-- SETTINGS
INSERT INTO settings VALUES
  ('restaurant_name',  'My Restaurant'),
  ('tax_rate',         '0.08875'),
  ('currency',         'USD'),
  ('receipt_footer',   'Thank you for dining with us!'),
  ('timezone',         'America/New_York');

-- USERS
INSERT INTO users (name, pin, role) VALUES
  ('Admin',    '0000', 'admin'),
  ('James R.', '1234', 'manager'),
  ('Maria G.', '2345', 'server'),
  ('Carlos M.','3456', 'server'),
  ('Ana P.',   '4567', 'cashier');

-- TABLES
INSERT INTO restaurant_tables (number, seats, section, status, server_id) VALUES
  (1,  2, 'Main',  'available', NULL),
  (2,  4, 'Main',  'occupied',  3),
  (3,  4, 'Main',  'available', NULL),
  (4,  6, 'Main',  'occupied',  2),
  (5,  2, 'Main',  'reserved',  NULL),
  (6,  4, 'Main',  'available', NULL),
  (7,  8, 'Main',  'occupied',  4),
  (8,  4, 'Main',  'dirty',     NULL),
  (9,  2, 'Main',  'available', NULL),
  (10, 4, 'Main',  'occupied',  2),
  (11, 2, 'Patio', 'available', NULL),
  (12, 4, 'Patio', 'occupied',  3),
  (13, 4, 'Patio', 'available', NULL),
  (14, 2, 'Patio', 'reserved',  NULL);

-- CATEGORIES
INSERT INTO categories (name, emoji, sort_order) VALUES
  ('Appetizers', '🥗', 1),
  ('Mains',      '🍖', 2),
  ('Burgers',    '🍔', 3),
  ('Pizza',      '🍕', 4),
  ('Drinks',     '🥤', 5),
  ('Desserts',   '🍰', 6);

-- MENU ITEMS
INSERT INTO menu_items (category_id, name, description, price, emoji, tags) VALUES
  -- Appetizers (cat 1)
  (1, 'Mozzarella Sticks',  'Crispy breaded, marinara sauce',          10.99, '🧀', ARRAY['veg']),
  (1, 'Buffalo Wings',      '12 pcs, ranch dipping sauce',             14.99, '🍗', ARRAY['hot','pop']),
  (1, 'Loaded Nachos',      'Jalapeños, cheese, guacamole',            12.99, '🌮', ARRAY['veg','hot']),
  (1, 'Shrimp Cocktail',    'Jumbo shrimp, cocktail sauce',            16.99, '🦐', ARRAY[]::text[]),
  -- Mains (cat 2)
  (2, 'BBQ Baby Ribs',      'Half rack, coleslaw & fries',             28.99, '🥩', ARRAY['pop']),
  (2, 'Grilled Salmon',     'Lemon butter, seasonal veg',              24.99, '🐟', ARRAY[]::text[]),
  (2, 'Chicken Alfredo',    'Fettuccine, parmesan cream',              18.99, '🍝', ARRAY[]::text[]),
  (2, 'NY Strip Steak',     '12oz USDA Choice, choice of side',        34.99, '🥩', ARRAY['pop']),
  -- Burgers (cat 3)
  (3, 'Classic Burger',     'LTO, american cheese',                    15.99, '🍔', ARRAY[]::text[]),
  (3, 'Bacon Smash',        'Double smash patty, crispy bacon',        17.99, '🍔', ARRAY['pop']),
  (3, 'Veggie Burger',      'Black bean patty, avocado',               14.99, '🥑', ARRAY['veg']),
  (3, 'Mushroom Swiss',     'Sautéed mushrooms, gruyère',              16.99, '🍄', ARRAY[]::text[]),
  -- Pizza (cat 4)
  (4, 'Margherita',         'San Marzano tomato, fresh basil',         17.99, '🍕', ARRAY['veg']),
  (4, 'Pepperoni',          'Double pepperoni, mozzarella',            19.99, '🍕', ARRAY['pop']),
  (4, 'BBQ Chicken',        'BBQ base, red onion, cilantro',           20.99, '🍕', ARRAY[]::text[]),
  -- Drinks (cat 5)
  (5, 'Fountain Soda',      'Pepsi, Sierra Mist, Dr Pepper',            3.99, '🥤', ARRAY[]::text[]),
  (5, 'Craft Beer',         'Local IPA, Lager, or Stout',               7.99, '🍺', ARRAY[]::text[]),
  (5, 'House Wine',         'Glass — Red, White, or Rosé',              9.99, '🍷', ARRAY[]::text[]),
  (5, 'Fresh Lemonade',     'Hand-squeezed, mint optional',             4.99, '🍋', ARRAY['veg']),
  -- Desserts (cat 6)
  (6, 'NY Cheesecake',      'Graham crust, berry compote',              8.99, '🍰', ARRAY['veg','pop']),
  (6, 'Brownie Sundae',     'Warm brownie, vanilla ice cream',          9.99, '🍫', ARRAY['veg']),
  (6, 'Apple Pie',          'À la mode, caramel drizzle',               7.99, '🥧', ARRAY['veg']);

-- MODIFIER GROUPS + OPTIONS
-- Buffalo Wings (item id=2)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (2, 'Heat Level', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (1,'Mild',0),(1,'Medium',1),(1,'Hot 🔥',2),(1,'Extra Hot 🔥🔥',3);
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (2, 'Dipping Sauce', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (2,'Ranch',0),(2,'Blue Cheese',1),(2,'Honey Mustard',2);

-- Grilled Salmon (item id=6)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (6, 'Temperature', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (3,'Rare',0),(3,'Medium',1),(3,'Well Done',2);
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (6, 'Side', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (4,'Steamed Veg',0),(4,'Mashed Potato',1),(4,'Rice',2);

-- NY Strip Steak (item id=8)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (8, 'Temperature', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (5,'Rare',0),(5,'Med-Rare',1),(5,'Medium',2),(5,'Med-Well',3),(5,'Well Done',4);
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (8, 'Side', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (6,'Fries',0),(6,'Baked Potato',1),(6,'Asparagus',2);

-- Classic Burger (item id=9)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (9, 'Doneness', true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (7,'Med-Rare',0),(7,'Medium',1),(7,'Well Done',2);
INSERT INTO modifier_groups (menu_item_id, name, required, multi_select) VALUES (9, 'Extras', false, true);
INSERT INTO modifier_options (modifier_group_id, name, price_delta, sort_order) VALUES
  (8,'Add Bacon',2.00,0),(8,'Add Avocado',2.00,1),(8,'Double Patty',4.00,2);

-- Pizza sizes (Margherita=13, Pepperoni=14, BBQ=15)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (13,'Size',true),(14,'Size',true),(15,'Size',true);
INSERT INTO modifier_options (modifier_group_id, name, price_delta, sort_order) VALUES
  (9,'10" Personal',0,0),(9,'14" Regular',0,1),(9,'18" Large',5.00,2),
  (10,'10" Personal',0,0),(10,'14" Regular',0,1),(10,'18" Large',5.00,2),
  (11,'10" Personal',0,0),(11,'14" Regular',0,1),(11,'18" Large',5.00,2);
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (13,'Crust',true),(14,'Crust',true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (12,'Thin',0),(12,'Regular',1),(12,'Thick',2),
  (13,'Thin',0),(13,'Regular',1),(13,'Thick',2);

-- Fountain Soda (item id=16)
INSERT INTO modifier_groups (menu_item_id, name, required) VALUES (16,'Type',true),(16,'Size',true);
INSERT INTO modifier_options (modifier_group_id, name, sort_order) VALUES
  (14,'Pepsi',0),(14,'Diet Pepsi',1),(14,'Sierra Mist',2),(14,'Dr Pepper',3),
  (15,'Small',0),(15,'Medium',1),(15,'Large',2);
