import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'preparing',
  'ready',
  'completed',
  'cancelled',
];

export const ORDER_MODES = ['delivery', 'dine_in', 'pickup'];
export const PAYMENT_METHODS = ['upi', 'card', 'cash'];

export function createDatabase(dbPath) {
  if (dbPath && dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath || ':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      dietary TEXT NOT NULL CHECK (dietary IN ('veg', 'non_veg', 'vegan')),
      spice_level INTEGER NOT NULL DEFAULT 1,
      prep_minutes INTEGER NOT NULL DEFAULT 15,
      rating REAL NOT NULL DEFAULT 4.5,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL,
      variants_json TEXT NOT NULL DEFAULT '[]',
      addons_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat', 'free_delivery')),
      discount_value INTEGER NOT NULL,
      min_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      order_mode TEXT NOT NULL CHECK (order_mode IN ('delivery', 'dine_in', 'pickup')),
      delivery_address TEXT,
      table_number TEXT,
      pickup_slot TEXT,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'card', 'cash')),
      promo_code TEXT,
      subtotal INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      tax_amount INTEGER NOT NULL,
      delivery_fee INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled')),
      estimated_minutes INTEGER NOT NULL DEFAULT 25,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
      item_name TEXT NOT NULL,
      variant_name TEXT,
      addons_json TEXT NOT NULL DEFAULT '[]',
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      instructions TEXT
    );
  `);

  seedIfEmpty(db);

  return {
    raw: db,
    getMenu: () => getMenu(db),
    getMenuItemById: (id) => getMenuItemById(db, id),
    createMenuItem: (payload) => createMenuItem(db, payload),
    toggleMenuItemAvailability: (id, isAvailable) => toggleMenuItemAvailability(db, id, isAvailable),
    deleteMenuItem: (id) => deleteMenuItem(db, id),
    validatePromoCode: (code, subtotal, orderMode) => validatePromoCode(db, code, subtotal, orderMode),
    getActivePromos: () => db.prepare('SELECT code, description, discount_type, discount_value, min_order FROM promo_codes WHERE is_active = 1').all(),
    createOrder: (payload) => createOrder(db, payload),
    getOrders: (filters) => getOrders(db, filters),
    getOrderByNumber: (orderNumber) => getOrderByNumber(db, orderNumber),
    updateOrderStatus: (orderNumber, status) => updateOrderStatus(db, orderNumber, status),
    getKitchenStats: () => getKitchenStats(db),
    close: () => db.close(),
  };
}

const EXTRA_DESSERTS = [
  {
    category_id: 'desserts',
    name: 'Saffron Kesar Rasmalai',
    description: 'Soft cottage cheese patties soaked in chilled saffron-cardamom rabri, topped with pistachios and rose petals.',
    price: 149,
    dietary: 'veg',
    spice_level: 0,
    prep_minutes: 5,
    rating: 4.9,
    is_bestseller: 1,
    image_url: './images/dishes/rasmalai.svg',
    variants: [
      { name: '2 Pieces', priceDelta: 0 },
      { name: '4 Pieces Family Pack', priceDelta: 130 },
    ],
    addons: [{ name: 'Extra Saffron Rabri', price: 40 }],
  },
  {
    category_id: 'desserts',
    name: 'Hot Chocolate Lava Cake',
    description: 'Warm baked dark chocolate cake with a rich molten fudge center, served fresh out of the oven.',
    price: 169,
    dietary: 'veg',
    spice_level: 0,
    prep_minutes: 10,
    rating: 4.9,
    is_bestseller: 1,
    image_url: './images/dishes/choco-lava.svg',
    variants: [
      { name: 'Warm Single Cake', priceDelta: 0 },
      { name: 'With Vanilla Ice Cream', priceDelta: 55 },
    ],
    addons: [{ name: 'Hot Fudge Sauce', price: 35 }],
  },
  {
    category_id: 'desserts',
    name: 'Matka Kulfi Falooda',
    description: 'Slow-reduced malai kulfi served in an earthen matka with rose falooda, sabja seeds, and roasted almonds.',
    price: 139,
    dietary: 'veg',
    spice_level: 0,
    prep_minutes: 5,
    rating: 4.8,
    is_bestseller: 0,
    image_url: './images/dishes/matka-kulfi.svg',
    variants: [
      { name: 'Classic Matka', priceDelta: 0 },
      { name: 'Royal Dry-Fruit Matka', priceDelta: 50 },
    ],
    addons: [{ name: 'Extra Rose Syrup', price: 20 }],
  },
];

function ensureExtraDesserts(db) {
  const existsStmt = db.prepare('SELECT id FROM menu_items WHERE name = ?');
  const insertStmt = db.prepare(`
    INSERT INTO menu_items (
      category_id, name, description, price, dietary, spice_level,
      prep_minutes, rating, is_bestseller, image_url, variants_json, addons_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of EXTRA_DESSERTS) {
    if (!existsStmt.get(item.name)) {
      insertStmt.run(
        item.category_id,
        item.name,
        item.description,
        item.price,
        item.dietary,
        item.spice_level,
        item.prep_minutes,
        item.rating,
        item.is_bestseller,
        item.image_url,
        JSON.stringify(item.variants),
        JSON.stringify(item.addons)
      );
    }
  }
  db.prepare("UPDATE menu_items SET image_url = './images/dishes/crispy-burger.jpg' WHERE name = 'Crispy Peri-Peri Burger'").run();
}

