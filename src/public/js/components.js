import {
  TRACKER_STEPS,
  calculateCartSummary,
  escapeHtml,
  formatINR,
  formatOrderMode,
  formatSpice,
  formatTime,
} from './formatters.js';

export function renderMenuView(state) {
  const { categories, menuItems, selectedCategory, dietaryFilter, searchQuery, cart, orderMode, appliedPromo } = state;

  const filteredItems = menuItems.filter((item) => {
    if (selectedCategory !== 'all' && item.category_id !== selectedCategory) return false;
    if (dietaryFilter === 'veg' && item.dietary !== 'veg' && item.dietary !== 'vegan') return false;
    if (dietaryFilter === 'non_veg' && item.dietary !== 'non_veg') return false;
    if (dietaryFilter === 'vegan' && item.dietary !== 'vegan') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${item.name} ${item.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const modeHint =
    orderMode === 'delivery'
      ? 'Free delivery on orders ₹499+ • Avg 30 mins'
      : orderMode === 'dine_in'
      ? 'Order straight from your table • Served piping hot'
      : 'Skip the queue • Ready for counter pickup in ~15 mins';

  return `
    <section class="hero-banner">
      <div class="hero-content">
        <div class="hero-tag">🔥 Fresh from the Tandoor, Handi &amp; Wood-Fired Oven</div>
        <h1 class="hero-title">Order Authentic Flavours on Mobile, Tablet &amp; Desktop</h1>
        <p class="hero-desc">${escapeHtml(modeHint)}</p>
        <div class="hero-meta-row">
          <span class="hero-chip">⭐ 4.8 Rated Kitchen</span>
          <span class="hero-chip">🏷️ Use WELCOME20 for 20% off</span>
          <span class="hero-chip">⚡ Live Order Tracking</span>
        </div>
      </div>
      <div class="hero-gallery" aria-hidden="true">
        <div class="hero-photo-card">
          <img src="./images/dishes/margherita-pizza.jpg" alt="Wood-Fired Pizza" />
          <span>Pizza</span>
        </div>
        <div class="hero-photo-card">
          <img src="./images/dishes/dum-biryani.jpg" alt="Hyderabadi Dum Biryani" />
          <span>Biryani</span>
        </div>
        <div class="hero-photo-card">
          <img src="./images/dishes/butter-chicken.jpg" alt="Old Delhi Butter Chicken" />
          <span>Curries</span>
        </div>
        <div class="hero-photo-card">
          <img src="./images/dishes/crispy-burger.jpg" alt="Crispy Peri-Peri Burger" />
          <span>Burger</span>
        </div>
      </div>
    </section>

    <div class="menu-layout">
      <div>
        <div class="toolbar">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input
              id="menu-search-input"
              class="search-input"
              type="search"
              placeholder="Search pizza, biryani, burger, paneer, naan..."
              value="${escapeHtml(searchQuery)}"
            />
          </div>
          <div class="dietary-filters">
            <button class="filter-chip ${dietaryFilter === 'all' ? 'active' : ''}" data-diet="all">All Dishes</button>
            <button class="filter-chip ${dietaryFilter === 'veg' ? 'active' : ''}" data-diet="veg">🟢 Pure Veg</button>
            <button class="filter-chip ${dietaryFilter === 'non_veg' ? 'active' : ''}" data-diet="non_veg">🔴 Non-Veg</button>
            <button class="filter-chip ${dietaryFilter === 'vegan' ? 'active' : ''}" data-diet="vegan">🌱 Vegan</button>
          </div>
        </div>

        <div class="category-strip" role="tablist">
          <button class="cat-pill ${selectedCategory === 'all' ? 'active' : ''}" data-category="all">✨ All (${menuItems.length})</button>
          ${categories
            .map(
              (c) => `
              <button class="cat-pill ${selectedCategory === c.id ? 'active' : ''}" data-category="${escapeHtml(c.id)}">
                <span>${escapeHtml(c.icon)}</span>
                <span>${escapeHtml(c.name)}</span>
              </button>`
            )
            .join('')}
        </div>

        ${
          filteredItems.length === 0
            ? `<div class="empty-state">
                <h3>No dishes match your filter</h3>
                <p>Try clearing your search or switching category.</p>
                <button class="secondary-btn" id="reset-filters-btn">Reset Filters</button>
              </div>`
            : `<div class="menu-grid">
                ${filteredItems.map((item) => renderDishCard(item, cart)).join('')}
              </div>`
        }
      </div>

      <aside class="desktop-cart-sidebar">
        ${renderCartPanel(cart, orderMode, appliedPromo, { compact: false })}
      </aside>
    </div>
  `;
}

function renderDishCard(item, cart) {
  const qtyInCart = cart
    .filter((c) => c.menuItemId === item.id)
    .reduce((sum, c) => sum + c.quantity, 0);

  const hasCustomizations = (item.variants && item.variants.length > 1) || (item.addons && item.addons.length > 0);

  return `
    <article class="dish-card ${item.is_available ? '' : 'sold-out'}">
      <div class="dish-info">
        <div class="dish-badges">
          <span class="diet-badge ${item.dietary === 'non_veg' ? 'non_veg' : 'veg'}" title="${escapeHtml(item.dietary)}"></span>
          ${item.is_bestseller ? `<span class="bestseller-tag">★ Bestseller</span>` : ''}
          ${item.dietary === 'vegan' ? `<span class="vegan-tag">Vegan</span>` : ''}
          ${!item.is_available ? `<span class="status-pill status-cancelled">Sold Out</span>` : ''}
        </div>

        <h3 class="dish-name">${escapeHtml(item.name)}</h3>

        <div class="dish-meta">
          <span class="dish-rating">★ ${Number(item.rating || 4.7).toFixed(1)}</span>
          <span>• ${item.prep_minutes}m</span>
          <span>• ${formatSpice(item.spice_level)}</span>
        </div>

        <p class="dish-desc">${escapeHtml(item.description)}</p>

        <div class="dish-price-row">
          <span class="dish-price">${formatINR(item.price)}</span>
          ${hasCustomizations ? `<span class="dish-custom-hint">Customizable</span>` : ''}
        </div>
      </div>

      <div class="dish-media">
        <div class="dish-img-wrap">
          <img class="dish-img" src="${escapeHtml(item.image_url?.startsWith('/') ? `.${item.image_url}` : item.image_url)}" alt="${escapeHtml(item.name)}" loading="lazy" />
          <span class="dish-photo-rating">★ ${Number(item.rating || 4.7).toFixed(1)}</span>
        </div>
        <div class="dish-action-wrap">
          ${
            !item.is_available
              ? `<button class="add-btn" disabled>Unavailable</button>`
              : qtyInCart === 0
              ? `<button class="add-btn" data-open-customize="${item.id}">+ Add</button>`
              : `<div class="qty-stepper">
                  <button data-quick-dec="${item.id}" aria-label="Decrease quantity">−</button>
                  <span>${qtyInCart}</span>
                  <button data-open-customize="${item.id}" aria-label="Add or customize">+</button>
                </div>`
          }
        </div>
      </div>
    </article>
  `;
}

export function renderCartPanel(cart, orderMode, appliedPromo, { isSheet = false } = {}) {
  const summary = calculateCartSummary(cart, orderMode, appliedPromo);

  if (cart.length === 0) {
    return `
      <div class="cart-panel">
        <div class="cart-panel-header">
          <h2 class="cart-panel-title">Your Order (${formatOrderMode(orderMode)})</h2>
        </div>
        <div class="empty-state" style="padding: 24px 12px;">
          <div style="font-size: 2rem; margin-bottom: 6px;">🛒</div>
          <strong>Your cart is empty</strong>
          <p style="margin: 6px 0 0; font-size: 0.85rem;">Tap <b>+ Add</b> on any dish to build your meal.</p>
        </div>
      </div>
    `;
  }

  return `
    <div class="cart-panel" style="${isSheet ? 'border:none; box-shadow:none; padding:0;' : ''}">
      <div class="cart-panel-header">
        <h2 class="cart-panel-title">Your Cart (${summary.totalCount})</h2>
        <button class="link-btn" id="clear-cart-btn">Clear</button>
      </div>

      <div class="cart-items-list">
        ${cart
          .map(
            (line) => `
            <div class="cart-item-row">
              <div>
                <div class="cart-item-title">${escapeHtml(line.name)}</div>
                <div class="cart-item-sub">
                  ${line.variantName ? escapeHtml(line.variantName) : 'Standard'}
                  ${line.addons.length > 0 ? ` • + ${line.addons.map((a) => escapeHtml(a)).join(', ')}` : ''}
                  ${line.instructions ? `<br/><em>"${escapeHtml(line.instructions)}"</em>` : ''}
                </div>
              </div>
              <div class="cart-item-right">
                <div class="cart-item-price">${formatINR(line.unitPrice * line.quantity)}</div>
                <div class="qty-stepper">
                  <button data-cart-dec="${escapeHtml(line.key)}">−</button>
                  <span>${line.quantity}</span>
                  <button data-cart-inc="${escapeHtml(line.key)}">+</button>
                </div>
              </div>
            </div>
          `
          )
          .join('')}
      </div>

      <div class="bill-rows">
        <div class="bill-row"><span>Item Subtotal</span><span>${formatINR(summary.subtotal)}</span></div>
        ${
          summary.discount > 0
            ? `<div class="bill-row discount"><span>Promo (${escapeHtml(appliedPromo.code)})</span><span>−${formatINR(summary.discount)}</span></div>`
            : ''
        }
        <div class="bill-row"><span>GST (5%)</span><span>${formatINR(summary.tax)}</span></div>
        <div class="bill-row">
          <span>${orderMode === 'delivery' ? 'Delivery Fee' : formatOrderMode(orderMode)}</span>
          <span>${summary.deliveryFee === 0 ? '<strong style="color:var(--veg)">FREE</strong>' : formatINR(summary.deliveryFee)}</span>
        </div>
        <div class="bill-row total"><span>Grand Total</span><span>${formatINR(summary.total)}</span></div>
      </div>

      <button class="primary-btn" id="proceed-checkout-btn">
        Proceed to Checkout • ${formatINR(summary.total)}
      </button>
    </div>
  `;
}

export function renderOffersView(state) {
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">🏷️ Active Offers &amp; Promo Codes</h1>
        <p style="margin:4px 0 0; color:var(--text-muted); font-size:0.9rem;">Tap Apply to automatically attach a promo code to your cart.</p>
      </div>
    </div>

    <div class="offers-grid">
      ${state.promos
        .map(
          (p) => `
          <div class="offer-card">
            <div>
              <div class="offer-code">${escapeHtml(p.code)}</div>
              <div style="font-weight:700; margin-bottom:4px;">${escapeHtml(p.description)}</div>
              <div style="font-size:0.8rem; color:var(--text-muted);">
                ${p.min_order > 0 ? `Min order ${formatINR(p.min_order)}` : 'No minimum order required'}
              </div>
            </div>
            <button class="secondary-btn" data-apply-promo-nav="${escapeHtml(p.code)}">Apply</button>
          </div>
        `
        )
        .join('')}
    </div>
  `;
}

export function renderOrdersView(state) {
  const { myOrders, orderLookupInput } = state;

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">🛵 My Orders &amp; Live Tracking</h1>
        <p style="margin:4px 0 0; color:var(--text-muted); font-size:0.9rem;">Real-time status updates automatically as the kitchen prepares your meal.</p>
      </div>
      <form id="order-lookup-form" style="display:flex; gap:8px; width:100%; max-width:360px;">
        <input
          id="order-lookup-input"
          class="form-input"
          placeholder="Track by Order # (e.g. ZK-...) or Phone"
          value="${escapeHtml(orderLookupInput)}"
        />
        <button type="submit" class="secondary-btn">Track</button>
      </form>
    </div>

    ${
      myOrders.length === 0
        ? `<div class="empty-state">
            <div style="font-size:2.2rem; margin-bottom:8px;">🍽️</div>
            <h3>No orders tracked yet</h3>
            <p>Place an order from the Menu or search by your Order # / phone number above.</p>
            <button class="primary-btn" style="max-width:220px; margin:12px auto 0;" data-nav="menu">Browse Menu</button>
          </div>`
        : `<div class="orders-grid">
            ${myOrders.map((order) => renderCustomerOrderCard(order)).join('')}
          </div>`
    }
  `;
}

function renderCustomerOrderCard(order) {
  const currentIdx = TRACKER_STEPS.findIndex((s) => s.key === order.status);
  const isCancelled = order.status === 'cancelled';

  return `
    <article class="order-card">
      <div class="order-card-top">
        <div>
          <div class="order-num">${escapeHtml(order.order_number)}</div>
          <div style="font-size:0.78rem; color:var(--text-muted);">
            ${formatOrderMode(order.order_mode)} • ${formatTime(order.created_at)} • Est. ${order.estimated_minutes}m
          </div>
        </div>
        <span class="status-pill status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
      </div>

      ${
        isCancelled
          ? `<div style="padding:10px; border-radius:10px; background:#fee2e2; color:#991b1b; font-size:0.85rem; font-weight:600; margin:10px 0;">This order was cancelled.</div>`
          : `<div class="tracker-steps">
              ${TRACKER_STEPS.map((step, idx) => {
                const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
                return `
                  <div class="tracker-step ${cls}">
                    <div class="tracker-dot">${idx <= currentIdx ? '✓' : step.icon}</div>
                    <span>${step.label}</span>
                  </div>
                `;
              }).join('')}
            </div>`
      }

      <div style="font-size:0.86rem; color:var(--text-muted); margin-bottom:10px;">
        ${order.items
          .map(
            (i) =>
              `<div><strong>${i.quantity}×</strong> ${escapeHtml(i.item_name)} ${i.variant_name ? `(${escapeHtml(i.variant_name)})` : ''} — ${formatINR(i.line_total)}</div>`
          )
          .join('')}
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px dashed var(--border); padding-top:10px; font-size:0.88rem;">
        <span>${escapeHtml(order.delivery_address || order.table_number || order.pickup_slot || 'Counter Pickup')}</span>
        <strong>Total: ${formatINR(order.total_amount)}</strong>
      </div>
    </article>
  `;
}

export function renderKitchenView(state) {
  const { kitchenOrders, kitchenStats, kitchenFilter, kitchenTab, menuItems, categories } = state;

  const filteredOrders = kitchenOrders.filter((o) => {
    if (kitchenFilter === 'active') return ['placed', 'confirmed', 'preparing', 'ready'].includes(o.status);
    if (kitchenFilter === 'completed') return ['completed', 'cancelled'].includes(o.status);
    return true;
  });

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">👨‍🍳 Kitchen &amp; Restaurant Console</h1>
        <p style="margin:4px 0 0; color:var(--text-muted); font-size:0.9rem;">Live incoming orders &amp; instant menu stock control.</p>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="filter-chip ${kitchenTab === 'orders' ? 'active' : ''}" data-kitchen-tab="orders">📋 Live Orders</button>
        <button class="filter-chip ${kitchenTab === 'menu' ? 'active' : ''}" data-kitchen-tab="menu">🍽️ Menu Manager</button>
        <button class="secondary-btn" id="open-add-dish-btn">+ Add Dish</button>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Active Orders</div>
        <div class="stat-value" style="color:var(--primary);">${kitchenStats.active_orders}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Total Orders</div>
        <div class="stat-value">${kitchenStats.total_orders}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Completed</div>
        <div class="stat-value" style="color:var(--veg);">${kitchenStats.completed_orders}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Revenue</div>
        <div class="stat-value">${formatINR(kitchenStats.total_revenue)}</div>
      </div>
    </div>

    ${
      kitchenTab === 'orders'
        ? `
          <div class="dietary-filters" style="margin-bottom:14px;">
            <button class="filter-chip ${kitchenFilter === 'active' ? 'active' : ''}" data-kitchen-filter="active">Active Queue</button>
            <button class="filter-chip ${kitchenFilter === 'all' ? 'active' : ''}" data-kitchen-filter="all">All Orders</button>
            <button class="filter-chip ${kitchenFilter === 'completed' ? 'active' : ''}" data-kitchen-filter="completed">Completed / Cancelled</button>
          </div>
          ${
            filteredOrders.length === 0
              ? `<div class="empty-state">No orders in this queue right now.</div>`
              : `<div class="orders-grid">${filteredOrders.map(renderKitchenOrderCard).join('')}</div>`
          }
        `
        : `
          <div class="menu-grid">
            ${menuItems
              .map((item) => {
                const cat = categories.find((c) => c.id === item.category_id);
                return `
                  <div class="order-card" style="display:flex; justify-content:space-between; align-items:center; gap:12px;">
                    <div>
                      <div style="font-weight:800;">${escapeHtml(item.name)}</div>
                      <div style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(cat?.name || item.category_id)} • ${formatINR(item.price)}</div>
                    </div>
                    <div style="display:flex; gap:8px; align-items:center;">
                      <button
                        class="btn-sm ${item.is_available ? 'btn-ready' : 'btn-cancel'}"
                        data-toggle-avail="${item.id}"
                        data-next-avail="${item.is_available ? '0' : '1'}"
                      >
                        ${item.is_available ? 'In Stock' : 'Sold Out'}
                      </button>
                      <button class="btn-sm btn-cancel" data-delete-dish="${item.id}" title="Delete dish">🗑️</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
    }
  `;
}

function renderKitchenOrderCard(order) {
  return `
    <article class="order-card">
      <div class="order-card-top">
        <div>
          <div class="order-num">${escapeHtml(order.order_number)} • ${escapeHtml(order.customer_name)}</div>
          <div style="font-size:0.78rem; color:var(--text-muted);">
            ${formatOrderMode(order.order_mode)} • 📞 ${escapeHtml(order.customer_phone)} • ${formatTime(order.created_at)}
          </div>
        </div>
        <span class="status-pill status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
      </div>

      <div style="font-size:0.85rem; margin-bottom:8px;">
        <strong>Destination:</strong>
        ${escapeHtml(order.delivery_address || order.table_number || order.pickup_slot || 'Counter Pickup')}
        • <strong>${escapeHtml(order.payment_method.toUpperCase())}</strong>
      </div>

      ${
        order.notes
          ? `<div style="background:#fff7ed; border-left:3px solid var(--primary); padding:6px 10px; border-radius:6px; font-size:0.82rem; margin-bottom:10px;">📝 ${escapeHtml(order.notes)}</div>`
          : ''
      }

      <div style="font-size:0.86rem; background:var(--bg); padding:10px; border-radius:10px; margin-bottom:10px;">
        ${order.items
          .map(
            (i) => `
            <div style="margin-bottom:4px;">
              <strong>${i.quantity}× ${escapeHtml(i.item_name)}</strong>
              ${i.variant_name ? `<span style="color:var(--text-muted)">(${escapeHtml(i.variant_name)})</span>` : ''}
              ${i.addons && i.addons.length ? `<div style="font-size:0.77rem; color:var(--text-muted); margin-left:16px;">+ ${i.addons.map((a) => escapeHtml(a.name)).join(', ')}</div>` : ''}
              ${i.instructions ? `<div style="font-size:0.77rem; color:var(--primary-dark); margin-left:16px;">Note: ${escapeHtml(i.instructions)}</div>` : ''}
            </div>
          `
          )
          .join('')}
        <div style="border-top:1px solid var(--border); padding-top:6px; margin-top:6px; font-weight:800; display:flex; justify-content:space-between;">
          <span>Total Bill</span>
          <span>${formatINR(order.total_amount)}</span>
        </div>
      </div>

      <div class="kitchen-actions">
        ${order.status === 'placed' ? `<button class="btn-sm btn-accept" data-status-order="${escapeHtml(order.order_number)}" data-status-next="confirmed">Accept Order</button>` : ''}
        ${order.status === 'confirmed' ? `<button class="btn-sm btn-prep" data-status-order="${escapeHtml(order.order_number)}" data-status-next="preparing">Start Cooking</button>` : ''}
        ${order.status === 'preparing' ? `<button class="btn-sm btn-ready" data-status-order="${escapeHtml(order.order_number)}" data-status-next="ready">Mark Ready</button>` : ''}
        ${order.status === 'ready' ? `<button class="btn-sm btn-complete" data-status-order="${escapeHtml(order.order_number)}" data-status-next="completed">Complete Order</button>` : ''}
        ${['placed', 'confirmed', 'preparing'].includes(order.status) ? `<button class="btn-sm btn-cancel" data-status-order="${escapeHtml(order.order_number)}" data-status-next="cancelled">Cancel</button>` : ''}
      </div>
    </article>
  `;
}

export function renderCustomizeModal(item, draft) {
  const variants = item.variants && item.variants.length > 0 ? item.variants : [{ name: 'Regular', priceDelta: 0 }];
  const selectedVariantObj = variants.find((v) => v.name === draft.variantName) || variants[0];
  const addonsTotal = (item.addons || [])
    .filter((a) => draft.addons.includes(a.name))
    .reduce((sum, a) => sum + Number(a.price), 0);
  const unitPrice = item.price + Number(selectedVariantObj.priceDelta || 0) + addonsTotal;

  return `
    <div class="modal-header">
      <div style="display:flex; gap:12px; align-items:center;">
        <img class="modal-dish-thumb" src="${escapeHtml(item.image_url?.startsWith('/') ? `.${item.image_url}` : item.image_url)}" alt="${escapeHtml(item.name)}" />
        <div>
          <h2 class="modal-title">${escapeHtml(item.name)}</h2>
          <div style="font-size:0.84rem; color:var(--text-muted); margin-top:4px;">${escapeHtml(item.description)}</div>
        </div>
      </div>
      <button class="close-btn" data-close-modal aria-label="Close">✕</button>
    </div>

    <div class="section-label">Choose Portion / Size</div>
    <div class="option-list">
      ${variants
        .map((v) => {
          const checked = v.name === selectedVariantObj.name;
          return `
            <label class="option-row ${checked ? 'selected' : ''}">
              <span class="option-left">
                <input type="radio" name="variant" value="${escapeHtml(v.name)}" ${checked ? 'checked' : ''} data-draft-variant="${escapeHtml(v.name)}" />
                <span>${escapeHtml(v.name)}</span>
              </span>
              <strong>${formatINR(item.price + Number(v.priceDelta || 0))}</strong>
            </label>
          `;
        })
        .join('')}
    </div>

    ${
      item.addons && item.addons.length > 0
        ? `
          <div class="section-label">Add Extras (Optional)</div>
          <div class="option-list">
            ${item.addons
              .map((a) => {
                const checked = draft.addons.includes(a.name);
                return `
                  <label class="option-row ${checked ? 'selected' : ''}">
                    <span class="option-left">
                      <input type="checkbox" ${checked ? 'checked' : ''} data-draft-addon="${escapeHtml(a.name)}" />
                      <span>${escapeHtml(a.name)}</span>
                    </span>
                    <span>+${formatINR(a.price)}</span>
                  </label>
                `;
              })
              .join('')}
          </div>
        `
        : ''
    }

    <div class="section-label">Cooking Instructions</div>
    <input
      id="draft-instructions-input"
      class="form-input"
      placeholder="e.g., Less spicy, no onion, pack chutney separately"
      value="${escapeHtml(draft.instructions || '')}"
    />

    <div style="display:flex; align-items:center; gap:12px; margin-top:18px;">
      <div class="qty-stepper" style="height:46px;">
        <button id="draft-qty-dec" style="width:40px; height:46px;">−</button>
        <span style="min-width:30px;">${draft.quantity}</span>
        <button id="draft-qty-inc" style="width:40px; height:46px;">+</button>
      </div>
      <button class="primary-btn" id="confirm-add-item-btn">
        Add to Cart • ${formatINR(unitPrice * draft.quantity)}
      </button>
    </div>
  `;
}

export function renderCheckoutModal(state) {
  const { cart, orderMode, appliedPromo, checkoutForm, promos } = state;
  const summary = calculateCartSummary(cart, orderMode, appliedPromo);

  return `
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Checkout (${formatOrderMode(orderMode)})</h2>
        <div style="font-size:0.82rem; color:var(--text-muted);">${summary.totalCount} item${summary.totalCount === 1 ? '' : 's'} • Total ${formatINR(summary.total)}</div>
      </div>
      <button class="close-btn" data-close-modal aria-label="Close">✕</button>
    </div>

    <form id="checkout-form" class="form-grid">
      <div class="form-grid two-col">
        <div class="form-field">
          <label for="co-name">Your Name *</label>
          <input id="co-name" class="form-input" required placeholder="e.g. Rahul Verma" value="${escapeHtml(checkoutForm.customer_name)}" />
        </div>
        <div class="form-field">
          <label for="co-phone">Mobile Number *</label>
          <input id="co-phone" class="form-input" required type="tel" placeholder="10-digit mobile" value="${escapeHtml(checkoutForm.customer_phone)}" />
        </div>
      </div>

      ${
        orderMode === 'delivery'
          ? `<div class="form-field">
              <label for="co-address">Delivery Address *</label>
              <textarea id="co-address" class="form-textarea" rows="2" required placeholder="House/Flat No, Street, Landmark">${escapeHtml(checkoutForm.delivery_address)}</textarea>
            </div>`
          : orderMode === 'dine_in'
          ? `<div class="form-field">
              <label for="co-table">Table Number *</label>
              <select id="co-table" class="form-select" required>
                ${['T-01', 'T-02', 'T-03', 'T-04', 'T-05', 'T-06', 'T-07', 'T-08', 'Patio-1', 'Patio-2']
                  .map((t) => `<option value="${t}" ${checkoutForm.table_number === t ? 'selected' : ''}>${t}</option>`)
                  .join('')}
              </select>
            </div>`
          : `<div class="form-field">
              <label for="co-pickup">Pickup Time Slot *</label>
              <select id="co-pickup" class="form-select" required>
                ${['ASAP (~15 mins)', 'In 30 mins', 'In 45 mins', 'In 1 hour']
                  .map((s) => `<option value="${s}" ${checkoutForm.pickup_slot === s ? 'selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
            </div>`
      }

      <div class="form-field">
        <label>Promo Code</label>
        <div class="promo-row">
          <input id="co-promo" class="form-input" placeholder="Enter promo code" value="${escapeHtml(checkoutForm.promo_input || appliedPromo?.code || '')}" />
          <button type="button" class="secondary-btn" id="apply-promo-btn">Apply</button>
        </div>
        <div class="promo-chips">
          ${promos.map((p) => `<button type="button" class="promo-chip" data-quick-promo="${escapeHtml(p.code)}">${escapeHtml(p.code)}</button>`).join('')}
        </div>
      </div>

      <div class="form-field">
        <label>Payment Method</label>
        <div class="dietary-filters">
          ${[
            { id: 'upi', label: '📱 UPI / QR' },
            { id: 'card', label: '💳 Card' },
            { id: 'cash', label: orderMode === 'delivery' ? '💵 Cash on Delivery' : '💵 Pay at Counter' },
          ]
            .map(
              (pm) => `
              <button type="button" class="filter-chip ${checkoutForm.payment_method === pm.id ? 'active' : ''}" data-pay-method="${pm.id}">
                ${pm.label}
              </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="form-field">
        <label for="co-notes">Order Note (Optional)</label>
        <input id="co-notes" class="form-input" placeholder="Call on arrival, send extra tissues..." value="${escapeHtml(checkoutForm.notes)}" />
      </div>

      <div class="bill-rows" style="margin:4px 0;">
        <div class="bill-row"><span>Subtotal</span><span>${formatINR(summary.subtotal)}</span></div>
        ${summary.discount > 0 ? `<div class="bill-row discount"><span>Discount (${escapeHtml(appliedPromo.code)})</span><span>−${formatINR(summary.discount)}</span></div>` : ''}
        <div class="bill-row"><span>GST (5%)</span><span>${formatINR(summary.tax)}</span></div>
        <div class="bill-row"><span>Delivery Fee</span><span>${summary.deliveryFee === 0 ? 'FREE' : formatINR(summary.deliveryFee)}</span></div>
        <div class="bill-row total"><span>Payable Amount</span><span>${formatINR(summary.total)}</span></div>
      </div>

      <button type="submit" class="primary-btn">Place Order • ${formatINR(summary.total)}</button>
    </form>
  `;
}

export function renderAddDishModal(categories) {
  return `
    <div class="modal-header">
      <h2 class="modal-title">+ Add New Menu Dish</h2>
      <button class="close-btn" data-close-modal aria-label="Close">✕</button>
    </div>
    <form id="add-dish-form" class="form-grid">
      <div class="form-field">
        <label for="dish-name">Dish Name *</label>
        <input id="dish-name" class="form-input" required placeholder="e.g. Kashmiri Rogan Josh" />
      </div>
      <div class="form-grid two-col">
        <div class="form-field">
          <label for="dish-cat">Category *</label>
          <select id="dish-cat" class="form-select">
            ${categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="dish-price">Price (₹) *</label>
          <input id="dish-price" class="form-input" type="number" min="10" required placeholder="299" />
        </div>
      </div>
      <div class="form-grid two-col">
        <div class="form-field">
          <label for="dish-diet">Dietary</label>
          <select id="dish-diet" class="form-select">
            <option value="veg">Veg</option>
            <option value="non_veg">Non-Veg</option>
            <option value="vegan">Vegan</option>
          </select>
        </div>
        <div class="form-field">
          <label for="dish-spice">Spice Level</label>
          <select id="dish-spice" class="form-select">
            <option value="0">Mild</option>
            <option value="1" selected>Medium</option>
            <option value="2">Spicy</option>
            <option value="3">Extra Hot</option>
          </select>
        </div>
      </div>
      <div class="form-field">
        <label for="dish-desc">Description</label>
        <textarea id="dish-desc" class="form-textarea" rows="2" placeholder="Describe ingredients and flavor..."></textarea>
      </div>
      <button type="submit" class="primary-btn">Save Dish to Live Menu</button>
    </form>
  `;
}
