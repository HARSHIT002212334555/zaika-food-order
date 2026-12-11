import {
  renderAddDishModal,
  renderCartPanel,
  renderCheckoutModal,
  renderCustomizeModal,
  renderKitchenView,
  renderMenuView,
  renderOffersView,
  renderOrdersView,
} from './components.js';
import { calculateCartSummary, formatINR } from './formatters.js';

const STORAGE_CART_KEY = 'zaika_cart_v1';
const STORAGE_ORDERS_KEY = 'zaika_my_order_numbers_v1';
const STORAGE_FORM_KEY = 'zaika_checkout_profile_v1';

const state = {
  view: 'menu', // 'menu' | 'offers' | 'orders' | 'kitchen'
  orderMode: 'delivery', // 'delivery' | 'dine_in' | 'pickup'
  categories: [],
  menuItems: [],
  promos: [],
  selectedCategory: 'all',
  dietaryFilter: 'all',
  searchQuery: '',
  cart: loadJson(STORAGE_CART_KEY, []),
  appliedPromo: null,
  myOrderNumbers: loadJson(STORAGE_ORDERS_KEY, []),
  myOrders: [],
  orderLookupInput: '',
  kitchenOrders: [],
  kitchenStats: { active_orders: 0, total_orders: 0, completed_orders: 0, total_revenue: 0 },
  kitchenFilter: 'active',
  kitchenTab: 'orders',
  modal: null, // { type: 'customize' | 'cart' | 'checkout' | 'add_dish', item?, draft? }
  checkoutForm: {
    customer_name: '',
    customer_phone: '',
    delivery_address: '',
    table_number: 'T-01',
    pickup_slot: 'ASAP (~15 mins)',
    payment_method: 'upi',
    promo_input: '',
    notes: '',
    ...loadJson(STORAGE_FORM_KEY, {}),
  },
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveCart() {
  localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
}

function saveOrderNumbers() {
  localStorage.setItem(STORAGE_ORDERS_KEY, JSON.stringify(state.myOrderNumbers.slice(0, 20)));
}

function saveCheckoutProfile() {
  localStorage.setItem(
    STORAGE_FORM_KEY,
    JSON.stringify({
      customer_name: state.checkoutForm.customer_name,
      customer_phone: state.checkoutForm.customer_phone,
      delivery_address: state.checkoutForm.delivery_address,
      table_number: state.checkoutForm.table_number,
      pickup_slot: state.checkoutForm.pickup_slot,
      payment_method: state.checkoutForm.payment_method,
    })
  );
}

const mainEl = document.getElementById('main-content');
const modalOverlayEl = document.getElementById('modal-overlay');
const modalSheetEl = document.getElementById('modal-sheet');
const mobileCartBarEl = document.getElementById('mobile-cart-bar');
const mobileCartCountEl = document.getElementById('mobile-cart-count');
const mobileCartTotalEl = document.getElementById('mobile-cart-total');
const toastContainerEl = document.getElementById('toast-container');

function showToast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastContainerEl.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

async function apiFetch(url, options = {}) {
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

async function loadMenu() {
  const data = await apiFetch('/api/menu');
  state.categories = data.categories || [];
  state.menuItems = data.items || [];
  state.promos = data.promos || [];
}

async function loadMyOrders() {
  if (state.myOrderNumbers.length === 0) {
    state.myOrders = [];
    return;
  }
  const results = await Promise.all(
    state.myOrderNumbers.map((num) => apiFetch(`/api/orders/${encodeURIComponent(num)}`).then((d) => d.order).catch(() => null))
  );
  state.myOrders = results.filter(Boolean);
  updateOrderBadges();
}

async function loadKitchenOrders() {
  const data = await apiFetch('/api/orders?limit=80');
  state.kitchenOrders = data.orders || [];
  state.kitchenStats = data.stats || state.kitchenStats;
}

function updateOrderBadges() {
  const activeCount = state.myOrders.filter((o) => ['placed', 'confirmed', 'preparing', 'ready'].includes(o.status)).length;
  for (const id of ['desktop-orders-badge', 'mobile-orders-badge']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.textContent = String(activeCount);
    el.classList.toggle('hidden', activeCount === 0);
  }
}

function updateMobileCartBar() {
  const summary = calculateCartSummary(state.cart, state.orderMode, state.appliedPromo);
  const showBar = state.view === 'menu' && summary.totalCount > 0;
  mobileCartBarEl.classList.toggle('hidden', !showBar);
  mobileCartCountEl.textContent = `${summary.totalCount} item${summary.totalCount === 1 ? '' : 's'}`;
  mobileCartTotalEl.textContent = formatINR(summary.total);
}

function updateNavIndicators() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.view);
  });
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === state.orderMode);
  });
}

