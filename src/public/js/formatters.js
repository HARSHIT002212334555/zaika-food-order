export function formatINR(amount) {
  return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatSpice(level) {
  if (level <= 0) return 'Mild';
  if (level === 1) return '🌶️ Medium';
  if (level === 2) return '🌶️🌶️ Spicy';
  return '🌶️🌶️🌶️ Extra Hot';
}

export function formatOrderMode(mode) {
  if (mode === 'dine_in') return '🪑 Dine-In';
  if (mode === 'pickup') return '🛍️ Pickup';
  return '🛵 Delivery';
}

export function formatTime(isoOrSqlite) {
  if (!isoOrSqlite) return '';
  const normalized = isoOrSqlite.includes('T') ? isoOrSqlite : isoOrSqlite.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return isoOrSqlite;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function calculateCartSummary(cart, orderMode, appliedPromo) {
  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  let discount = 0;
  let freeDelivery = false;
  if (appliedPromo && appliedPromo.valid && subtotal >= (appliedPromo.minOrder || 0)) {
    discount = appliedPromo.discount || 0;
    freeDelivery = Boolean(appliedPromo.freeDelivery);
  }

  const discountedSubtotal = Math.max(0, subtotal - discount);
  const tax = Math.round(discountedSubtotal * 0.05);
  const deliveryFee = orderMode === 'delivery' && subtotal > 0 && !freeDelivery && subtotal < 499 ? 40 : 0;
  const total = discountedSubtotal + tax + deliveryFee;

  return { subtotal, totalCount, discount, tax, deliveryFee, total };
}

export const TRACKER_STEPS = [
  { key: 'placed', label: 'Placed', icon: '1' },
  { key: 'confirmed', label: 'Accepted', icon: '2' },
  { key: 'preparing', label: 'Cooking', icon: '3' },
  { key: 'ready', label: 'Ready', icon: '4' },
  { key: 'completed', label: 'Done', icon: '✓' },
];
