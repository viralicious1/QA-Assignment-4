// Optional observation script. Keep new captures separate from the original findings.
const { chromium, selectors } = require('@playwright/test');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { platform, arch } = require('node:os');
const output = 'artifacts/observations';
const site = 'https://www.saucedemo.com/';
const proxy = process.env.PW_PROXY ? { server: process.env.PW_PROXY } : undefined;
selectors.setTestIdAttribute('data-test');

async function observe(browser, id, account) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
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
    await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await field('username').fill(account);
    await field('password').fill('secret_sauce');
    await field('login-button').click();
    await field('inventory-list').waitFor();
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
    for (const id of ['B01', 'B02', 'B03']) {
      const item = await observe(browser, id, id === 'B03' ? 'problem_user' : 'standard_user');
      log.observations.push(item);
      console.log(id, item.steps.at(-1));
    }
    log.finished = new Date().toISOString();
    await writeFile(join(output, 'observations.json'), JSON.stringify(log, null, 2) + '\n');
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