function render() {
  const activeId = document.activeElement?.id;
  const selStart = document.activeElement?.selectionStart;
  const selEnd = document.activeElement?.selectionEnd;

  updateNavIndicators();
  updateMobileCartBar();
  updateOrderBadges();

  if (state.view === 'menu') {
    mainEl.innerHTML = renderMenuView(state);
  } else if (state.view === 'offers') {
    mainEl.innerHTML = renderOffersView(state);
  } else if (state.view === 'orders') {
    mainEl.innerHTML = renderOrdersView(state);
  } else if (state.view === 'kitchen') {
    mainEl.innerHTML = renderKitchenView(state);
  }

  renderModal();

  if (activeId && document.getElementById(activeId)) {
    const el = document.getElementById(activeId);
    el.focus();
    if (typeof selStart === 'number' && el.setSelectionRange) {
      el.setSelectionRange(selStart, selEnd ?? selStart);
    }
  }
}

function renderModal() {
  if (!state.modal) {
    modalOverlayEl.classList.add('hidden');
    modalSheetEl.innerHTML = '';
    return;
  }

  modalOverlayEl.classList.remove('hidden');

  if (state.modal.type === 'customize') {
    modalSheetEl.innerHTML = renderCustomizeModal(state.modal.item, state.modal.draft);
  } else if (state.modal.type === 'cart') {
    modalSheetEl.innerHTML = `
      <div class="modal-header">
        <h2 class="modal-title">Your Order Cart</h2>
        <button class="close-btn" data-close-modal aria-label="Close">✕</button>
      </div>
      ${renderCartPanel(state.cart, state.orderMode, state.appliedPromo, { isSheet: true })}
    `;
  } else if (state.modal.type === 'checkout') {
    modalSheetEl.innerHTML = renderCheckoutModal(state);
  } else if (state.modal.type === 'add_dish') {
    modalSheetEl.innerHTML = renderAddDishModal(state.categories);
  }
}

function openCustomizeModal(itemId) {
  const item = state.menuItems.find((m) => m.id === Number(itemId));
  if (!item || !item.is_available) return;

  const hasVariants = item.variants && item.variants.length > 1;
  const hasAddons = item.addons && item.addons.length > 0;

  // Quick-add directly if no choices needed and not already in cart
  if (!hasVariants && !hasAddons) {
    addItemToCart(item, item.variants?.[0]?.name || 'Regular', [], '', 1);
    showToast(`Added ${item.name} to cart`);
    render();
    return;
  }

  state.modal = {
    type: 'customize',
    item,
    draft: {
      variantName: item.variants?.[0]?.name || 'Regular',
      addons: [],
      instructions: '',
      quantity: 1,
    },
  };
  renderModal();
}

function addItemToCart(item, variantName, addonNames, instructions, quantity) {
  const variants = item.variants || [];
  const variantObj = variants.find((v) => v.name === variantName);
  const variantDelta = Number(variantObj?.priceDelta || 0);
  const addonsTotal = (item.addons || [])
    .filter((a) => addonNames.includes(a.name))
    .reduce((sum, a) => sum + Number(a.price), 0);

  const unitPrice = item.price + variantDelta + addonsTotal;
  const sortedAddons = [...addonNames].sort();
  const key = `${item.id}::${variantName}::${sortedAddons.join('|')}::${instructions.trim()}`;

  const existing = state.cart.find((c) => c.key === key);
  if (existing) {
    existing.quantity += quantity;
  } else {
    state.cart.push({
      key,
      menuItemId: item.id,
      name: item.name,
      variantName,
      addons: sortedAddons,
      instructions: instructions.trim(),
      unitPrice,
      quantity,
    });
  }
  saveCart();
}

function updateCartQuantity(key, delta) {
  const idx = state.cart.findIndex((c) => c.key === key);
  if (idx === -1) return;
  state.cart[idx].quantity += delta;
  if (state.cart[idx].quantity <= 0) {
    state.cart.splice(idx, 1);
  }
  saveCart();
  render();
}

function decrementLatestForItem(menuItemId) {
  for (let i = state.cart.length - 1; i >= 0; i--) {
    if (state.cart[i].menuItemId === Number(menuItemId)) {
      updateCartQuantity(state.cart[i].key, -1);
      return;
    }
  }
}

