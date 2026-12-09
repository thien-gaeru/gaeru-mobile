'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

function fixture(mode, createOrder, online = true) {
  const src = fs.readFileSync(path.join(__dirname, '../www/app.js'), 'utf8');
  const start = src.indexOf('let submittingMobileOrder = false;');
  const end = src.indexOf('function initCareLookup()', start);
  assert.ok(start >= 0 && end > start);
  const calls = [];
  const map = new Map();
  const product = { slug: 'fixture', name: 'Fixture', priceVnd: 1000, variants: [{ id: 'fixture-sku', active: true }] };
  const cart = [{ slug: product.slug, name: product.name, quantity: 1, priceVnd: 1000 }];
  const AppState = { user: { email: 'fixture@example.invalid', phone: '0900000000' }, products: [product], orders: [], cart };
  const values = { name: 'Khách Kiểm Thử', phone: '0900000000', province: 'Hà Nội', address: 'Số nhà giả lập', note: '', ward: '' };
  const input = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value, classList: { remove() {}, add() {} }, focus() {} }]));
  const button = { disabled: false, textContent: 'Đặt hàng' };
  const context = vm.createContext({
    AppState, navigator: { onLine: online }, crypto: webcrypto, TextEncoder, Uint8Array,
    window: { GaeruAPI: { createOrder } },
    document: {
      getElementById(id) { return id.startsWith('btn-submit') ? button : input[id.replace(/^(?:instant-)?order-/, '')]; },
      querySelector() { return { value: 'cod' }; }
    },
    sessionStorage: { getItem(key) { return map.get(key) ?? null; }, setItem(key, value) { map.set(key, value); }, removeItem(key) { map.delete(key); } },
    SafeStorage: { setItem() {} },
    instantOrderState: { product, variant: product.variants[0], quantity: 1 },
    showToast(_text, kind) { calls.push(kind); }, showOrderSuccessModal(order) { calls.push(order.code); },
    renderAccountView() {}, renderCart() {}, saveCartToStorage() {}, closeInstantOrder() {}
  });
  vm.runInContext(src.slice(start, end), context);
  const handler = mode === 'instant' ? context.handleInstantCheckout : context.handleCheckout;
  return { run: () => handler({ preventDefault() {} }), AppState, calls, button };
}

for (const mode of ['instant', 'cart']) {
  test(mode + ' waits for the server and preserves cart after failure', async () => {
    const keys = [];
    const f = fixture(mode, async (body, key) => {
      assert.equal(body.items[0].variantId, 'fixture-sku');
      keys.push(key);
      if (keys.length === 1) throw new Error('Mất kết nối');
      if (keys.length === 2) return {};
      return { order: { orderNumber: 'GR-FIXTURE', totalVnd: 1300 } };
    });
    await f.run();
    await f.run();
    assert.equal(f.AppState.orders.length, 0);
    assert.equal(f.AppState.cart.length, 1);
    assert.equal(f.button.disabled, false);
    await f.run();
    assert.equal(new Set(keys).size, 1);
    assert.equal(f.AppState.orders[0].code, 'GR-FIXTURE');
    assert.equal(f.AppState.orders[0].totalVnd, 1300);
    assert.ok(f.calls.includes('GR-FIXTURE'));
  });
  test(mode + ' keeps the cart offline', async () => {
    const f = fixture(mode, async () => assert.fail('Offline must not call the server'), false);
    await f.run();
    assert.equal(f.AppState.orders.length, 0);
    assert.equal(f.AppState.cart.length, 1);
    assert.equal(f.calls.includes('success'), false);
  });
}
