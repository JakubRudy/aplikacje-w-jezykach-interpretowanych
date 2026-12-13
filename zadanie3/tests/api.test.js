import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

let server;
let baseUrl;
let defaultCategoryId;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  return { status: response.status, body };
}

describe('Sklep Internetowy REST API', () => {
  before(async () => {
    // Upewniamy się, że słowniki są wypełnione nawet na świeżej bazie testowej
    await prisma.category.createMany({
      data: [
        { name: 'Elektronika' },
        { name: 'Książki' },
        { name: 'Odzież' },
        { name: 'Dom i ogród' },
      ],
      skipDuplicates: true,
    });

    await prisma.orderStatus.createMany({
      data: [
        { name: 'NIEZATWIERDZONE' },
        { name: 'ZATWIERDZONE' },
        { name: 'ANULOWANE' },
        { name: 'ZREALIZOWANE' },
      ],
      skipDuplicates: true,
    });

    const category = await prisma.category.findFirst({ orderBy: { id: 'asc' } });
    defaultCategoryId = category.id;

    // Uruchomienie serwera na wolnym porcie przydzielonym przez system
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    // Czyszczenie tabel transakcyjnych przed każdym testem zapewnia pełną powtarzalność
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.product.deleteMany();
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  it('1. Poprawnie dodaje nowy produkt (201 Created)', async () => {
    const payload = {
      name: 'Klawiatura mechaniczna',
      description: '<p>Przełączniki liniowe, podświetlenie RGB</p>',
      unit_price: 299.99,
      unit_weight: 0.85,
      category_id: defaultCategoryId,
    };

    const { status, body } = await request('/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    assert.equal(status, 201);
    assert.ok(Number.isInteger(body.id) && body.id > 0);
    assert.equal(body.name, payload.name);
    assert.equal(body.description, payload.description);
    assert.equal(Number(body.unit_price), 299.99);
    assert.equal(Number(body.unit_weight), 0.85);
    assert.equal(body.category_id, defaultCategoryId);
  });

  it('2. Odrzuca próbę dodania produktu z niepoprawnymi danymi (422 Unprocessable Content)', async () => {
    // Ujemna cena
    const negativePriceRes = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Mysz bezprzewodowa',
        description: 'Opis testowy',
        unit_price: -49.99,
        unit_weight: 0.12,
        category_id: defaultCategoryId,
      }),
    });

    assert.equal(negativePriceRes.status, 422);
    assert.equal(negativePriceRes.body.status, 422);
    assert.equal(negativePriceRes.body.field, 'unit_price');
    assert.ok(negativePriceRes.body.detail.length > 0);

    // Nieistniejąca kategoria
    const missingCategoryRes = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Mysz bezprzewodowa',
        description: 'Opis testowy',
        unit_price: 49.99,
        unit_weight: 0.12,
        category_id: 999999,
      }),
    });

    assert.equal(missingCategoryRes.status, 422);
    assert.equal(missingCategoryRes.body.field, 'category_id');
  });

  it('3. Poprawnie tworzy zamówienie z co najmniej dwoma różnymi produktami (201 Created)', async () => {
    const prodA = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Monitor 27"',
        description: 'IPS 144Hz',
        unit_price: 1000.0,
        unit_weight: 4.5,
        category_id: defaultCategoryId,
      }),
    });

    const prodB = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Kabel HDMI 2.1',
        description: 'Długość 2m',
        unit_price: 45.5,
        unit_weight: 0.15,
        category_id: defaultCategoryId,
      }),
    });

    const orderRes = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        username: 'anna_nowak',
        email: 'anna.nowak@example.com',
        phone: '+48 500 600 700',
        items: [
          { product_id: prodA.body.id, quantity: 2, unit_price: 0.01 }, // próba podmiany ceny powinna zostać zignorowana
          { product_id: prodB.body.id, quantity: 3 },
        ],
      }),
    });

    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.status_name, 'NIEZATWIERDZONE');
    assert.equal(orderRes.body.approved_at, null);
    assert.equal(orderRes.body.username, 'anna_nowak');
    assert.equal(orderRes.body.items.length, 2);
    assert.equal(orderRes.body.total_price, '2136.50');

    const itemA = orderRes.body.items.find((i) => i.product_id === prodA.body.id);
    const itemB = orderRes.body.items.find((i) => i.product_id === prodB.body.id);
    assert.equal(Number(itemA.unit_price), 1000.0);
    assert.equal(itemA.quantity, 2);
    assert.equal(Number(itemB.unit_price), 45.5);
    assert.equal(itemB.quantity, 3);
  });

  it('4. Odrzuca próbę utworzenia zamówienia z nieistniejącym produktem i zachowuje atomowość (422)', async () => {
    const validProd = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Słuchawki studyjne',
        description: 'Zamknięte',
        unit_price: 350.0,
        unit_weight: 0.32,
        category_id: defaultCategoryId,
      }),
    });

    const orderRes = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        username: 'marek_test',
        email: 'marek@example.com',
        phone: '501502503',
        items: [
          { product_id: validProd.body.id, quantity: 1 },
          { product_id: 999999, quantity: 2 },
        ],
      }),
    });

    assert.equal(orderRes.status, 422);
    assert.equal(orderRes.body.field, 'items');

    // Weryfikacja atomowości: żadne częściowe zamówienie nie mogło trafić do bazy
    const allOrders = await request('/orders');
    assert.equal(allOrders.status, 200);
    assert.equal(allOrders.body.length, 0);
  });

  it('5. Odrzuca niedozwoloną zmianę stanu zamówienia (409 Conflict)', async () => {
    const prod = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Dysk SSD 1TB',
        description: 'NVMe PCIe 4.0',
        unit_price: 320.0,
        unit_weight: 0.05,
        category_id: defaultCategoryId,
      }),
    });

    const createdOrder = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        username: 'piotr_k',
        email: 'piotr@example.com',
        phone: '600700800',
        items: [{ product_id: prod.body.id, quantity: 1 }],
      }),
    });

    const orderId = createdOrder.body.id;

    // Niedozwolony przeskok: NIEZATWIERDZONE -> ZREALIZOWANE
    const skipRes = await request(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ZREALIZOWANE' }),
    });
    assert.equal(skipRes.status, 409);

    // Poprawne przejście do stanu końcowego: NIEZATWIERDZONE -> ANULOWANE
    const cancelRes = await request(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ANULOWANE' }),
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.status_name, 'ANULOWANE');

    // Próba zmiany ze stanu końcowego ANULOWANE -> ZATWIERDZONE
    const afterTerminalRes = await request(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ZATWIERDZONE' }),
    });
    assert.equal(afterTerminalRes.status, 409);
  });

  it('6. Zmiana ceny produktu nie wpływa na wartość wcześniej złożonego zamówienia', async () => {
    const prod = await request('/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Router Wi-Fi 6',
        description: 'Dwuzakresowy',
        unit_price: 200.0,
        unit_weight: 0.6,
        category_id: defaultCategoryId,
      }),
    });

    const createdOrder = await request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        username: 'kasia_w',
        email: 'kasia@example.com',
        phone: '700800900',
        items: [{ product_id: prod.body.id, quantity: 2 }],
      }),
    });

    assert.equal(createdOrder.status, 201);
    assert.equal(createdOrder.body.total_price, '400.00');

    // Aktualizacja ceny produktu w katalogu z 200.00 na 350.00
    const patchProd = await request(`/products/${prod.body.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ unit_price: 350.0 }),
    });
    assert.equal(patchProd.status, 200);
    assert.equal(Number(patchProd.body.unit_price), 350.0);

    // Sprawdzenie istniejącego zamówienia — cena i suma muszą pozostać niezmienione
    const fetchedOrder = await request(`/orders/${createdOrder.body.id}`);
    assert.equal(fetchedOrder.status, 200);
    assert.equal(fetchedOrder.body.total_price, '400.00');
    assert.equal(Number(fetchedOrder.body.items[0].unit_price), 200.0);
  });
});