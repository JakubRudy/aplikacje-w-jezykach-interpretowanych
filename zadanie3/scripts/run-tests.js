import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { Client } from 'pg';

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) {
  throw new Error('DATABASE_URL musi wskazywać działający serwer PostgreSQL.');
}

const testDatabase = `interprety_test_${process.pid}_${randomBytes(4).toString('hex')}`;
const adminUrl = new URL(sourceUrl);
adminUrl.pathname = '/postgres';
const testUrl = new URL(sourceUrl);
testUrl.pathname = `/${testDatabase}`;
const seedDemoProducts = process.argv
  .slice(2)
  .some((testFile) => testFile.endsWith('seo-live.test.js'));

const admin = new Client({ connectionString: adminUrl.toString() });
let adminConnected = false;
let databaseCreated = false;
let testExitCode = 1;

function addDemoProducts() {
  if (!seedDemoProducts) {
    return Promise.resolve();
  }

  const child = spawn(process.execPath, ['prisma/seed-demo-products.js'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testUrl.toString() },
    stdio: 'inherit',
  });

  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Seedowanie produktów testowych nie powiodło się: ${code ?? signal}`));
      }
    });
  });
}

async function runTests() {
  const testArgs = process.argv.slice(2);
  const child = spawn(
    process.execPath,
    ['--test', '--test-concurrency=1', ...testArgs],
    {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: testUrl.toString() },
      stdio: 'inherit',
    }
  );

  const forwardSignal = (signal) => child.kill(signal);
  process.on('SIGINT', forwardSignal);
  process.on('SIGTERM', forwardSignal);

  try {
    return await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', (code, signal) => {
        resolve(code ?? (signal ? 1 : 0));
      });
    });
  } finally {
    process.removeListener('SIGINT', forwardSignal);
    process.removeListener('SIGTERM', forwardSignal);
  }
}

try {
  await admin.connect();
  adminConnected = true;
  await admin.query(`CREATE DATABASE "${testDatabase}"`);
  databaseCreated = true;

  const schemaClient = new Client({ connectionString: testUrl.toString() });
  try {
    await schemaClient.connect();
    const schema = await readFile(new URL('../bazaDanych.sql', import.meta.url), 'utf8');
    await schemaClient.query(schema);
  } finally {
    await schemaClient.end();
  }

  await addDemoProducts();
  testExitCode = await runTests();
} catch (error) {
  console.error('Nie udało się przygotować lub uruchomić testowej bazy danych.');
  console.error(error);
  testExitCode = 1;
} finally {
  if (databaseCreated && adminConnected) {
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${testDatabase}" WITH (FORCE)`);
      console.log('Tymczasowa baza testowa została usunięta.');
    } catch (error) {
      console.error('Nie udało się usunąć tymczasowej bazy testowej.');
      console.error(error);
      testExitCode = 1;
    }
  }
  if (adminConnected) {
    await admin.end();
  }
}

process.exitCode = testExitCode;
