import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-only-jwt-secret-with-at-least-32-characters';
}

const TEST_PASSWORD = 'test-password-123';
let server;
let baseUrl;
let defaultCategoryId;
let clientToken;
let secondClientToken;
let staffToken;

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.contentType !== null) {
    headers['Content-Type'] = options.contentType || 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
    body:
      options.body !== undefined && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });
  const text = await response.text();
  let body = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Keep non-JSON responses available to assertions.
  }
  return { status: response.status, body };
}

async function login(loginName) {
  const result = await request('/login', {
    method: 'POST',
    body: { login: loginName, password: TEST_PASSWORD },
  });
  assert.equal(result.status, 200);
  return result.body.token;
}

async function createProduct(overrides = {}) {
  return request('/products', {
    method: 'POST',
    token: staffToken,
    body: {
      name: 'Produkt testowy',
      description: 'Opis produktu',
      unit_price: 25.5,
      unit_weight: 1.25,
      category_id: defaultCategoryId,
      ...overrides,
    },
  });
}

async function createOrder(productId, token = clientToken) {
  return request('/orders', {
    method: 'POST',
    token,
    body: {
      phone: '+48 500 600 700',
      items: [{ product_id: productId, quantity: 1 }],
    },
  });
}

describe('Sklep Internetowy REST API', () => {
  before(async () => {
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

    const clientRole = await prisma.role.upsert({
      where: { name: 'KLIENT' },
      create: { name: 'KLIENT' },
      update: {},
    });
    const staffRole = await prisma.role.upsert({
      where: { name: 'PRACOWNIK' },
      create: { name: 'PRACOWNIK' },
      update: {},
    });
    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 4);
    await prisma.user.upsert({
      where: { login: 'test-klient' },
      create: {
        login: 'test-klient',
        username: 'test-klient',
        email: 'test-klient@example.com',
        passwordHash,
        roleId: clientRole.id,
      },
      update: { passwordHash, roleId: clientRole.id },
    });
    await prisma.user.upsert({
      where: { login: 'drugi-klient' },
      create: {
        login: 'drugi-klient',
        username: 'drugi-klient',
        email: 'drugi-klient@example.com',
        passwordHash,
        roleId: clientRole.id,
      },
      update: { passwordHash, roleId: clientRole.id },
    });
    await prisma.user.upsert({
      where: { login: 'test-pracownik' },
      create: {
        login: 'test-pracownik',
        username: 'test-pracownik',
        email: 'test-pracownik@example.com',
        passwordHash,
        roleId: staffRole.id,
      },
      update: { passwordHash, roleId: staffRole.id },
    });

    const category = await prisma.category.findFirst({ orderBy: { id: 'asc' } });
    defaultCategoryId = category.id;
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });

    clientToken = await login('test-klient');
    secondClientToken = await login('drugi-klient');
    staffToken = await login('test-pracownik');
  });

  beforeEach(async () => {
    await prisma.opinion.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.product.deleteMany();
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });

  it('zezwala na publiczne odczyty i wymaga tokenu przy operacjach chronionych', async () => {
    assert.equal((await request('/products')).status, 200);
    assert.equal((await request('/categories')).status, 200);
    assert.equal((await request('/order-statuses')).status, 200);
    assert.equal((await request('/orders')).status, 401);

    const noToken = await request('/products', {
      method: 'POST',
      body: { name: 'X' },
    });
    assert.equal(noToken.status, 401);

    const clientCannotManageProducts = await request('/products', {
      method: 'POST',
      token: clientToken,
      body: { name: 'X' },
    });
    assert.equal(clientCannotManageProducts.status, 403);

    const employeeCannotPlaceCustomerOrder = await request('/orders', {
      method: 'POST',
      token: staffToken,
      body: { phone: '501502503', items: [{ product_id: 1, quantity: 1 }] },
    });
    assert.equal(employeeCannotPlaceCustomerOrder.status, 403);
  });

  it('zwraca problem JSON dla nieznanego endpointu', async () => {
    const result = await request('/nieznany-endpoint');
    assert.equal(result.status, 404);
    assert.equal(result.body.status, 404);
    assert.equal(result.body.detail, 'Nie znaleziono endpointu.');
  });

  it('loguje użytkownika i odrzuca błędne dane uwierzytelniające', async () => {
    const result = await request('/login', {
      method: 'POST',
      body: { login: 'test-klient', password: TEST_PASSWORD },
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.token_type, 'Bearer');
    assert.equal(result.body.expires_in, 3600);
    const storedUser = await prisma.user.findUnique({ where: { login: 'test-klient' } });
    assert.notEqual(storedUser.passwordHash, TEST_PASSWORD);
    assert.equal(await bcrypt.compare(TEST_PASSWORD, storedUser.passwordHash), true);

    const invalid = await request('/login', {
      method: 'POST',
      body: { login: 'test-klient', password: 'niepoprawne' },
    });
    assert.equal(invalid.status, 401);
  });

  it('poprawnie dodaje produkt jako pracownik', async () => {
    const payload = {
      name: 'Klawiatura mechaniczna',
      description: '<p>Przełączniki liniowe</p>',
      unit_price: 299.99,
      unit_weight: 0.85,
      category_id: defaultCategoryId,
    };
    const { status, body } = await request('/products', {
      method: 'POST',
      token: staffToken,
      body: payload,
    });

    assert.equal(status, 201);
    assert.equal(body.name, payload.name);
    assert.equal(Number(body.unit_price), payload.unit_price);
    assert.equal(body.category_id, defaultCategoryId);
  });

  it('odrzuca produkt z niepoprawnymi danymi', async () => {
    const result = await createProduct({ unit_price: -1 });
    assert.equal(result.status, 422);
    assert.equal(result.body.field, 'unit_price');

    const missingCategory = await createProduct({ category_id: 999999 });
    assert.equal(missingCategory.status, 422);
    assert.equal(missingCategory.body.field, 'category_id');
  });

  it('tworzy zamówienie z cenami pobranymi z bazy i zachowuje je po zmianie ceny produktu', async () => {
    const productA = await createProduct({ name: 'Monitor', unit_price: 1000 });
    const productB = await createProduct({ name: 'Kabel', unit_price: 45.5 });
    const order = await request('/orders', {
      method: 'POST',
      token: clientToken,
      body: {
        phone: '+48 500 600 700',
        items: [
          { product_id: productA.body.id, quantity: 2, unit_price: 0.01 },
          { product_id: productB.body.id, quantity: 3 },
        ],
      },
    });

    assert.equal(order.status, 201);
    assert.equal(order.body.username, 'test-klient');
    assert.equal(order.body.status_name, 'NIEZATWIERDZONE');
    assert.equal(order.body.total_price, '2136.50');
    assert.equal(Number(order.body.items[0].unit_price), 1000);

    const updatedProduct = await request(`/products/${productA.body.id}`, {
      method: 'PATCH',
      token: staffToken,
      body: { unit_price: 350 },
    });
    assert.equal(updatedProduct.status, 200);
    const fetchedOrder = await request(`/orders/${order.body.id}`, { token: clientToken });
    assert.equal(fetchedOrder.status, 200);
    assert.equal(fetchedOrder.body.total_price, '2136.50');
    assert.equal(Number(fetchedOrder.body.items[0].unit_price), 1000);
  });

  it('odrzuca zamówienie z nieistniejącym produktem bez częściowego zapisu', async () => {
    const product = await createProduct();
    const result = await request('/orders', {
      method: 'POST',
      token: clientToken,
      body: {
        phone: '501502503',
        items: [
          { product_id: product.body.id, quantity: 1 },
          { product_id: 999999, quantity: 2 },
        ],
      },
    });
    assert.equal(result.status, 422);
    assert.equal((await request('/orders', { token: staffToken })).body.length, 0);
  });

  it('ogranicza zamówienia do ich właściciela, a pracownik może przeglądać wszystkie', async () => {
    const product = await createProduct();
    const order = await createOrder(product.body.id);

    assert.equal((await request(`/orders/${order.body.id}`, { token: secondClientToken })).status, 403);
    assert.equal((await request('/orders', { token: secondClientToken })).body.length, 0);
    assert.equal((await request('/orders', { token: staffToken })).body.length, 1);
    assert.equal(
      (await request(`/orders?username=${encodeURIComponent('drugi-klient')}`, { token: clientToken })).status,
      403
    );
  });

  it('ogranicza zmianę stanu zamówienia do pracownika i waliduje przejścia', async () => {
    const product = await createProduct();
    const order = await createOrder(product.body.id);

    const forbidden = await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: clientToken,
      body: { status: 'ANULOWANE' },
    });
    assert.equal(forbidden.status, 403);

    const skip = await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'ZREALIZOWANE' },
    });
    assert.equal(skip.status, 409);

    const cancel = await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'ANULOWANE' },
    });
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.status_name, 'ANULOWANE');
  });

  it('importuje produkty z JSON i odrzuca ponowną inicjalizację', async () => {
    const products = [
      {
        name: 'Import A',
        description: 'Opis A',
        unit_price: 10,
        unit_weight: 0.5,
        category_id: defaultCategoryId,
      },
      {
        name: 'Import B',
        description: 'Opis B',
        unit_price: 20,
        unit_weight: 1,
        category_id: defaultCategoryId,
      },
    ];
    const imported = await request('/init', {
      method: 'POST',
      token: staffToken,
      body: products,
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.body.added_count, 2);

    const repeated = await request('/init', {
      method: 'POST',
      token: staffToken,
      body: products,
    });
    assert.equal(repeated.status, 409);
  });

  it('nie importuje częściowych danych przy błędzie walidacji lub duplikacie', async () => {
    const invalid = await request('/init', {
      method: 'POST',
      token: staffToken,
      body: [
        {
          name: 'Poprawny',
          description: 'Opis',
          unit_price: 10,
          unit_weight: 1,
          category_id: defaultCategoryId,
        },
        {
          name: 'Niepoprawny',
          description: '',
          unit_price: 20,
          unit_weight: 1,
          category_id: defaultCategoryId,
        },
      ],
    });
    assert.equal(invalid.status, 422);
    assert.equal(await prisma.product.count(), 0);

    const duplicate = await request('/init', {
      method: 'POST',
      token: staffToken,
      body: [
        {
          name: 'Ten sam',
          description: 'A',
          unit_price: 10,
          unit_weight: 1,
          category_id: defaultCategoryId,
        },
        {
          name: ' ten sam ',
          description: 'B',
          unit_price: 20,
          unit_weight: 1,
          category_id: defaultCategoryId,
        },
      ],
    });
    assert.equal(duplicate.status, 422);
    assert.equal(await prisma.product.count(), 0);

    const missingCategory = await request('/init', {
      method: 'POST',
      token: staffToken,
      body: [
        {
          name: 'Nieznana kategoria',
          description: 'Opis',
          unit_price: 10,
          unit_weight: 1,
          category_id: 999999,
        },
      ],
    });
    assert.equal(missingCategory.status, 422);
    assert.equal(await prisma.product.count(), 0);
  });

  it('importuje produkty z CSV i sprawdza jego nagłówki', async () => {
    const csv =
      'name,description,unit_price,unit_weight,category_id\n' +
      `"CSV produkt","Opis, z przecinkiem",12.5,0.2,${defaultCategoryId}\n`;
    const imported = await request('/init', {
      method: 'POST',
      token: staffToken,
      contentType: 'text/csv',
      body: csv,
    });
    assert.equal(imported.status, 200);
    assert.equal(imported.body.added_count, 1);
    assert.equal((await prisma.product.findFirst()).description, 'Opis, z przecinkiem');

    const badCsv = await request('/init', {
      method: 'POST',
      token: staffToken,
      contentType: 'text/csv',
      body: 'name,description\nprodukt,opis',
    });
    assert.equal(badCsv.status, 400);
  });

  it('zabezpiecza import przed nieautoryzowanym dostępem', async () => {
    const unauthenticated = await request('/init', { method: 'POST', body: [] });
    assert.equal(unauthenticated.status, 401);
    const client = await request('/init', { method: 'POST', token: clientToken, body: [] });
    assert.equal(client.status, 403);
  });

  it('zwraca 503 bez klucza dostawcy SEO', async () => {
    const product = await createProduct();
    const previousApiKey = process.env.GROQ_API_KEY;
    try {
      delete process.env.GROQ_API_KEY;
      const result = await request(`/products/${product.body.id}/seo-description`, {
        method: 'POST',
        token: staffToken,
      });
      assert.equal(result.status, 503);
    } finally {
      if (previousApiKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = previousApiKey;
    }
  });

  it('pozwala właścicielowi dodać jedną opinię po zakończeniu zamówienia', async () => {
    const product = await createProduct();
    const order = await createOrder(product.body.id);
    await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'ZATWIERDZONE' },
    });
    await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'ZREALIZOWANE' },
    });

    const created = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: clientToken,
      body: { rating: 5, content: 'Szybka i sprawna obsługa.' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.rating, 5);
    assert.equal(typeof created.body.created_at, 'string');

    const duplicate = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: clientToken,
      body: { rating: 4, content: 'Druga opinia.' },
    });
    assert.equal(duplicate.status, 409);

    const fetched = await request(`/orders/${order.body.id}/opinions`, { token: staffToken });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.content, 'Szybka i sprawna obsługa.');
    assert.equal(
      (await request(`/orders/${order.body.id}/opinions`, { token: secondClientToken })).status,
      403
    );
  });

  it('odrzuca opinię dla niekońcowego zamówienia, złą ocenę i próbę innego klienta', async () => {
    const product = await createProduct();
    const order = await createOrder(product.body.id);
    const activeOrder = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: clientToken,
      body: { rating: 5, content: 'Za wcześnie.' },
    });
    assert.equal(activeOrder.status, 409);

    await request(`/orders/${order.body.id}/status`, {
      method: 'PATCH',
      token: staffToken,
      body: { status: 'ANULOWANE' },
    });
    const invalidRating = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: clientToken,
      body: { rating: 6, content: 'Zła ocena.' },
    });
    assert.equal(invalidRating.status, 422);

    const emptyContent = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: clientToken,
      body: { rating: 5, content: '   ' },
    });
    assert.equal(emptyContent.status, 422);

    const wrongOwner = await request(`/orders/${order.body.id}/opinions`, {
      method: 'POST',
      token: secondClientToken,
      body: { rating: 5, content: 'Nie moje zamówienie.' },
    });
    assert.equal(wrongOwner.status, 403);
  });
});