async function applyPromoCode(code) {
  const summary = calculateCartSummary(state.cart, state.orderMode, null);
  try {
    const result = await apiFetch('/api/promos/validate', {
      method: 'POST',
      body: JSON.stringify({
        code,
        subtotal: summary.subtotal,
        order_mode: state.orderMode,
      }),
    });
    const promoMeta = state.promos.find((p) => p.code === result.code);
    state.appliedPromo = {
      ...result,
      minOrder: promoMeta?.min_order || 0,
    };
    state.checkoutForm.promo_input = result.code;
    showToast(`Promo ${result.code} applied!`);
    render();
  } catch (err) {
    state.appliedPromo = null;
    showToast(err.message);
    render();
  }
}

async function switchView(view) {
  state.view = view;
  state.modal = null;
  if (view === 'orders') {
    await loadMyOrders();
  } else if (view === 'kitchen') {
    await loadKitchenOrders();
  }
  render();
}

function syncCheckoutInputsFromDom() {
  const map = {
    'co-name': 'customer_name',
    'co-phone': 'customer_phone',
    'co-address': 'delivery_address',
    'co-table': 'table_number',
    'co-pickup': 'pickup_slot',
    'co-promo': 'promo_input',
    'co-notes': 'notes',
  };
  for (const [id, field] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) state.checkoutForm[field] = el.value;
  }
}

