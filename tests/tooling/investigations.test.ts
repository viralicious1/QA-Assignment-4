import { test, type TestContext } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, selectors } from '@playwright/test';
import { launchOptions, testIdAttribute } from '../../helpers/browser-config';
import { EvidenceRun } from '../../scripts/investigations/evidence';
import {
  compareInventories,
  summarizeInventory,
} from '../../scripts/investigations/inventory-comparison';
import { runCase } from '../../scripts/investigations/run-case';

const products = Array.from({ length: 6 }, (_, index) => ({
  productName: `Product ${index + 1}`,
  alt: `Product ${index + 1}`,
  imageSource: `/photo-${index + 1}.jpg`,
  isImageLoaded: true,
}));
const standardInventory = summarizeInventory(products);

void test('B04 matches by product name even when the order changes', () => {
  const comparison = compareInventories(
    standardInventory,
    summarizeInventory([...products].reverse()),
  );
  assert.equal(comparison.outcome.status, 'NOT_REPRODUCED');
  assert.deepEqual(comparison.differences.mismatchedProductNames, []);
});

void test('B04 identifies every product sharing one placeholder', () => {
  const placeholders = summarizeInventory(
    products.map((product) => ({ ...product, imageSource: '/placeholder.jpg' })),
  );
  const comparison = compareInventories(standardInventory, placeholders);
  assert.equal(comparison.outcome.status, 'REPRODUCED');
  assert.equal(comparison.differences.mismatchedProductNames.length, 6);
});

void test('B04 reports a replacement even if both inventories have six items', () => {
  const replacement = summarizeInventory([
    ...products.slice(0, 5),
    { ...products[5], productName: 'Extra item' },
  ]);
  const comparison = compareInventories(standardInventory, replacement);
  assert.equal(comparison.outcome.status, 'BLOCKED');
  assert.deepEqual(comparison.differences.missingProductNames, ['Product 6']);
  assert.deepEqual(comparison.differences.unexpectedProductNames, ['Extra item']);
});

void test('B04 flags duplicates, missing items and failed loads in either account', () => {
  const duplicate = summarizeInventory([...products.slice(0, 5), products[0]]);
  const failed = summarizeInventory([
    { ...products[0], isImageLoaded: false },
    ...products.slice(1),
  ]);
  const missing = summarizeInventory(products.slice(1));
  assert.deepEqual(duplicate.duplicateProductNames, ['Product 1']);
  assert.deepEqual(failed.failedImageProductNames, ['Product 1']);
  for (const invalid of [duplicate, failed, missing]) {
    assert.equal(compareInventories(standardInventory, invalid).outcome.status, 'BLOCKED');
    assert.equal(compareInventories(invalid, standardInventory).outcome.status, 'BLOCKED');
  }
});

void test('B04 detects switched photos despite six distinct URLs', () => {
  const switched = summarizeInventory([
    { ...products[0], imageSource: products[1].imageSource },
    { ...products[1], imageSource: products[0].imageSource },
    ...products.slice(2),
  ]);
  const comparison = compareInventories(standardInventory, switched);
  assert.deepEqual(comparison.differences.mismatchedProductNames, ['Product 1', 'Product 2']);
  assert.equal(comparison.outcome.status, 'BLOCKED');
});

async function temporaryDirectory(context: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'qa-evidence-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

function readLog(run: EvidenceRun) {
  return readFile(join(run.directory, 'observations.json'), 'utf8');
}

void test('an interrupted run preserves the previous log and records the active case', async (context) => {
  const directory = await temporaryDirectory(context);
  const firstRun = await EvidenceRun.create(directory, {});
  await runCase(firstRun, 'B01', async () => {
    throw new Error('Simulated browser failure');
  });
  await firstRun.save('INCOMPLETE');
  const before = await readLog(firstRun);
  assert.equal(JSON.parse(before).observations[0].status, 'ERROR');

  const interruptedRun = await EvidenceRun.create(directory, {});
  await interruptedRun.begin('B01');
  assert.notEqual(firstRun.directory, interruptedRun.directory);
  assert.equal(JSON.parse(await readLog(interruptedRun)).status, 'IN_PROGRESS');
  await interruptedRun.save('INTERRUPTED');
  assert.equal(JSON.parse(await readLog(interruptedRun)).status, 'INTERRUPTED');
  assert.equal(await readLog(firstRun), before);
});

void test('disabled checkout records the reason and a real screenshot for B02 and B03', async (context) => {
  const directory = await temporaryDirectory(context);
  const run = await EvidenceRun.create(directory, {});
  selectors.setTestIdAttribute(testIdAttribute);
  const browser = await chromium.launch(launchOptions);
  context.after(() => browser.close());
  const openPage = async () => {
    const page = await browser.newPage({ baseURL: 'https://local-fixture.test' });
    page.setDefaultTimeout(3000);
    await page.route('**/*', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `
      <input data-test="username"><input data-test="password">
      <button>Login</button>
      <main data-test="inventory-list">
        <button data-test="add-to-cart-sauce-labs-backpack">Add</button>
      </main>
      <span data-test="shopping-cart-badge">1</span>
      <button data-test="shopping-cart-link">Cart</button>
      <div data-test="cart-list"><div data-test="inventory-item">
        <span data-test="inventory-item-name">Sauce Labs Backpack</span>
      </div></div>
      <button data-test="checkout" disabled>Checkout</button>`,
      }),
    );
    return page;
  };
  for (const id of ['B02', 'B03'] as const) {
    const observation = await runCase(run, id, openPage);
    assert.equal(observation.status, 'BLOCKED');
    assert.match(observation.reason ?? '', /unavailable/);
    assert.equal(observation.steps.length, 1);
    const filename = String(observation.steps[0].file);
    assert.ok((await stat(join(run.directory, filename))).size > 0);
    const saved = JSON.parse(await readLog(run)).observations.at(-1);
    assert.deepEqual(saved, observation);
  }
  const existingScreenshot = join(run.directory, 'B02', 'B02-blocked.png');
  const previousBytes = await readFile(existingScreenshot);
  const secondRun = await EvidenceRun.create(directory, {});
  await runCase(secondRun, 'B02', openPage);
  await secondRun.save('INTERRUPTED');
  assert.deepEqual(await readFile(existingScreenshot), previousBytes);
  assert.notEqual(run.directory, secondRun.directory);
});
