// Dual-mode API client:
// - Uses real Node.js + SQLite backend (/api/*) when running locally or on a Node host.
// - Automatically falls back to a full LocalStorage engine when hosted on static GitHub Pages.

const LS_MENU_KEY = 'zaika_static_menu_v4';
const LS_ORDERS_KEY = 'zaika_static_orders_v1';

const SEED_CATEGORIES = [
  { id: 'pizza_burgers', name: 'Pizza & Burgers', icon: '🍕', sort_order: 1 },
  { id: 'starters', name: 'Starters & Kebabs', icon: '🍢', sort_order: 2 },
  { id: 'mains', name: 'Signature Curries', icon: '🍛', sort_order: 3 },
  { id: 'biryani', name: 'Biryani & Bowls', icon: '🍚', sort_order: 4 },
  { id: 'breads', name: 'Tandoori Breads', icon: '🫓', sort_order: 5 },
  { id: 'drinks', name: 'Coolers & Chai', icon: '🥤', sort_order: 6 },
  { id: 'desserts', name: 'Desserts', icon: '🍮', sort_order: 7 },
];

const SEED_ITEMS = [
  {
    id: 1, category_id: 'starters', name: 'Paneer Tikka Angara',
    description: 'Char-grilled cottage cheese cubes marinated in smoked yogurt, Kashmiri chilli, and roasted ajwain.',
    price: 279, dietary: 'veg', spice_level: 2, prep_minutes: 15, rating: 4.8, is_bestseller: true, is_available: true,
    image_url: './images/dishes/paneer-tikka.jpg',
    variants: [{ name: 'Half (6 pcs)', priceDelta: 0 }, { name: 'Full (10 pcs)', priceDelta: 140 }],
    addons: [{ name: 'Extra Mint Chutney', price: 25 }, { name: 'Rumali Roti (1 pc)', price: 45 }, { name: 'Melted Butter Drizzle', price: 35 }],
  },
  {
    id: 2, category_id: 'starters', name: 'Crispy Corn Salt & Pepper',
    description: 'Golden sweet corn kernels tossed with cracked Tellicherry pepper, spring onions, and burnt garlic.',
    price: 219, dietary: 'vegan', spice_level: 1, prep_minutes: 12, rating: 4.6, is_bestseller: false, is_available: true,
    image_url: './images/dishes/crispy-corn.jpg',
    variants: [{ name: 'Regular Bowl', priceDelta: 0 }],
    addons: [{ name: 'Schezwan Dip', price: 30 }],
  },
  {
    id: 3, category_id: 'starters', name: 'Murgh Malai Kebab',
    description: 'Melt-in-mouth chicken morsels marinated in cashew cream, green cardamom, and aged cheddar.',
    price: 329, dietary: 'non_veg', spice_level: 1, prep_minutes: 18, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/chicken-kebab.jpg',
    variants: [{ name: '6 Pieces', priceDelta: 0 }, { name: '10 Pieces', priceDelta: 160 }],
    addons: [{ name: 'Garlic Mayo Dip', price: 30 }, { name: 'Extra Mint Chutney', price: 25 }],
  },
  {
    id: 4, category_id: 'mains', name: 'Old Delhi Butter Chicken',
    description: 'Tandoor-roasted chicken tikka simmered in velvety heirloom tomato-fenugreek makhani gravy.',
    price: 369, dietary: 'non_veg', spice_level: 1, prep_minutes: 20, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/butter-chicken.jpg',
    variants: [{ name: 'Half (Boneless)', priceDelta: 0 }, { name: 'Full Family Bowl', priceDelta: 190 }],
    addons: [{ name: 'Extra Butter & Cream', price: 40 }, { name: 'Butter Naan (1 pc)', price: 65 }],
  },
  {
    id: 5, category_id: 'mains', name: 'Dal Makhani Overnight',
    description: 'Black urad lentils slow-simmered for 18 hours with white butter, ginger juliennes, and cream.',
    price: 289, dietary: 'veg', spice_level: 1, prep_minutes: 15, rating: 4.8, is_bestseller: true, is_available: true,
    image_url: './images/dishes/dal-makhani.svg',
    variants: [{ name: 'Regular (350ml)', priceDelta: 0 }, { name: 'Large (600ml)', priceDelta: 130 }],
    addons: [{ name: 'Jeera Rice Side', price: 110 }, { name: 'Garlic Naan (1 pc)', price: 75 }],
  },
  {
    id: 6, category_id: 'mains', name: 'Kadai Paneer Masala',
    description: 'Fresh paneer tossed with charred bell peppers, crushed coriander seeds, and rich onion-tomato masala.',
    price: 309, dietary: 'veg', spice_level: 2, prep_minutes: 16, rating: 4.7, is_bestseller: false, is_available: true,
    image_url: './images/dishes/kadai-paneer.jpg',
    variants: [{ name: 'Regular', priceDelta: 0 }, { name: 'Large', priceDelta: 140 }],
    addons: [{ name: 'Tandoori Roti (2 pcs)', price: 70 }],
  },
  {
    id: 7, category_id: 'biryani', name: 'Hyderabadi Dum Biryani',
    description: 'Long-grain aged basmati layered with saffron milk, caramelized onions, and fragrant whole spices.',
    price: 349, dietary: 'non_veg', spice_level: 2, prep_minutes: 22, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/dum-biryani.jpg',
    variants: [{ name: 'Chicken Dum (Single)', priceDelta: 0 }, { name: 'Chicken Dum (Jumbo)', priceDelta: 180 }],
    addons: [{ name: 'Burani Raita', price: 45 }, { name: 'Mirchi Ka Salan', price: 50 }, { name: 'Boiled Egg (1 pc)', price: 25 }],
  },
  {
    id: 8, category_id: 'biryani', name: 'Subz Zafrani Biryani',
    description: 'Seasonal vegetables, jackfruit & paneer slow-cooked on dum with rosewater and crispy birista.',
    price: 279, dietary: 'veg', spice_level: 2, prep_minutes: 18, rating: 4.6, is_bestseller: false, is_available: true,
    image_url: './images/dishes/veg-biryani.jpg',
    variants: [{ name: 'Single Handi', priceDelta: 0 }, { name: 'Family Handi', priceDelta: 150 }],
    addons: [{ name: 'Cucumber Raita', price: 40 }, { name: 'Roasted Papad', price: 25 }],
  },
  {
    id: 9, category_id: 'breads', name: 'Chilli Garlic Butter Naan',
    description: 'Blistered clay-oven leavened flatbread brushed with roasted garlic, green chilli, and cultured butter.',
    price: 75, dietary: 'veg', spice_level: 1, prep_minutes: 8, rating: 4.8, is_bestseller: true, is_available: true,
    image_url: './images/dishes/garlic-naan.jpg',
    variants: [{ name: '1 Piece', priceDelta: 0 }, { name: 'Pack of 3', priceDelta: 135 }],
    addons: [{ name: 'Extra White Butter', price: 20 }],
  },
  {
    id: 10, category_id: 'breads', name: 'Flaky Malabar Parotta',
    description: 'Hand-tossed multi-layered crisp griddle bread served piping hot.',
    price: 69, dietary: 'vegan', spice_level: 0, prep_minutes: 10, rating: 4.7, is_bestseller: false, is_available: true,
    image_url: './images/dishes/parotta.jpg',
    variants: [{ name: '1 Piece', priceDelta: 0 }, { name: 'Pack of 2', priceDelta: 60 }],
    addons: [],
  },
  {
    id: 11, category_id: 'drinks', name: 'Mango Kesar Lassi',
    description: 'Thick churned yogurt blended with Alphonso mango pulp, saffron strands, and crushed pistachios.',
    price: 129, dietary: 'veg', spice_level: 0, prep_minutes: 5, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/mango-lassi.jpg',
    variants: [{ name: 'Regular (300ml)', priceDelta: 0 }, { name: 'Tall Kulhad (450ml)', priceDelta: 50 }],
    addons: [{ name: 'Extra Pistachio Topping', price: 25 }],
  },
  {
    id: 12, category_id: 'drinks', name: 'Nimbu Mint Shikanji',
    description: 'Sparkling spiced lemonade with fresh garden mint, black salt, and roasted cumin.',
    price: 89, dietary: 'vegan', spice_level: 0, prep_minutes: 5, rating: 4.6, is_bestseller: false, is_available: true,
    image_url: './images/dishes/shikanji.jpg',
    variants: [{ name: 'Chilled Glass', priceDelta: 0 }],
    addons: [{ name: 'Chia Seeds', price: 20 }],
  },
  {
    id: 13, category_id: 'desserts', name: 'Warm Gulab Jamun (2 pcs)',
    description: 'Golden khoya dumplings soaked in cardamom-rose syrup, garnished with silvered almonds.',
    price: 119, dietary: 'veg', spice_level: 0, prep_minutes: 7, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/gulab-jamun.jpg',
    variants: [{ name: '2 Pieces', priceDelta: 0 }, { name: 'With Vanilla Ice Cream', priceDelta: 60 }],
    addons: [],
  },
  {
    id: 14, category_id: 'pizza_burgers', name: 'Margherita Wood-Fired Pizza',
    description: 'Hand-stretched Neapolitan crust topped with San Marzano tomato sauce, bubbling mozzarella, and fresh basil.',
    price: 319, dietary: 'veg', spice_level: 0, prep_minutes: 16, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/margherita-pizza.jpg',
    variants: [{ name: 'Regular (9 inch)', priceDelta: 0 }, { name: 'Medium (12 inch)', priceDelta: 150 }],
    addons: [{ name: 'Extra Mozzarella Cheese', price: 65 }, { name: 'Jalapenos & Olives', price: 45 }],
  },
  {
    id: 15, category_id: 'pizza_burgers', name: 'Crispy Peri-Peri Burger',
    description: 'Crunchy golden patty layered with melted cheddar, crisp iceberg lettuce, tomatoes, and smoky peri-peri sauce.',
    price: 229, dietary: 'non_veg', spice_level: 2, prep_minutes: 14, rating: 4.8, is_bestseller: true, is_available: true,
    image_url: './images/dishes/crispy-burger.jpg',
    variants: [{ name: 'Single Patty', priceDelta: 0 }, { name: 'Double Cheese Burger', priceDelta: 90 }],
    addons: [{ name: 'Salted French Fries', price: 85 }, { name: 'Extra Cheddar Slice', price: 35 }],
  },
  {
    id: 16, category_id: 'desserts', name: 'Saffron Kesar Rasmalai',
    description: 'Soft cottage cheese patties soaked in chilled saffron-cardamom rabri, topped with pistachios and rose petals.',
    price: 149, dietary: 'veg', spice_level: 0, prep_minutes: 5, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/rasmalai.svg',
    variants: [{ name: '2 Pieces', priceDelta: 0 }, { name: '4 Pieces Family Pack', priceDelta: 130 }],
    addons: [{ name: 'Extra Saffron Rabri', price: 40 }],
  },
  {
    id: 17, category_id: 'desserts', name: 'Hot Chocolate Lava Cake',
    description: 'Warm baked dark chocolate cake with a rich molten fudge center, served fresh out of the oven.',
    price: 169, dietary: 'veg', spice_level: 0, prep_minutes: 10, rating: 4.9, is_bestseller: true, is_available: true,
    image_url: './images/dishes/choco-lava.svg',
    variants: [{ name: 'Warm Single Cake', priceDelta: 0 }, { name: 'With Vanilla Ice Cream', priceDelta: 55 }],
    addons: [{ name: 'Hot Fudge Sauce', price: 35 }],
  },
  {
    id: 18, category_id: 'desserts', name: 'Matka Kulfi Falooda',
    description: 'Slow-reduced malai kulfi served in an earthen matka with rose falooda, sabja seeds, and roasted almonds.',
    price: 139, dietary: 'veg', spice_level: 0, prep_minutes: 5, rating: 4.8, is_bestseller: false, is_available: true,
    image_url: './images/dishes/matka-kulfi.svg',
    variants: [{ name: 'Classic Matka', priceDelta: 0 }, { name: 'Royal Dry-Fruit Matka', priceDelta: 50 }],
    addons: [{ name: 'Extra Rose Syrup', price: 20 }],
  },
];

