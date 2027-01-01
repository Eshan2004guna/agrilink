// Windows local-development acceptance test; invoked by CheckBrowserLive.ps1.
// No mocked API responses. All identities and business records belong to this run.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const base = 'http://localhost:5173';
const { AGRILINK_PSQL, AGRILINK_PLAYWRIGHT, DB_URL, DB_USERNAME, DB_PASSWORD } = process.env;
assert.equal(process.env.SPRING_PROFILES_ACTIVE, 'dev', 'Local dev profile required');
assert.ok(AGRILINK_PSQL && AGRILINK_PLAYWRIGHT && DB_USERNAME && DB_PASSWORD, 'Use the PowerShell launcher');
const db = new URL(DB_URL.replace(/^jdbc:/, ''));
assert.equal(db.protocol, 'postgresql:');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(db.hostname), 'Remote DB refused');
assert.ok(!db.search && !db.hash && !db.username && !db.password, 'Simple local DB URL required');
const { chromium } = await import(pathToFileURL(AGRILINK_PLAYWRIGHT).href);
const run = randomUUID().replaceAll('-', '');
const email = role => `smoke.browser.${role}.${run}@example.invalid`;
const emails = ['farmer', 'buyer', 'admin'].map(email);
const password = 'S9!' + randomUUID().replaceAll('-', '');
const farmName = 'Browser Farm ' + run;
const cropName = 'Browser Crop ' + run;
const productName = 'Browser Produce ' + run;
const identity = `email IN (${emails.map(x => "'" + x + "'").join(',')}) AND first_name='BrowserSmoke' AND last_name='${run}'`;
const users = `SELECT id FROM users WHERE ${identity}`;
const farms = `SELECT id FROM farms WHERE farmer_id IN (${users}) AND name='${farmName}'`;
const products = `SELECT id FROM products WHERE farm_id IN (${farms}) AND name='${productName}'`;
function sql(query) {
  return execFileSync(AGRILINK_PSQL, [
    '-X', '-w', '-q', '-t', '-A', '-h', db.hostname.replace(/[\[\]]/g, ''),
    '-p', db.port || '5432', '-U', DB_USERNAME, '-d', decodeURIComponent(db.pathname.slice(1)),
    '-v', 'ON_ERROR_STOP=1', '-c', query,
  ], { encoding: 'utf8', timeout: 15000, env: { ...process.env, PGPASSWORD: DB_PASSWORD, PGCONNECT_TIMEOUT: '5' }, stdio: ['ignore','pipe','pipe'] }).trim();
}
function check(condition, message) {
  assert.ok(condition, message);
  console.log('PASS: ' + message);
}
function uuid(value) {
  assert.match(value, /^[a-f0-9-]{36}$/i, 'Expected a single UUID');
  return value;
}
const url = path => base + path;
const goto = (page, path) => page.goto(url(path), { waitUntil: 'domcontentloaded' });
const at = (page, path) => page.waitForURL(url(path), { waitUntil: 'domcontentloaded' });
const visible = locator => locator.waitFor({ state: 'visible' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const fill = (page, label, value) => page.getByLabel(label, { exact: true }).fill(value);
const heading = (page, name) => visible(page.getByRole('heading', { name, exact: true }));
const submit = page => page.locator('form button[type="submit"]').click();
const pageErrors = [];
let browser;
let cleanup = false;
let success = false;
async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route('**/*', route => {
    const requestUrl = new URL(route.request().url());
    return requestUrl.origin === base ? route.continue() : route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(30000);
  page.on('pageerror', error => pageErrors.push(error.message));
  return page;
}
async function register(page, role, address) {
  await goto(page, '/register');
  await page.getByRole('heading', { name: role, exact: true }).click();
  await button(page, 'Continue as ' + role).click();
  for (const [label, value] of Object.entries({
    'First Name': 'BrowserSmoke', 'Last Name': run, 'Email Address': address,
    'Phone Number': '+94 77 123 4567', 'Password': password, 'Confirm Password': password,
  })) await fill(page, label, value);
  await button(page, 'Complete Registration').click();
  await at(page, '/login');
  check((await page.request.get(url('/api/auth/me'))).status() === 401, role + ' registration does not log in automatically');
  check(sql(`SELECT count(*) FROM users WHERE ${identity} AND email='${address}' AND role='${role}'`) === '1', role + ' registration persisted');
}
async function login(page, address, role, destination) {
  await goto(page, '/login');
  await fill(page, 'Email Address', address);
  await fill(page, 'Password', password);
  await button(page, 'Sign In to Dashboard').click();
  await at(page, destination);
  const response = await page.request.get(url('/api/auth/me'));
  assert.equal(response.status(), 200, 'Authenticated API session');
  assert.equal((await response.json()).data.role, role);
  console.log('PASS: ' + role + ' real browser login');
}
async function category(page) {
  const options = page.getByLabel('Category', { exact: true }).locator('option');
  await options.nth(1).waitFor({ state: 'attached' });
  const value = await options.nth(1).getAttribute('value');
  assert.ok(value, 'Existing category required');
  await page.getByLabel('Category', { exact: true }).selectOption(value);
}
function redact(error) {
  return String(error?.stack || error).replaceAll(password, '[redacted]').replaceAll(DB_PASSWORD, '[redacted]');
}
try {
  const healthResponse = await fetch(url('/api/health'));
  assert.equal(healthResponse.status, 200);
  const health = await healthResponse.json();
  check(health.data.status === 'UP' && health.data.database === 'UP', 'Browser origin proxies the real backend');
  check(sql("SELECT count(*) FROM flyway_schema_history WHERE version='10' AND success") === '1', 'Flyway V10 database');
  check(sql(`SELECT count(*) FROM users WHERE email IN (${emails.map(x => "'" + x + "'").join(',')})`) === '0', 'Unique disposable identities');
  cleanup = true;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const guest = await newPage();
  await goto(guest, '/farmer/farms');
  await at(guest, '/login');
  check(true, 'Anonymous protected route redirects to login');
  await guest.context().close();

  const farmer = await newPage();
  await register(farmer, 'FARMER', emails[0]);
  await login(farmer, emails[0], 'FARMER', '/farmer/dashboard');
  await goto(farmer, '/admin/users');
  await at(farmer, '/403');
  check(true, 'Farmer cannot enter admin UI');
  await goto(farmer, '/farmer/farms/new');
  await fill(farmer, 'Farm Name', farmName);
  await fill(farmer, 'City / Town', 'Lindula');
  await fill(farmer, 'Full Street Address', 'Disposable local browser fixture');
  await submit(farmer);
  await at(farmer, '/farmer/farms');
  await visible(farmer.getByText(farmName, { exact: true }).first());
  const farmId = uuid(sql(farms));
  await farmer.reload({ waitUntil: 'domcontentloaded' });
  await visible(farmer.getByText(farmName, { exact: true }).first());
  check(true, 'Farm UI creation and reload persistence');

  await goto(farmer, '/farmer/crops/new');
  await fill(farmer, 'Crop Name', cropName);
  await category(farmer);
  await farmer.getByLabel('Select Farm', { exact: true }).selectOption(farmId);
  await submit(farmer);
  await at(farmer, '/farmer/crops');
  await visible(farmer.getByText(cropName, { exact: true }).first());
  check(sql(`SELECT count(*) FROM crops WHERE farm_id='${farmId}' AND crop_name='${cropName}'`) === '1', 'Crop UI creation persisted');

  await goto(farmer, '/farmer/products/new');
  await fill(farmer, 'Product Name', productName);
  await category(farmer);
  await farmer.getByLabel('Select Origin Farm', { exact: true }).selectOption(farmId);
  await fill(farmer, 'Price (Rs. LKR)', '250');
  await fill(farmer, 'Available Stock', '10');
  await submit(farmer);
  await at(farmer, '/farmer/products');
  await visible(farmer.getByText(productName, { exact: true }).first());
  const productId = uuid(sql(products));
  check(true, 'Product UI creation persisted');

  let buyer = await newPage();
  await register(buyer, 'BUYER', emails[1]);
  await login(buyer, emails[1], 'BUYER', '/marketplace');
  await goto(buyer, '/farmer/farms');
  await at(buyer, '/403');
  check(true, 'Buyer cannot enter farmer UI');
  await goto(buyer, '/marketplace?search=' + encodeURIComponent(productName));
  await visible(buyer.getByText(productName, { exact: true }).first());
  check(true, 'Buyer marketplace shows farmer listing');
  await goto(buyer, '/marketplace/' + productId);
  await heading(buyer, productName);
  await buyer.getByRole('button', { name: /^Add to Cart/ }).click();
  await goto(buyer, '/cart');
  await visible(buyer.getByText(productName, { exact: true }).first());
  await button(buyer, 'Proceed to Delivery Checkout').click();
  await at(buyer, '/checkout');
  await fill(buyer, 'Recipient / Delivery Name', 'BrowserSmoke');
  await fill(buyer, 'Contact Phone Number', '+94 77 123 4567');
  await buyer.getByPlaceholder('No 12, Park Street, Colombo 02...').fill('Disposable local browser fixture');
  await buyer.getByRole('button', { name: /^Place Order Now/ }).click();
  await buyer.waitForURL(/\/buyer\/orders\/[a-f0-9-]+$/i);
  const orderId = uuid(new URL(buyer.url()).pathname.split('/').at(-1));
  const orderNumber = sql(`SELECT order_number FROM orders WHERE id='${orderId}' AND buyer_id IN (${users}) AND farmer_id IN (${users})`);
  assert.ok(orderNumber, 'Order belongs to disposable accounts');
  await heading(buyer, orderNumber);
  check(sql(`SELECT available_quantity=9 FROM products WHERE id='${productId}'`) === 't', 'Buyer checkout reserves real PostgreSQL stock');

  await goto(farmer, '/farmer/orders/' + orderId);
  await heading(farmer, orderNumber);
  await button(farmer, 'Confirm Order').click();
  await visible(farmer.getByText('Confirmed', { exact: true }).first());
  check(sql(`SELECT status FROM orders WHERE id='${orderId}'`) === 'CONFIRMED', 'Farmer confirms buyer order in browser');
  await buyer.reload({ waitUntil: 'domcontentloaded' });
  await heading(buyer, orderNumber);
  await visible(buyer.getByText('Confirmed', { exact: true }).first());
  check(true, 'Buyer sees the confirmed order after reload');

  const admin = await newPage();
  await register(admin, 'BUYER', emails[2]);
  const adminId = uuid(sql(`UPDATE users SET role='ADMIN',updated_at=now(),version=version+1 WHERE ${identity} AND email='${emails[2]}' AND role='BUYER' RETURNING id`));
  check(Boolean(adminId), 'Only disposable local account promoted to ADMIN');
  await login(admin, emails[2], 'ADMIN', '/admin/dashboard');
  await goto(admin, '/admin/users');
  await heading(admin, 'User Management Portal');
  await admin.getByPlaceholder('Search user name, email, or district...').fill(emails[1]);
  const row = admin.getByRole('row').filter({ hasText: emails[1] });
  await visible(row);
  await row.getByRole('button', { name: 'Suspend', exact: true }).click();
  await button(admin, 'Suspend Account').click();
  await visible(row.getByRole('button', { name: 'Activate', exact: true }));
  check(sql(`SELECT status FROM users WHERE ${identity} AND email='${emails[1]}'`) === 'SUSPENDED', 'Admin UI suspension persisted');
  await goto(buyer, '/buyer/dashboard');
  await at(buyer, '/login');
  check(true, 'Suspended buyer session revoked in browser');
  await row.getByRole('button', { name: 'Activate', exact: true }).click();
  await button(admin, 'Activate Account').click();
  await visible(row.getByRole('button', { name: 'Suspend', exact: true }));
  check(sql(`SELECT status FROM users WHERE ${identity} AND email='${emails[1]}'`) === 'ACTIVE', 'Admin UI reactivation persisted');
  await goto(admin, '/admin/activity');
  await heading(admin, 'Platform Activity Log');
  const targetId = uuid(sql(`SELECT id FROM users WHERE ${identity} AND email='${emails[1]}'`));
  await admin.getByPlaceholder('Search actions, details, or actor...').fill(targetId);
  await visible(admin.getByText('Target: ' + targetId, { exact: true }).first());
  check(sql(`SELECT count(*) >= 2 FROM admin_audit_events WHERE actor_id='${adminId}' AND target_id IN (${users})`) === 't', 'Admin actions audited in PostgreSQL');
  await goto(admin, '/admin/orders');
  await heading(admin, 'Global Order Surveillance');
  await admin.getByPlaceholder('Search by order #, buyer name, or district...').fill(orderNumber);
  await visible(admin.getByText(orderNumber, { exact: true }).first());
  check(true, 'Admin sees the real order in management UI');
  await buyer.context().close();
  buyer = await newPage();
  await login(buyer, emails[1], 'BUYER', '/marketplace');
  await goto(buyer, '/buyer/orders/' + orderId);
  await heading(buyer, orderNumber);
  check(true, 'Order survives fresh buyer session');
  check(pageErrors.length === 0, 'No uncaught browser JavaScript errors');
  success = true;
} catch (error) {
  console.error(redact(error));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (cleanup) {
    try {
      // Remove only this run's private fixtures. Restrictive FKs fail safely.
      sql(`BEGIN;
        DELETE FROM admin_audit_events WHERE actor_id IN (${users}) AND target_id IN (${users});
        DELETE FROM orders WHERE buyer_id IN (${users}) AND farmer_id IN (${users});
        DELETE FROM products WHERE id IN (${products});
        DELETE FROM farms WHERE id IN (${farms});
        DELETE FROM users WHERE ${identity};
        COMMIT;`);
      check(sql(`SELECT count(*) FROM users WHERE ${identity}`) === '0', 'Disposable browser fixtures removed');
    } catch (error) {
      success = false;
      console.error('Cleanup incomplete; inspect only this run: ' + run);
      console.error(redact(error));
    }
  }
}
if (!success) process.exitCode = 1;
else console.log('RESULT: PASS - Real Edge browser, Farmer / Buyer / Admin, PostgreSQL and fixture cleanup');