function seedIfEmpty(db) {
  const count = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
  if (count > 0) {
    ensureExtraDesserts(db);
    return;
  }

  const categories = [
    ['pizza_burgers', 'Pizza & Burgers', '🍕', 1],
    ['starters', 'Starters & Kebabs', '🍢', 2],
    ['mains', 'Signature Curries', '🍛', 3],
    ['biryani', 'Biryani & Bowls', '🍚', 4],
    ['breads', 'Tandoori Breads', '🫓', 5],
    ['drinks', 'Coolers & Chai', '🥤', 6],
    ['desserts', 'Desserts', '🍮', 7],
  ];

  const insertCat = db.prepare('INSERT INTO categories (id, name, icon, sort_order) VALUES (?, ?, ?, ?)');
  for (const cat of categories) {
    insertCat.run(...cat);
  }

  const menuItems = [
    {
      category_id: 'starters',
      name: 'Paneer Tikka Angara',
      description: 'Char-grilled cottage cheese cubes marinated in smoked yogurt, Kashmiri chilli, and roasted ajwain.',
      price: 279,
      dietary: 'veg',
      spice_level: 2,
      prep_minutes: 15,
      rating: 4.8,
      is_bestseller: 1,
      image_url: './images/dishes/paneer-tikka.jpg',
      variants: [
        { name: 'Half (6 pcs)', priceDelta: 0 },
        { name: 'Full (10 pcs)', priceDelta: 140 },
      ],
      addons: [
        { name: 'Extra Mint Chutney', price: 25 },
        { name: 'Rumali Roti (1 pc)', price: 45 },
        { name: 'Melted Butter Drizzle', price: 35 },
      ],
    },
    {
      category_id: 'starters',
      name: 'Crispy Corn Salt & Pepper',
      description: 'Golden sweet corn kernels tossed with cracked Tellicherry pepper, spring onions, and burnt garlic.',
      price: 219,
      dietary: 'vegan',
      spice_level: 1,
      prep_minutes: 12,
      rating: 4.6,
      is_bestseller: 0,
      image_url: './images/dishes/crispy-corn.jpg',
      variants: [{ name: 'Regular Bowl', priceDelta: 0 }],
      addons: [{ name: 'Schezwan Dip', price: 30 }],
    },
    {
      category_id: 'starters',
      name: 'Murgh Malai Kebab',
      description: 'Melt-in-mouth chicken morsels marinated in cashew cream, green cardamom, and aged cheddar.',
      price: 329,
      dietary: 'non_veg',
      spice_level: 1,
      prep_minutes: 18,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/chicken-kebab.jpg',
      variants: [
        { name: '6 Pieces', priceDelta: 0 },
        { name: '10 Pieces', priceDelta: 160 },
      ],
      addons: [
        { name: 'Garlic Mayo Dip', price: 30 },
        { name: 'Extra Mint Chutney', price: 25 },
      ],
    },
    {
      category_id: 'mains',
      name: 'Old Delhi Butter Chicken',
      description: 'Tandoor-roasted chicken tikka simmered in velvety heirloom tomato-fenugreek makhani gravy.',
      price: 369,
      dietary: 'non_veg',
      spice_level: 1,
      prep_minutes: 20,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/butter-chicken.jpg',
      variants: [
        { name: 'Half (Boneless)', priceDelta: 0 },
        { name: 'Full Family Bowl', priceDelta: 190 },
      ],
      addons: [
        { name: 'Extra Butter & Cream', price: 40 },
        { name: 'Butter Naan (1 pc)', price: 65 },
      ],
    },
    {
      category_id: 'mains',
      name: 'Dal Makhani Overnight',
      description: 'Black urad lentils slow-simmered for 18 hours with white butter, ginger juliennes, and cream.',
      price: 289,
      dietary: 'veg',
      spice_level: 1,
      prep_minutes: 15,
      rating: 4.8,
      is_bestseller: 1,
      image_url: './images/dishes/dal-makhani.svg',
      variants: [
        { name: 'Regular (350ml)', priceDelta: 0 },
        { name: 'Large (600ml)', priceDelta: 130 },
      ],
      addons: [
        { name: 'Jeera Rice Side', price: 110 },
        { name: 'Garlic Naan (1 pc)', price: 75 },
      ],
    },
    {
      category_id: 'mains',
      name: 'Kadai Paneer Masala',
      description: 'Fresh paneer tossed with charred bell peppers, crushed coriander seeds, and rich onion-tomato masala.',
      price: 309,
      dietary: 'veg',
      spice_level: 2,
      prep_minutes: 16,
      rating: 4.7,
      is_bestseller: 0,
      image_url: './images/dishes/kadai-paneer.jpg',
      variants: [
        { name: 'Regular', priceDelta: 0 },
        { name: 'Large', priceDelta: 140 },
      ],
      addons: [{ name: 'Tandoori Roti (2 pcs)', price: 70 }],
    },
    {
      category_id: 'biryani',
      name: 'Hyderabadi Dum Biryani',
      description: 'Long-grain aged basmati layered with saffron milk, caramelized onions, and fragrant whole spices.',
      price: 349,
      dietary: 'non_veg',
      spice_level: 2,
      prep_minutes: 22,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/dum-biryani.jpg',
      variants: [
        { name: 'Chicken Dum (Single)', priceDelta: 0 },
        { name: 'Chicken Dum (Jumbo)', priceDelta: 180 },
      ],
      addons: [
        { name: 'Burani Raita', price: 45 },
        { name: 'Mirchi Ka Salan', price: 50 },
        { name: 'Boiled Egg (1 pc)', price: 25 },
      ],
    },
    {
      category_id: 'biryani',
      name: 'Subz Zafrani Biryani',
      description: 'Seasonal vegetables, jackfruit & paneer slow-cooked on dum with rosewater and crispy birista.',
      price: 279,
      dietary: 'veg',
      spice_level: 2,
      prep_minutes: 18,
      rating: 4.6,
      is_bestseller: 0,
      image_url: './images/dishes/veg-biryani.jpg',
      variants: [
        { name: 'Single Handi', priceDelta: 0 },
        { name: 'Family Handi', priceDelta: 150 },
      ],
      addons: [
        { name: 'Cucumber Raita', price: 40 },
        { name: 'Roasted Papad', price: 25 },
      ],
    },
    {
      category_id: 'breads',
      name: 'Chilli Garlic Butter Naan',
      description: 'Blistered clay-oven leavened flatbread brushed with roasted garlic, green chilli, and cultured butter.',
      price: 75,
      dietary: 'veg',
      spice_level: 1,
      prep_minutes: 8,
      rating: 4.8,
      is_bestseller: 1,
      image_url: './images/dishes/garlic-naan.jpg',
      variants: [
        { name: '1 Piece', priceDelta: 0 },
        { name: 'Pack of 3', priceDelta: 135 },
      ],
      addons: [{ name: 'Extra White Butter', price: 20 }],
    },
    {
      category_id: 'breads',
      name: 'Flaky Malabar Parotta',
      description: 'Hand-tossed multi-layered crisp griddle bread served piping hot.',
      price: 69,
      dietary: 'vegan',
      spice_level: 0,
      prep_minutes: 10,
      rating: 4.7,
      is_bestseller: 0,
      image_url: './images/dishes/parotta.jpg',
      variants: [
        { name: '1 Piece', priceDelta: 0 },
        { name: 'Pack of 2', priceDelta: 60 },
      ],
      addons: [],
    },
    {
      category_id: 'drinks',
      name: 'Mango Kesar Lassi',
      description: 'Thick churned yogurt blended with Alphonso mango pulp, saffron strands, and crushed pistachios.',
      price: 129,
      dietary: 'veg',
      spice_level: 0,
      prep_minutes: 5,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/mango-lassi.jpg',
      variants: [
        { name: 'Regular (300ml)', priceDelta: 0 },
        { name: 'Tall Kulhad (450ml)', priceDelta: 50 },
      ],
      addons: [{ name: 'Extra Pistachio Topping', price: 25 }],
    },
    {
      category_id: 'drinks',
      name: 'Nimbu Mint Shikanji',
      description: 'Sparkling spiced lemonade with fresh garden mint, black salt, and roasted cumin.',
      price: 89,
      dietary: 'vegan',
      spice_level: 0,
      prep_minutes: 5,
      rating: 4.6,
      is_bestseller: 0,
      image_url: './images/dishes/shikanji.jpg',
      variants: [{ name: 'Chilled Glass', priceDelta: 0 }],
      addons: [{ name: 'Chia Seeds', price: 20 }],
    },
    {
      category_id: 'desserts',
      name: 'Warm Gulab Jamun (2 pcs)',
      description: 'Golden khoya dumplings soaked in cardamom-rose syrup, garnished with silvered almonds.',
      price: 119,
      dietary: 'veg',
      spice_level: 0,
      prep_minutes: 7,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/gulab-jamun.jpg',
      variants: [
        { name: '2 Pieces', priceDelta: 0 },
        { name: 'With Vanilla Ice Cream', priceDelta: 60 },
      ],
      addons: [],
    },
    {
      category_id: 'pizza_burgers',
      name: 'Margherita Wood-Fired Pizza',
      description: 'Hand-stretched Neapolitan crust topped with San Marzano tomato sauce, bubbling mozzarella, and fresh basil.',
      price: 319,
      dietary: 'veg',
      spice_level: 0,
      prep_minutes: 16,
      rating: 4.9,
      is_bestseller: 1,
      image_url: './images/dishes/margherita-pizza.jpg',
      variants: [
        { name: 'Regular (9 inch)', priceDelta: 0 },
        { name: 'Medium (12 inch)', priceDelta: 150 },
      ],
      addons: [
        { name: 'Extra Mozzarella Cheese', price: 65 },
        { name: 'Jalapenos & Olives', price: 45 },
      ],
    },
    {
      category_id: 'pizza_burgers',
      name: 'Crispy Peri-Peri Burger',
      description: 'Crunchy golden patty layered with melted cheddar, crisp iceberg lettuce, tomatoes, and smoky peri-peri sauce.',
      price: 229,
      dietary: 'non_veg',
      spice_level: 2,
      prep_minutes: 14,
      rating: 4.8,
      is_bestseller: 1,
      image_url: './images/dishes/crispy-burger.jpg',
      variants: [
        { name: 'Single Patty', priceDelta: 0 },
        { name: 'Double Cheese Burger', priceDelta: 90 },
      ],
      addons: [
        { name: 'Salted French Fries', price: 85 },
        { name: 'Extra Cheddar Slice', price: 35 },
      ],
    },
    ...EXTRA_DESSERTS,
  ];

  const insertItem = db.prepare(`
    INSERT INTO menu_items (
      category_id, name, description, price, dietary, spice_level,
      prep_minutes, rating, is_bestseller, image_url, variants_json, addons_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of menuItems) {
    insertItem.run(
      item.category_id,
      item.name,
      item.description,
      item.price,
      item.dietary,
      item.spice_level,
      item.prep_minutes,
      item.rating,
      item.is_bestseller,
      item.image_url,
      JSON.stringify(item.variants),
      JSON.stringify(item.addons)
    );
  }

  const promos = [
    ['WELCOME20', '20% off on orders above ₹299', 'percent', 20, 299],
    ['FEAST100', 'Flat ₹100 off on orders above ₹599', 'flat', 100, 599],
    ['FREEDEL', 'Free delivery on any delivery order', 'free_delivery', 40, 0],
  ];
  const insertPromo = db.prepare(
    'INSERT INTO promo_codes (code, description, discount_type, discount_value, min_order) VALUES (?, ?, ?, ?, ?)'
  );
  for (const promo of promos) {
    insertPromo.run(...promo);
  }

  // Seed one sample active order so Kitchen Dashboard isn't empty on first launch
  createOrder(db, {
    customer_name: 'Aarav Sharma',
    customer_phone: '9876543210',
    order_mode: 'dine_in',
    table_number: 'T-04',
    payment_method: 'upi',
    notes: 'Less spicy for butter chicken please',
    items: [
      { menu_item_id: 4, variant_name: 'Half (Boneless)', addons: ['Butter Naan (1 pc)'], quantity: 1 },
      { menu_item_id: 11, variant_name: 'Regular (300ml)', addons: [], quantity: 2 },
    ],
  });
}

function hydrateMenuItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    category_id: row.category_id,
    name: row.name,
    description: row.description,
    price: row.price,
    dietary: row.dietary,
    spice_level: row.spice_level,
    prep_minutes: row.prep_minutes,
    rating: row.rating,
    is_bestseller: Boolean(row.is_bestseller),
    is_available: Boolean(row.is_available),
    image_url: row.image_url,
    variants: JSON.parse(row.variants_json || '[]'),
    addons: JSON.parse(row.addons_json || '[]'),
    created_at: row.created_at,
  };
}

function getMenu(db) {
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all();
  const rows = db.prepare('SELECT * FROM menu_items ORDER BY is_bestseller DESC, id ASC').all();
  const promos = db.prepare('SELECT code, description, discount_type, discount_value, min_order FROM promo_codes WHERE is_active = 1').all();
  return {
    categories,
    items: rows.map(hydrateMenuItem),
    promos,
  };
}

function getMenuItemById(db, id) {
  const row = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  return hydrateMenuItem(row);
}

function createMenuItem(db, payload) {
  const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(payload.category_id);
  if (!category) {
    throw new Error('Invalid category_id');
  }
  const stmt = db.prepare(`
    INSERT INTO menu_items (
      category_id, name, description, price, dietary, spice_level,
      prep_minutes, rating, is_bestseller, is_available, image_url, variants_json, addons_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    payload.category_id,
    payload.name.trim(),
    (payload.description || 'Chef special freshly prepared to order.').trim(),
    Math.round(Number(payload.price)),
    payload.dietary || 'veg',
    Number(payload.spice_level ?? 1),
    Number(payload.prep_minutes ?? 15),
    4.7,
    payload.is_bestseller ? 1 : 0,
    1,
    payload.image_url || '/images/dishes/custom-dish.svg',
    JSON.stringify(Array.isArray(payload.variants) ? payload.variants : [{ name: 'Regular', priceDelta: 0 }]),
    JSON.stringify(Array.isArray(payload.addons) ? payload.addons : [])
  );
  return getMenuItemById(db, info.lastInsertRowid);
}

function toggleMenuItemAvailability(db, id, isAvailable) {
  const info = db.prepare('UPDATE menu_items SET is_available = ? WHERE id = ?').run(isAvailable ? 1 : 0, id);
  if (info.changes === 0) return null;
  return getMenuItemById(db, id);
}

function deleteMenuItem(db, id) {
  const info = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
  return info.changes > 0;
}

function validatePromoCode(db, code, subtotal, orderMode = 'delivery') {
  if (!code || !code.trim()) {
    return { valid: false, message: 'Enter a promo code' };
  }
  const normalized = code.trim().toUpperCase();
  const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(normalized);
  if (!promo) {
    return { valid: false, message: 'Invalid or expired promo code' };
  }
  if (subtotal < promo.min_order) {
    return { valid: false, message: `Minimum order ₹${promo.min_order} required for ${promo.code}` };
  }
  if (promo.discount_type === 'free_delivery' && orderMode !== 'delivery') {
    return { valid: false, message: 'FREEDEL applies only to delivery orders' };
  }

  let discount = 0;
  let freeDelivery = false;
  if (promo.discount_type === 'percent') {
    discount = Math.round((subtotal * promo.discount_value) / 100);
  } else if (promo.discount_type === 'flat') {
    discount = Math.min(subtotal, promo.discount_value);
  } else if (promo.discount_type === 'free_delivery') {
    freeDelivery = true;
  }

  return {
    valid: true,
    code: promo.code,
    description: promo.description,
    discount,
    freeDelivery,
  };
}

function computeDeliveryFee(orderMode, subtotal, freeDeliveryPromo) {
  if (orderMode !== 'delivery') return 0;
  if (freeDeliveryPromo || subtotal >= 499) return 0;
  return 40;
}

function createOrder(db, payload) {
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('Order must include at least one item');
  }

  let subtotal = 0;
  let maxPrep = 10;
  const resolvedItems = [];

  for (const reqItem of payload.items) {
    const qty = Math.max(1, Math.min(50, Math.round(Number(reqItem.quantity || 1))));
    const menuItem = getMenuItemById(db, reqItem.menu_item_id);
    if (!menuItem) {
      throw new Error(`Menu item ${reqItem.menu_item_id} not found`);
    }
    if (!menuItem.is_available) {
      throw new Error(`${menuItem.name} is currently out of stock`);
    }

    let variantPriceDelta = 0;
    let chosenVariant = null;
    if (reqItem.variant_name && menuItem.variants.length > 0) {
      const foundVariant = menuItem.variants.find((v) => v.name === reqItem.variant_name);
      if (foundVariant) {
        chosenVariant = foundVariant.name;
        variantPriceDelta = Number(foundVariant.priceDelta || 0);
      }
    } else if (menuItem.variants.length > 0) {
      chosenVariant = menuItem.variants[0].name;
      variantPriceDelta = Number(menuItem.variants[0].priceDelta || 0);
    }

    const chosenAddons = [];
    let addonsTotal = 0;
    if (Array.isArray(reqItem.addons)) {
      for (const addonName of reqItem.addons) {
        const foundAddon = menuItem.addons.find((a) => a.name === addonName);
        if (foundAddon) {
          chosenAddons.push({ name: foundAddon.name, price: Number(foundAddon.price) });
          addonsTotal += Number(foundAddon.price);
        }
      }
    }

    const unitPrice = menuItem.price + variantPriceDelta + addonsTotal;
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    if (menuItem.prep_minutes > maxPrep) {
      maxPrep = menuItem.prep_minutes;
    }

    resolvedItems.push({
      menu_item_id: menuItem.id,
      item_name: menuItem.name,
      variant_name: chosenVariant,
      addons: chosenAddons,
      unit_price: unitPrice,
      quantity: qty,
      line_total: lineTotal,
      instructions: reqItem.instructions ? String(reqItem.instructions).trim().slice(0, 140) : null,
    });
  }

  const orderMode = ORDER_MODES.includes(payload.order_mode) ? payload.order_mode : 'delivery';
  let promoCode = null;
  let discountAmount = 0;
  let freeDelivery = false;

  if (payload.promo_code) {
    const promoResult = validatePromoCode(db, payload.promo_code, subtotal, orderMode);
    if (promoResult.valid) {
      promoCode = promoResult.code;
      discountAmount = promoResult.discount;
      freeDelivery = promoResult.freeDelivery;
    }
  }

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(discountedSubtotal * 0.05); // 5% restaurant GST
  const deliveryFee = computeDeliveryFee(orderMode, subtotal, freeDelivery);
  const totalAmount = discountedSubtotal + taxAmount + deliveryFee;
  const estimatedMinutes = orderMode === 'delivery' ? maxPrep + 15 : maxPrep + 5;

  const rand = Math.floor(1000 + Math.random() * 9000);
  const orderNumber = `ZK-${rand}-${Date.now().toString().slice(-3)}`;

  db.exec('BEGIN');
  try {
    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_number, customer_name, customer_phone, order_mode,
        delivery_address, table_number, pickup_slot, payment_method,
        promo_code, subtotal, discount_amount, tax_amount, delivery_fee,
        total_amount, notes, status, estimated_minutes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?)
    `);

    const info = insertOrder.run(
      orderNumber,
      payload.customer_name.trim(),
      payload.customer_phone.trim(),
      orderMode,
      payload.delivery_address ? payload.delivery_address.trim() : null,
      payload.table_number ? payload.table_number.trim() : null,
      payload.pickup_slot ? payload.pickup_slot.trim() : null,
      PAYMENT_METHODS.includes(payload.payment_method) ? payload.payment_method : 'upi',
      promoCode,
      subtotal,
      discountAmount,
      taxAmount,
      deliveryFee,
      totalAmount,
      payload.notes ? payload.notes.trim().slice(0, 300) : null,
      estimatedMinutes
    );

    const orderId = info.lastInsertRowid;
    const insertLine = db.prepare(`
      INSERT INTO order_items (
        order_id, menu_item_id, item_name, variant_name,
        addons_json, unit_price, quantity, line_total, instructions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const line of resolvedItems) {
      insertLine.run(
        orderId,
        line.menu_item_id,
        line.item_name,
        line.variant_name,
        JSON.stringify(line.addons),
        line.unit_price,
        line.quantity,
        line.line_total,
        line.instructions
      );
    }

    db.exec('COMMIT');
    return getOrderByNumber(db, orderNumber);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function hydrateOrder(db, orderRow) {
  if (!orderRow) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(orderRow.id);
  return {
    ...orderRow,
    items: items.map((item) => ({
      ...item,
      addons: JSON.parse(item.addons_json || '[]'),
    })),
  };
}

function getOrderByNumber(db, orderNumber) {
  const row = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  return hydrateOrder(db, row);
}

function getOrders(db, filters = {}) {
  const conditions = [];
  const params = [];
  if (filters.status && ORDER_STATUSES.includes(filters.status)) {
    conditions.push('status = ?');
    params.push(filters.status);
  }
  if (filters.phone) {
    conditions.push('customer_phone LIKE ?');
    params.push(`%${filters.phone.trim()}%`);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(100, Math.max(1, Number(filters.limit || 50)));
  const rows = db.prepare(`SELECT * FROM orders ${whereClause} ORDER BY id DESC LIMIT ?`).all(...params, limit);
  return rows.map((row) => hydrateOrder(db, row));
}

function updateOrderStatus(db, orderNumber, status) {
  if (!ORDER_STATUSES.includes(status)) {
    throw new Error('Invalid order status');
  }
  const info = db
    .prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE order_number = ?")
    .run(status, orderNumber);
  if (info.changes === 0) return null;
  return getOrderByNumber(db, orderNumber);
}

function getKitchenStats(db) {
  const totals = db
    .prepare(`
      SELECT
        COUNT(*) AS total_orders,
        SUM(CASE WHEN status IN ('placed', 'confirmed', 'preparing', 'ready') THEN 1 ELSE 0 END) AS active_orders,
        SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END) AS total_revenue,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_orders
      FROM orders
    `)
    .get();
  return {
    total_orders: totals.total_orders || 0,
    active_orders: totals.active_orders || 0,
    total_revenue: totals.total_revenue || 0,
    completed_orders: totals.completed_orders || 0,
  };
}
