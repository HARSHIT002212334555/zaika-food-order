import { ORDER_MODES, ORDER_STATUSES, PAYMENT_METHODS } from './db.js';
import { parseJsonBody, sendJson, serveStaticFile } from './utils.js';

export function createAppHandler({ db, publicDir }) {
  const sseClients = new Set();

  function broadcast(event, payload) {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(data);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  return async function handleRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    try {
      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'zaika-food-order', time: new Date().toISOString() });
      }

      // Live Server-Sent Events stream for real-time Kitchen + Order tracking
      if (method === 'GET' && pathname === '/api/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        sseClients.add(res);

        const heartbeat = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(heartbeat);
            sseClients.delete(res);
          }
        }, 25000);

        req.on('close', () => {
          clearInterval(heartbeat);
          sseClients.delete(res);
        });
        return;
      }

      // Menu & Promos
      if (method === 'GET' && pathname === '/api/menu') {
        return sendJson(res, 200, db.getMenu());
      }

      // Promo Validation
      if (method === 'POST' && pathname === '/api/promos/validate') {
        const body = await parseJsonBody(req);
        const subtotal = Number(body.subtotal || 0);
        const orderMode = body.order_mode || 'delivery';
        const result = db.validatePromoCode(body.code, subtotal, orderMode);
        return sendJson(res, result.valid ? 200 : 400, result);
      }

      // Create Order
      if (method === 'POST' && pathname === '/api/orders') {
        const body = await parseJsonBody(req);
        const errors = validateOrderInput(body);
        if (errors.length > 0) {
          return sendJson(res, 400, { error: errors.join('; ') });
        }
        const order = db.createOrder(body);
        const stats = db.getKitchenStats();
        broadcast('order_created', { order, stats });
        return sendJson(res, 201, { order });
      }

      // List Orders (for Kitchen or customer phone lookup)
      if (method === 'GET' && pathname === '/api/orders') {
        const status = url.searchParams.get('status');
        const phone = url.searchParams.get('phone');
        const limit = url.searchParams.get('limit');
        const orders = db.getOrders({ status, phone, limit });
        const stats = db.getKitchenStats();
        return sendJson(res, 200, { orders, stats });
      }

      // Get single order by orderNumber
      const orderMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
      if (method === 'GET' && orderMatch) {
        const order = db.getOrderByNumber(orderMatch[1]);
        if (!order) return sendJson(res, 404, { error: 'Order not found' });
        return sendJson(res, 200, { order });
      }

      // Update order status (Kitchen / Admin)
      const statusMatch = pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)\/status$/);
      if (method === 'PATCH' && statusMatch) {
        const body = await parseJsonBody(req);
        if (!ORDER_STATUSES.includes(body.status)) {
          return sendJson(res, 400, { error: `Status must be one of: ${ORDER_STATUSES.join(', ')}` });
        }
        const order = db.updateOrderStatus(statusMatch[1], body.status);
        if (!order) return sendJson(res, 404, { error: 'Order not found' });
        const stats = db.getKitchenStats();
        broadcast('order_updated', { order, stats });
        return sendJson(res, 200, { order, stats });
      }

      // Admin: Create menu item
      if (method === 'POST' && pathname === '/api/admin/menu') {
        const body = await parseJsonBody(req);
        if (!body.name || !body.category_id || !(Number(body.price) > 0)) {
          return sendJson(res, 400, { error: 'name, category_id, and positive price are required' });
        }
        const item = db.createMenuItem(body);
        broadcast('menu_updated', { action: 'created', item });
        return sendJson(res, 201, { item });
      }

      // Admin: Toggle availability
      const availMatch = pathname.match(/^\/api\/admin\/menu\/(\d+)\/availability$/);
      if (method === 'PATCH' && availMatch) {
        const body = await parseJsonBody(req);
        const item = db.toggleMenuItemAvailability(Number(availMatch[1]), Boolean(body.is_available));
        if (!item) return sendJson(res, 404, { error: 'Menu item not found' });
        broadcast('menu_updated', { action: 'updated', item });
        return sendJson(res, 200, { item });
      }

      // Admin: Delete menu item
      const deleteMatch = pathname.match(/^\/api\/admin\/menu\/(\d+)$/);
      if (method === 'DELETE' && deleteMatch) {
        const deleted = db.deleteMenuItem(Number(deleteMatch[1]));
        if (!deleted) return sendJson(res, 404, { error: 'Menu item not found' });
        broadcast('menu_updated', { action: 'deleted', id: Number(deleteMatch[1]) });
        return sendJson(res, 200, { ok: true });
      }

      // Unknown API endpoint
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API endpoint not found' });
      }

      // Serve static PWA frontend
      return serveStaticFile(res, publicDir, pathname);
    } catch (err) {
      const status = err.statusCode || 400;
      return sendJson(res, status, { error: err.message || 'Server error' });
    }
  };
}

function validateOrderInput(body) {
  const errors = [];
  if (!body || typeof body !== 'object') {
    return ['Invalid order payload'];
  }
  if (!body.customer_name || String(body.customer_name).trim().length < 2) {
    errors.push('Customer name is required');
  }
  const phoneDigits = String(body.customer_phone || '').replace(/\D/g, '');
  if (phoneDigits.length < 8) {
    errors.push('Valid phone number is required');
  }
  const mode = body.order_mode || 'delivery';
  if (!ORDER_MODES.includes(mode)) {
    errors.push('Invalid order mode');
  }
  if (mode === 'delivery' && (!body.delivery_address || String(body.delivery_address).trim().length < 5)) {
    errors.push('Delivery address is required for delivery orders');
  }
  if (mode === 'dine_in' && (!body.table_number || String(body.table_number).trim().length < 1)) {
    errors.push('Table number is required for dine-in orders');
  }
  if (body.payment_method && !PAYMENT_METHODS.includes(body.payment_method)) {
    errors.push('Invalid payment method');
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    errors.push('Cart cannot be empty');
  }
  return errors;
}
