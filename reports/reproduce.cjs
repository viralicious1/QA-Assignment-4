// Optional observation script. Keep new captures separate from the original findings.
const { chromium, selectors } = require('@playwright/test');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { platform, arch } = require('node:os');
const output = 'artifacts/observations';
const site = 'https://www.saucedemo.com/';
// Keep the browser investigation limited to the demo and its public fonts.
const allowedOrigins = new Set([new URL(site).origin, 'https://fonts.googleapis.com', 'https://fonts.gstatic.com']);
const proxy = process.env.PW_PROXY ? { server: process.env.PW_PROXY } : undefined;
selectors.setTestIdAttribute('data-test');

// Keep the visible product name independent of its image and alt text.
async function inventoryEvidence(page) {
  const cards = page.getByTestId('inventory-item');
  await cards.first().waitFor();
  await page.waitForFunction(() => {
    const items = [...document.querySelectorAll('[data-test="inventory-item"]')];
    return items.length > 0 && items.every(card => {
      const image = card.querySelector('img');
      return !image || image.complete;
    });
  }, undefined, { timeout: 15_000 });
  const products = await cards.evaluateAll(items => items.map(card => {
    const img = card.querySelector('img');
    return {
      productName: card.querySelector('[data-test="inventory-item-name"]').textContent.trim(),
      alt: img?.alt ?? null,
      imageSource: img?.getAttribute('src') ?? null,
      imageLoaded: Boolean(img?.complete && img.naturalWidth > 0)
    };
  }));
  const sources = products.map(product => product.imageSource).filter(Boolean);
  return { totalProducts: products.length, uniqueImageCount: new Set(sources).size, products };
}

async function observe(browser, id, account) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 }, serviceWorkers: 'block' });
  const field = name => page.getByTestId(name);
  const record = { id, account, steps: [] };
  const capture = async (step, details = {}) => {
    const file = id + '-' + step + '.png';
    await page.screenshot({ path: join(output, file), animations: 'disabled', fullPage: true });
    record.steps.push({ file, url: page.url(), ...details });
  };
  const values = async () => ({
    firstName: await field('firstName').inputValue(),
    lastName: await field('lastName').inputValue(),
    postalCode: await field('postalCode').inputValue()
  });

  try {
    await page.route('**/*', route => {
      const origin = new URL(route.request().url()).origin;
      return allowedOrigins.has(origin) ? route.continue() : route.abort();
    });
    await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await field('username').fill(account);
    await field('password').fill('secret_sauce');
    await field('login-button').click();
    await field('inventory-list').waitFor();
    if (id === 'B04') {
      const step = account === 'standard_user' ? 'standard' : 'inventory';
      await capture(step, { account, ...await inventoryEvidence(page) });
      return record;
    }
    if (id !== 'B01') {
      await field('add-to-cart-sauce-labs-backpack').click();
      await field('shopping-cart-badge').waitFor();
    }
    await field('shopping-cart-link').click();
    await field('cart-list').waitFor();
    record.items = await field('inventory-item-name').allTextContents();
    if (id === 'B01') await capture('cart', { checkoutEnabled: await field('checkout').isEnabled() });
    if (!(await field('checkout').isEnabled())) return record;
    await field('checkout').click();
    await field('firstName').fill('Case');
    if (id === 'B03') {
      await capture('before', await values());
      await field('lastName').pressSequentially('Demo');
      await field('postalCode').fill('12345');
      await capture('after', { typedIntoLastName: 'Demo', ...await values() });
    } else {
      await field('lastName').fill('Demo');
      if (id === 'B02') {
        await field('continue').click();
        await field('error').waitFor();
        await capture('empty', { ...await values(), error: await field('error').innerText() });
        await field('error-button').click();
        await field('postalCode').fill('   ');
        await capture('spaces', { ...await values(), length: (await field('postalCode').inputValue()).length });
      } else {
        await field('postalCode').fill('12345');
      }
    }

    await field('continue').click();
    await field('error').or(field('checkout-summary-container')).first().waitFor();
    if (await field('error').isVisible()) {
      await capture('validation', { ...await values(), error: await field('error').innerText() });
    } else {
      await capture('overview', {
        rows: await field('inventory-item').count(),
        total: await field('total-label').innerText()
      });
      if (id === 'B01' && await field('finish').isEnabled()) {
        await field('finish').click();
        await field('complete-header').waitFor();
        await capture('confirmation', { message: await field('complete-header').innerText() });
      }
    }
    return record;
  } finally {
    await page.close();
  }
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, proxy });
  const log = {
    started: new Date().toISOString(), site, platform: platform() + '-' + arch(),
    chromium: browser.version(), playwright: require('@playwright/test/package.json').version,
    observations: []
  };
  try {
    for (const id of ['B01', 'B02', 'B03', 'B04']) {
      const account = ['B03', 'B04'].includes(id) ? 'problem_user' : 'standard_user';
      const item = await observe(browser, id, account);
      if (id === 'B04') {
        // Use a separate session and compare by product name, independent of sort order.
        const control = await observe(browser, id, 'standard_user');
        const baseline = control.steps[0];
        const actual = item.steps[0];
        const expected = new Map(baseline.products.map(p => [p.productName, p.imageSource]));
        item.differentImages = actual.products
          .filter(p => expected.has(p.productName) && expected.get(p.productName) !== p.imageSource)
          .map(p => p.productName);
        item.steps.push(baseline);
      }
      log.observations.push(item);
      if (id === 'B04') {
        for (const step of item.steps) {
          console.log(id, step.account, {
            file: step.file, products: step.totalProducts, uniqueImageCount: step.uniqueImageCount,
            loadedImages: step.products.filter(p => p.imageLoaded).length
          });
        }
        console.log(id, 'Products with different images across accounts', item.differentImages);
      } else {
        console.log(id, item.steps.at(-1));
      }
    }
    log.finished = new Date().toISOString();
    await writeFile(join(output, 'observations.json'), JSON.stringify(log, null, 2) + '\n');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
