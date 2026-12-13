import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const password = `live-test-${Date.now()}`;
const login = `seo-live-${Date.now()}`;
let server;
let baseUrl;
let userId;
let productId;

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = await response.json();
  return { status: response.status, body };
}

before(async () => {
  assert.ok(process.env.GROQ_API_KEY, 'Ustaw GROQ_API_KEY w pliku .env.');
  assert.ok(process.env.JWT_SECRET, 'Ustaw JWT_SECRET w pliku .env.');

  const role = await prisma.role.upsert({
    where: { name: 'PRACOWNIK' },
    create: { name: 'PRACOWNIK' },
    update: {},
  });
  const user = await prisma.user.create({
    data: {
      login,
      username: login,
      email: `${login}@example.com`,
      passwordHash: await bcrypt.hash(password, 10),
      roleId: role.id,
    },
  });
  userId = user.id;

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (productId) {
    await prisma.product.deleteMany({ where: { id: productId } });
  }
  if (userId) {
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await prisma.$disconnect();
});

it('generuje propozycję SEO przez skonfigurowany model Groq', async () => {
  const loginResult = await request('/login', {
    method: 'POST',
    body: { login, password },
  });
  assert.equal(loginResult.status, 200, JSON.stringify(loginResult.body));

  const category = await prisma.category.findFirst({ orderBy: { id: 'asc' } });
  assert.ok(category, 'Baza nie zawiera kategorii. Uruchom seed bazy danych.');

  const product = await request('/products', {
    method: 'POST',
    headers: { Authorization: `Bearer ${loginResult.body.token}` },
    body: {
      name: 'Kubek ceramiczny testu integracyjnego',
      description: 'Kubek ceramiczny do codziennej kawy.',
      unit_price: 39.9,
      unit_weight: 0.35,
      category_id: category.id,
    },
  });
  assert.equal(product.status, 201, JSON.stringify(product.body));
  productId = product.body.id;

  const result = await request(`/products/${productId}/seo-description`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${loginResult.body.token}` },
  });

  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.match(result.body.description, /<(h2|h3|p|ul|ol|li)\b/i);
  assert.doesNotMatch(result.body.description, /<script\b|javascript:/i);

  const savedProduct = await prisma.product.findUnique({ where: { id: productId } });
  assert.equal(savedProduct.description, 'Kubek ceramiczny do codziennej kawy.');
});
