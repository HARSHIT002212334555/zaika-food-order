import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase } from '../src/db.js';
import { createAppHandler } from '../src/router.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../src/public');

function invokeHandler(handler, { method = 'GET', url = '/', body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:3000' };

    const chunks = [];
    let statusCode = 200;
    const headers = {};

    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        Object.assign(headers, hdrs);
      },
      write(chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      },
      end(chunk) {
        if (chunk !== undefined) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve({
          status: statusCode,
          headers,
          text: () => raw,
          json: () => JSON.parse(raw),
        });
      },
    };

    Promise.resolve(handler(req, res)).catch(reject);

    queueMicrotask(() => {
      if (body !== null && body !== undefined) {
        const payload = typeof body === 'string' ? body : JSON.stringify(body);
        req.emit('data', Buffer.from(payload));
      }
      req.emit('end');
    });
  });
}

describe('Zaika Food Order API & SQLite Integration', () => {
  let db;
  let handler;

  before(() => {
    db = createDatabase(':memory:');
    handler = createAppHandler({ db, publicDir });
  });

  after(() => {
    db.close();
  });

  it('serves health check and seeded menu', async () => {
    const healthRes = await invokeHandler(handler, { url: '/api/health' });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json().ok, true);

    const menuRes = await invokeHandler(handler, { url: '/api/menu' });
    assert.equal(menuRes.status, 200);
    const menu = menuRes.json();
    assert.ok(menu.categories.length >= 6);
    assert.ok(menu.items.length >= 13);
    assert.ok(menu.promos.length >= 3);
  });

  it('validates promo codes properly', async () => {
    const okRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/promos/validate',
      body: { code: 'WELCOME20', subtotal: 400, order_mode: 'delivery' },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.json().valid, true);
    assert.equal(okRes.json().discount, 80);

    const lowRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/promos/validate',
      body: { code: 'FEAST100', subtotal: 200, order_mode: 'delivery' },
    });
    assert.equal(lowRes.status, 400);
    assert.equal(lowRes.json().valid, false);
  });

  it('creates an order, computes totals, and progresses status in kitchen', async () => {
    const createRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/orders',
      body: {
        customer_name: 'Priya Nair',
        customer_phone: '9876501234',
        order_mode: 'delivery',
        delivery_address: '42 Indiranagar 100ft Rd, Bengaluru',
        payment_method: 'upi',
        promo_code: 'WELCOME20',
        notes: 'Ring bell once',
        items: [
          {
            menu_item_id: 1,
            variant_name: 'Full (10 pcs)',
            addons: ['Extra Mint Chutney'],
            quantity: 1,
            instructions: 'Extra charred',
          },
        ],
      },
    });

    assert.equal(createRes.status, 201);
    const { order } = createRes.json();
    assert.match(order.order_number, /^ZK-/);
    assert.equal(order.subtotal, 444);
    assert.equal(order.discount_amount, 89);
    assert.equal(order.delivery_fee, 40);
    assert.equal(order.status, 'placed');
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].instructions, 'Extra charred');

    const getRes = await invokeHandler(handler, { url: `/api/orders/${order.order_number}` });
    assert.equal(getRes.status, 200);

    for (const nextStatus of ['confirmed', 'preparing', 'ready', 'completed']) {
      const patchRes = await invokeHandler(handler, {
        method: 'PATCH',
        url: `/api/orders/${order.order_number}/status`,
        body: { status: nextStatus },
      });
      assert.equal(patchRes.status, 200);
      assert.equal(patchRes.json().order.status, nextStatus);
    }
  });

  it('rejects invalid order inputs cleanly', async () => {
    const res = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/orders',
      body: {
        customer_name: 'A',
        customer_phone: '123',
        order_mode: 'delivery',
        items: [],
      },
    });
    assert.equal(res.status, 400);
    assert.ok(res.json().error);
  });

  it('supports admin menu creation, stock toggle, and deletion', async () => {
    const addRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/admin/menu',
      body: {
        category_id: 'desserts',
        name: 'Kesar Rasmalai',
        price: 149,
        dietary: 'veg',
        spice_level: 0,
      },
    });
    assert.equal(addRes.status, 201);
    const { item } = addRes.json();
    assert.equal(item.name, 'Kesar Rasmalai');
    assert.equal(item.is_available, true);

    const toggleRes = await invokeHandler(handler, {
      method: 'PATCH',
      url: `/api/admin/menu/${item.id}/availability`,
      body: { is_available: false },
    });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.json().item.is_available, false);

    const failOrderRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/orders',
      body: {
        customer_name: 'Vikram Rao',
        customer_phone: '9988776655',
        order_mode: 'pickup',
        items: [{ menu_item_id: item.id, quantity: 1 }],
      },
    });
    assert.equal(failOrderRes.status, 400);

    const delRes = await invokeHandler(handler, {
      method: 'DELETE',
      url: `/api/admin/menu/${item.id}`,
    });
    assert.equal(delRes.status, 200);
  });

  it('serves static PWA files including index.html and manifest.json', async () => {
    const htmlRes = await invokeHandler(handler, { url: '/' });
    assert.equal(htmlRes.status, 200);
    assert.ok(htmlRes.text().includes('Zaika Express'));

    const manifestRes = await invokeHandler(handler, { url: '/manifest.json' });
    assert.equal(manifestRes.status, 200);
    assert.equal(manifestRes.json().short_name, 'Zaika Express');
  });
});