function setupEventListeners() {
  // Global click delegation
  document.addEventListener('click', async (e) => {
    const target = e.target;

    // Navigation
    const navBtn = target.closest('[data-view], [data-nav]');
    if (navBtn) {
      const view = navBtn.dataset.view || navBtn.dataset.nav;
      await switchView(view);
      return;
    }

    // Order Mode Switcher
    const modeBtn = target.closest('[data-mode]');
    if (modeBtn) {
      state.orderMode = modeBtn.dataset.mode;
      render();
      return;
    }

    // Dietary filters
    const dietBtn = target.closest('[data-diet]');
    if (dietBtn) {
      state.dietaryFilter = dietBtn.dataset.diet;
      render();
      return;
    }

    // Category tabs
    const catBtn = target.closest('[data-category]');
    if (catBtn) {
      state.selectedCategory = catBtn.dataset.category;
      render();
      return;
    }

    if (target.id === 'reset-filters-btn') {
      state.selectedCategory = 'all';
      state.dietaryFilter = 'all';
      state.searchQuery = '';
      render();
      return;
    }

    // Open customize modal / quick add
    const openCustBtn = target.closest('[data-open-customize]');
    if (openCustBtn) {
      openCustomizeModal(openCustBtn.dataset.openCustomize);
      return;
    }

    const quickDecBtn = target.closest('[data-quick-dec]');
    if (quickDecBtn) {
      decrementLatestForItem(quickDecBtn.dataset.quickDec);
      return;
    }

    // Cart item steppers
    const cartInc = target.closest('[data-cart-inc]');
    if (cartInc) {
      updateCartQuantity(cartInc.dataset.cartInc, 1);
      return;
    }

    const cartDec = target.closest('[data-cart-dec]');
    if (cartDec) {
      updateCartQuantity(cartDec.dataset.cartDec, -1);
      return;
    }

    if (target.id === 'clear-cart-btn') {
      state.cart = [];
      state.appliedPromo = null;
      saveCart();
      if (state.modal?.type === 'cart') state.modal = null;
      render();
      return;
    }

    // Mobile Cart Bar -> Cart Sheet
    if (target.closest('#mobile-cart-open-btn')) {
      state.modal = { type: 'cart' };
      renderModal();
      return;
    }

    // Proceed to checkout
    if (target.id === 'proceed-checkout-btn') {
      if (state.cart.length === 0) return;
      state.modal = { type: 'checkout' };
      renderModal();
      return;
    }

    // Close Modal
    if (target.closest('[data-close-modal]') || target === modalOverlayEl) {
      state.modal = null;
      renderModal();
      return;
    }

    // Customize modal qty & confirm
    if (target.id === 'draft-qty-dec' && state.modal?.type === 'customize') {
      state.modal.draft.quantity = Math.max(1, state.modal.draft.quantity - 1);
      renderModal();
      return;
    }
    if (target.id === 'draft-qty-inc' && state.modal?.type === 'customize') {
      state.modal.draft.quantity = Math.min(25, state.modal.draft.quantity + 1);
      renderModal();
      return;
    }
    if (target.id === 'confirm-add-item-btn' && state.modal?.type === 'customize') {
      const instEl = document.getElementById('draft-instructions-input');
      const instructions = instEl ? instEl.value : state.modal.draft.instructions;
      addItemToCart(
        state.modal.item,
        state.modal.draft.variantName,
        state.modal.draft.addons,
        instructions,
        state.modal.draft.quantity
      );
      const addedName = state.modal.item.name;
      state.modal = null;
      showToast(`Added ${addedName} to cart`);
      render();
      return;
    }

    // Payment method selection
    const payBtn = target.closest('[data-pay-method]');
    if (payBtn) {
      syncCheckoutInputsFromDom();
      state.checkoutForm.payment_method = payBtn.dataset.payMethod;
      renderModal();
      return;
    }

    // Apply promo inside checkout or offers
    if (target.id === 'apply-promo-btn') {
      syncCheckoutInputsFromDom();
      await applyPromoCode(state.checkoutForm.promo_input);
      return;
    }

    const quickPromoBtn = target.closest('[data-quick-promo]');
    if (quickPromoBtn) {
      syncCheckoutInputsFromDom();
      await applyPromoCode(quickPromoBtn.dataset.quickPromo);
      return;
    }

    const offerApplyBtn = target.closest('[data-apply-promo-nav]');
    if (offerApplyBtn) {
      const code = offerApplyBtn.dataset.applyPromoNav;
      if (state.cart.length === 0) {
        state.checkoutForm.promo_input = code;
        showToast(`Code ${code} saved! Add items to your cart to use it.`);
        await switchView('menu');
      } else {
        await applyPromoCode(code);
        await switchView('menu');
      }
      return;
    }

    // Kitchen Tabs & Filters
    const kTab = target.closest('[data-kitchen-tab]');
    if (kTab) {
      state.kitchenTab = kTab.dataset.kitchenTab;
      render();
      return;
    }
    const kFilter = target.closest('[data-kitchen-filter]');
    if (kFilter) {
      state.kitchenFilter = kFilter.dataset.kitchenFilter;
      render();
      return;
    }

    // Kitchen Order Status Update
    const statusBtn = target.closest('[data-status-order]');
    if (statusBtn) {
      const orderNum = statusBtn.dataset.statusOrder;
      const nextStatus = statusBtn.dataset.statusNext;
      try {
        await apiFetch(`/api/orders/${encodeURIComponent(orderNum)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        showToast(`${orderNum} → ${nextStatus.toUpperCase()}`);
        await loadKitchenOrders();
        render();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    // Kitchen Menu Toggle Availability
    const availBtn = target.closest('[data-toggle-avail]');
    if (availBtn) {
      const id = availBtn.dataset.toggleAvail;
      const nextAvail = availBtn.dataset.nextAvail === '1';
      try {
        await apiFetch(`/api/admin/menu/${id}/availability`, {
          method: 'PATCH',
          body: JSON.stringify({ is_available: nextAvail }),
        });
        await loadMenu();
        showToast(nextAvail ? 'Dish marked In Stock' : 'Dish marked Sold Out');
        render();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    // Kitchen Delete Dish
    const delBtn = target.closest('[data-delete-dish]');
    if (delBtn) {
      const id = delBtn.dataset.deleteDish;
      try {
        await apiFetch(`/api/admin/menu/${id}`, { method: 'DELETE' });
        await loadMenu();
        showToast('Dish removed from menu');
        render();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (target.id === 'open-add-dish-btn') {
      state.modal = { type: 'add_dish' };
      renderModal();
      return;
    }
  });

  // Input & Change delegation
  document.addEventListener('input', (e) => {
    const target = e.target;
    if (target.id === 'menu-search-input') {
      state.searchQuery = target.value;
      render();
    } else if (target.id === 'draft-instructions-input' && state.modal?.type === 'customize') {
      state.modal.draft.instructions = target.value;
    } else if (target.id === 'order-lookup-input') {
      state.orderLookupInput = target.value;
    }
  });

  document.addEventListener('change', (e) => {
    const target = e.target;
    if (target.dataset.draftVariant && state.modal?.type === 'customize') {
      state.modal.draft.variantName = target.dataset.draftVariant;
      renderModal();
    } else if (target.dataset.draftAddon && state.modal?.type === 'customize') {
      const name = target.dataset.draftAddon;
      const list = state.modal.draft.addons;
      if (target.checked && !list.includes(name)) list.push(name);
      if (!target.checked) state.modal.draft.addons = list.filter((a) => a !== name);
      renderModal();
    }
  });

  // Form submissions
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;

    if (form.id === 'checkout-form') {
      syncCheckoutInputsFromDom();
      saveCheckoutProfile();

      const payload = {
        customer_name: state.checkoutForm.customer_name,
        customer_phone: state.checkoutForm.customer_phone,
        order_mode: state.orderMode,
        delivery_address: state.orderMode === 'delivery' ? state.checkoutForm.delivery_address : null,
        table_number: state.orderMode === 'dine_in' ? state.checkoutForm.table_number : null,
        pickup_slot: state.orderMode === 'pickup' ? state.checkoutForm.pickup_slot : null,
        payment_method: state.checkoutForm.payment_method,
        promo_code: state.appliedPromo?.code || state.checkoutForm.promo_input || null,
        notes: state.checkoutForm.notes || null,
        items: state.cart.map((c) => ({
          menu_item_id: c.menuItemId,
          variant_name: c.variantName,
          addons: c.addons,
          quantity: c.quantity,
          instructions: c.instructions,
        })),
      };

      try {
        const { order } = await apiFetch('/api/orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        state.cart = [];
        state.appliedPromo = null;
        saveCart();
        state.myOrderNumbers = [order.order_number, ...state.myOrderNumbers.filter((n) => n !== order.order_number)];
        saveOrderNumbers();
        state.modal = null;
        showToast(`Order ${order.order_number} placed!`);
        await switchView('orders');
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (form.id === 'order-lookup-form') {
      const query = state.orderLookupInput.trim();
      if (!query) return;
      try {
        if (query.toUpperCase().startsWith('ZK-')) {
          const { order } = await apiFetch(`/api/orders/${encodeURIComponent(query.toUpperCase())}`);
          if (!state.myOrderNumbers.includes(order.order_number)) {
            state.myOrderNumbers.unshift(order.order_number);
            saveOrderNumbers();
          }
          await loadMyOrders();
          render();
        } else {
          const { orders } = await apiFetch(`/api/orders?phone=${encodeURIComponent(query)}`);
          if (orders.length === 0) {
            showToast('No orders found for that phone number');
            return;
          }
          for (const o of orders) {
            if (!state.myOrderNumbers.includes(o.order_number)) {
              state.myOrderNumbers.push(o.order_number);
            }
          }
          saveOrderNumbers();
          state.myOrders = orders;
          render();
        }
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    if (form.id === 'add-dish-form') {
      const payload = {
        name: document.getElementById('dish-name').value,
        category_id: document.getElementById('dish-cat').value,
        price: Number(document.getElementById('dish-price').value),
        dietary: document.getElementById('dish-diet').value,
        spice_level: Number(document.getElementById('dish-spice').value),
        description: document.getElementById('dish-desc').value,
      };
      try {
        await apiFetch('/api/admin/menu', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await loadMenu();
        state.modal = null;
        showToast(`Added ${payload.name} to menu`);
        render();
      } catch (err) {
        showToast(err.message);
      }
    }
  });
}

function connectLiveStream() {
  const dot = document.getElementById('live-dot');
  const source = new EventSource('/api/stream');

  source.addEventListener('connected', () => {
    dot?.classList.add('connected');
  });

  source.addEventListener('order_created', async (ev) => {
    const payload = JSON.parse(ev.data);
    if (payload.stats) state.kitchenStats = payload.stats;
    if (state.view === 'kitchen') {
      await loadKitchenOrders();
      showToast(`New order received: ${payload.order.order_number}`);
      render();
    }
  });

  source.addEventListener('order_updated', async (ev) => {
    const payload = JSON.parse(ev.data);
    if (payload.stats) state.kitchenStats = payload.stats;
    if (state.myOrderNumbers.includes(payload.order.order_number)) {
      await loadMyOrders();
      showToast(`Order ${payload.order.order_number} is now ${payload.order.status.toUpperCase()}`);
      render();
    } else if (state.view === 'kitchen') {
      await loadKitchenOrders();
      render();
    }
  });

  source.addEventListener('menu_updated', async () => {
    await loadMenu();
    render();
  });

  source.onerror = () => {
    dot?.classList.remove('connected');
  };
}

async function init() {
  setupEventListeners();
  await loadMenu();
  await loadMyOrders();
  connectLiveStream();
  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

init();