const SEED_PROMOS = [
  { code: 'WELCOME20', description: '20% off on orders above ₹299', discount_type: 'percent', discount_value: 20, min_order: 299 },
  { code: 'FEAST100', description: 'Flat ₹100 off on orders above ₹599', discount_type: 'flat', discount_value: 100, min_order: 599 },
  { code: 'FREEDEL', description: 'Free delivery on any delivery order', discount_type: 'free_delivery', discount_value: 40, min_order: 0 },
];

let useStaticFallback = null;

async function detectBackend() {
  if (useStaticFallback !== null) return useStaticFallback;
  if (location.hostname.endsWith('github.io')) {
    useStaticFallback = true;
    return true;
  }
  try {
    const res = await fetch('./api/health', { cache: 'no-store' });
    useStaticFallback = !res.ok;
  } catch {
    useStaticFallback = true;
  }
  return useStaticFallback;
}

function getLocalMenu() {
  try {
    const raw = localStorage.getItem(LS_MENU_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  const initial = { categories: SEED_CATEGORIES, items: SEED_ITEMS, promos: SEED_PROMOS };
  localStorage.setItem(LS_MENU_KEY, JSON.stringify(initial));
  return initial;
}

function saveLocalMenu(menu) {
  localStorage.setItem(LS_MENU_KEY, JSON.stringify(menu));
}

function getLocalOrders() {
  try {
    const raw = localStorage.getItem(LS_ORDERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  const seeded = [
    {
      id: 1,
      order_number: 'ZK-4021-108',
      customer_name: 'Aarav Sharma',
      customer_phone: '9876543210',
      order_mode: 'dine_in',
      delivery_address: null,
      table_number: 'T-04',
      pickup_slot: null,
      payment_method: 'upi',
      promo_code: null,
      subtotal: 692,
      discount_amount: 0,
      tax_amount: 35,
      delivery_fee: 0,
      total_amount: 727,
      notes: 'Less spicy for butter chicken please',
      status: 'placed',
      estimated_minutes: 25,
      created_at: new Date().toISOString(),
      items: [
        { item_name: 'Old Delhi Butter Chicken', variant_name: 'Half (Boneless)', addons: [{ name: 'Butter Naan (1 pc)', price: 65 }], quantity: 1, line_total: 434 },
        { item_name: 'Mango Kesar Lassi', variant_name: 'Regular (300ml)', addons: [], quantity: 2, line_total: 258 },
      ],
    },
  ];
  localStorage.setItem(LS_ORDERS_KEY, JSON.stringify(seeded));
  return seeded;
}

function saveLocalOrders(orders) {
  localStorage.setItem(LS_ORDERS_KEY, JSON.stringify(orders));
}

function computeStats(orders) {
  return {
    total_orders: orders.length,
    active_orders: orders.filter((o) => ['placed', 'confirmed', 'preparing', 'ready'].includes(o.status)).length,
    completed_orders: orders.filter((o) => o.status === 'completed').length,
    total_revenue: orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + Number(o.total_amount || 0), 0),
  };
}

function localValidatePromo(code, subtotal, orderMode = 'delivery') {
  const normalized = String(code || '').trim().toUpperCase();
  const promo = SEED_PROMOS.find((p) => p.code === normalized);
  if (!promo) return { valid: false, message: 'Invalid or expired promo code' };
  if (subtotal < promo.min_order) return { valid: false, message: `Minimum order ₹${promo.min_order} required for ${promo.code}` };
  if (promo.discount_type === 'free_delivery' && orderMode !== 'delivery') {
    return { valid: false, message: 'FREEDEL applies only to delivery orders' };
  }
  let discount = 0;
  let freeDelivery = false;
  if (promo.discount_type === 'percent') discount = Math.round((subtotal * promo.discount_value) / 100);
  else if (promo.discount_type === 'flat') discount = Math.min(subtotal, promo.discount_value);
  else if (promo.discount_type === 'free_delivery') freeDelivery = true;
  return { valid: true, code: promo.code, description: promo.description, discount, freeDelivery };
}

async function handleLocalApi(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const cleanPath = path.replace(/^\.?\//, '/').split('?')[0];
  const query = path.includes('?') ? new URLSearchParams(path.split('?')[1]) : new URLSearchParams();

  if (method === 'GET' && cleanPath === '/api/menu') {
    return getLocalMenu();
  }

  if (method === 'POST' && cleanPath === '/api/promos/validate') {
    const res = localValidatePromo(body.code, Number(body.subtotal || 0), body.order_mode || 'delivery');
    if (!res.valid) throw new Error(res.message);
    return res;
  }

  if (method === 'GET' && cleanPath === '/api/orders') {
    let orders = getLocalOrders();
    const phone = query.get('phone');
    if (phone) orders = orders.filter((o) => String(o.customer_phone).includes(phone.trim()));
    return { orders, stats: computeStats(getLocalOrders()) };
  }

  const orderGetMatch = cleanPath.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
  if (method === 'GET' && orderGetMatch) {
    const order = getLocalOrders().find((o) => o.order_number === orderGetMatch[1]);
    if (!order) throw new Error('Order not found');
    return { order };
  }

  if (method === 'POST' && cleanPath === '/api/orders') {
    if (!body.customer_name || String(body.customer_name).trim().length < 2) throw new Error('Customer name is required');
    if (String(body.customer_phone || '').replace(/\D/g, '').length < 8) throw new Error('Valid phone number is required');
    const menu = getLocalMenu();
    let subtotal = 0;
    let maxPrep = 10;
    const resolvedItems = (body.items || []).map((reqItem) => {
      const m = menu.items.find((x) => x.id === Number(reqItem.menu_item_id));
      if (!m) throw new Error('Menu item not found');
      if (!m.is_available) throw new Error(`${m.name} is currently out of stock`);
      const v = m.variants.find((vr) => vr.name === reqItem.variant_name) || m.variants[0] || { name: 'Regular', priceDelta: 0 };
      const addons = (reqItem.addons || []).map((name) => m.addons.find((a) => a.name === name)).filter(Boolean);
      const unitPrice = m.price + Number(v.priceDelta || 0) + addons.reduce((s, a) => s + Number(a.price), 0);
      const qty = Math.max(1, Number(reqItem.quantity || 1));
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      maxPrep = Math.max(maxPrep, m.prep_minutes || 15);
      return {
        menu_item_id: m.id,
        item_name: m.name,
        variant_name: v.name,
        addons,
        unit_price: unitPrice,
        quantity: qty,
        line_total: lineTotal,
        instructions: reqItem.instructions || null,
      };
    });

    const mode = body.order_mode || 'delivery';
    let promoCode = null;
    let discount = 0;
    let freeDelivery = false;
    if (body.promo_code) {
      const pr = localValidatePromo(body.promo_code, subtotal, mode);
      if (pr.valid) {
        promoCode = pr.code;
        discount = pr.discount;
        freeDelivery = pr.freeDelivery;
      }
    }
    const tax = Math.round(Math.max(0, subtotal - discount) * 0.05);
    const deliveryFee = mode === 'delivery' && !freeDelivery && subtotal < 499 ? 40 : 0;
    const total = Math.max(0, subtotal - discount) + tax + deliveryFee;
    const order = {
      id: Date.now(),
      order_number: `ZK-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`,
      customer_name: body.customer_name.trim(),
      customer_phone: body.customer_phone.trim(),
      order_mode: mode,
      delivery_address: body.delivery_address || null,
      table_number: body.table_number || null,
      pickup_slot: body.pickup_slot || null,
      payment_method: body.payment_method || 'upi',
      promo_code: promoCode,
      subtotal,
      discount_amount: discount,
      tax_amount: tax,
      delivery_fee: deliveryFee,
      total_amount: total,
      notes: body.notes || null,
      status: 'placed',
      estimated_minutes: mode === 'delivery' ? maxPrep + 15 : maxPrep + 5,
      created_at: new Date().toISOString(),
      items: resolvedItems,
    };
    const orders = getLocalOrders();
    orders.unshift(order);
    saveLocalOrders(orders);
    return { order };
  }

  const statusMatch = cleanPath.match(/^\/api\/orders\/([A-Za-z0-9-]+)\/status$/);
  if (method === 'PATCH' && statusMatch) {
    const orders = getLocalOrders();
    const order = orders.find((o) => o.order_number === statusMatch[1]);
    if (!order) throw new Error('Order not found');
    order.status = body.status;
    saveLocalOrders(orders);
    return { order, stats: computeStats(orders) };
  }

  if (method === 'POST' && cleanPath === '/api/admin/menu') {
    const menu = getLocalMenu();
    const nextId = menu.items.reduce((m, x) => Math.max(m, x.id), 0) + 1;
    const item = {
      id: nextId,
      category_id: body.category_id,
      name: body.name.trim(),
      description: body.description || 'Chef special freshly prepared to order.',
      price: Math.round(Number(body.price)),
      dietary: body.dietary || 'veg',
      spice_level: Number(body.spice_level ?? 1),
      prep_minutes: 15,
      rating: 4.7,
      is_bestseller: false,
      is_available: true,
      image_url: './images/dishes/custom-dish.svg',
      variants: [{ name: 'Regular', priceDelta: 0 }],
      addons: [],
    };
    menu.items.unshift(item);
    saveLocalMenu(menu);
    return { item };
  }

  const availMatch = cleanPath.match(/^\/api\/admin\/menu\/(\d+)\/availability$/);
  if (method === 'PATCH' && availMatch) {
    const menu = getLocalMenu();
    const item = menu.items.find((x) => x.id === Number(availMatch[1]));
    if (!item) throw new Error('Menu item not found');
    item.is_available = Boolean(body.is_available);
    saveLocalMenu(menu);
    return { item };
  }

  const delMatch = cleanPath.match(/^\/api\/admin\/menu\/(\d+)$/);
  if (method === 'DELETE' && delMatch) {
    const menu = getLocalMenu();
    menu.items = menu.items.filter((x) => x.id !== Number(delMatch[1]));
    saveLocalMenu(menu);
    return { ok: true };
  }

  throw new Error('Endpoint not supported in offline mode');
}

export async function apiRequest(path, options = {}) {
  const staticMode = await detectBackend();
  if (staticMode) {
    return handleLocalApi(path, options);
  }
  const url = path.startsWith('/') ? `.${path}` : path;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

export async function isStaticHostMode() {
  return detectBackend();
}
