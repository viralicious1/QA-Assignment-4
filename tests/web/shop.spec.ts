import { expect, test } from '@playwright/test';
import { addBackpack, enterName, openCart, openStore, password, signIn } from './shop';

test.beforeEach(async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Login', exact: true })).toBeVisible();
});

test('W01 Keyboard login reaches the catalog and sorts all six prices', async ({ page }) => {
  const user = page.getByTestId('username');
  const pass = page.getByTestId('password');
  const login = page.getByRole('button', { name: 'Login', exact: true });
  await expect(user).toHaveAccessibleName('Username');
  await expect(pass).toHaveAccessibleName('Password');
  await expect(pass).toHaveAttribute('type', 'password');

  await page.keyboard.press('Tab');
  await expect(user).toBeFocused();
  await page.keyboard.type('standard_user');
  await page.keyboard.press('Tab');
  await expect(pass).toBeFocused();
  await page.keyboard.type(password);
  await page.keyboard.press('Tab');
  await expect(login).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/inventory\.html$/);
  const sort = page.getByRole('combobox', { name: 'Sort products' });
  await sort.selectOption({ label: 'Price (low to high)' });
  await expect(sort).toHaveValue('lohi');
  await expect(page.getByTestId('inventory-item-price')).toHaveText([
    '$7.99', '$9.99', '$15.99', '$15.99', '$29.99', '$49.99'
  ]);
  await expect(page.getByTestId('inventory-item-name').first()).toHaveText('Sauce Labs Onesie');
});

test('W02 Removing one product keeps the other across a reload', async ({ page }) => {
  await openStore(page);
  await addBackpack(page);
  await page.getByTestId('add-to-cart-sauce-labs-bike-light').click();
  const badge = page.getByTestId('shopping-cart-badge');
  await expect(badge).toHaveText('2');
  await openCart(page);
  await expect(page.getByTestId('inventory-item')).toHaveCount(2);
  await page.getByTestId('remove-sauce-labs-backpack').click();
  await expect(badge).toHaveText('1');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('cart-list')).toBeVisible();
  await expect(page.getByTestId('inventory-item-name')).toHaveText(['Sauce Labs Bike Light']);
  await expect(page.getByTestId('item-quantity')).toHaveText('1');
  await expect(page.getByTestId('inventory-item-price')).toHaveText('$9.99');
  await expect(badge).toHaveText('1');
});

test('W03 Checkout reconciles the backpack price, tax and total, then empties the cart', async ({ page }) => {
  await openStore(page);
  await addBackpack(page);
  await openCart(page);
  await expect(page.getByTestId('inventory-item-name')).toHaveText(['Sauce Labs Backpack']);
  await enterName(page);
  await page.getByTestId('postalCode').fill('12345');
  await page.getByTestId('continue').click();

  await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  await expect(page.getByTestId('inventory-item-name')).toHaveText(['Sauce Labs Backpack']);
  await expect(page.getByTestId('item-quantity')).toHaveText('1');
  await expect(page.getByTestId('inventory-item-price')).toHaveText('$29.99');
  await expect(page.getByTestId('subtotal-label')).toHaveText('Item total: $29.99');
  await expect(page.getByTestId('tax-label')).toHaveText('Tax: $2.40');
  await expect(page.getByTestId('total-label')).toHaveText('Total: $32.39');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
  await expect(page).toHaveURL(/\/checkout-complete\.html$/);
  await page.getByTestId('back-to-products').click();
  await openCart(page);
  await expect(page.getByTestId('inventory-item')).toHaveCount(0);
  await expect(page.getByTestId('shopping-cart-badge')).toHaveCount(0);
});

test('W04 Locked shopper stays on the login screen with an accessible error', async ({ page }) => {
  await signIn(page, 'locked_out_user');
  const error = page.getByRole('alert');
  await expect(error).toBeVisible();
  await expect(error).toHaveText('Epic sadface: Sorry, this user has been locked out.');
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('inventory-list')).toHaveCount(0);
  await page.getByRole('button', { name: 'Dismiss error' }).click();
  await expect(error).toHaveCount(0);
  await expect(page.getByTestId('username')).toBeEditable();
});

test('W05 Missing postal code blocks checkout until corrected without losing the cart', async ({ page }) => {
  await openStore(page);
  await addBackpack(page);
  await openCart(page);
  await enterName(page);
  await page.getByTestId('continue').click();
  await expect(page.getByTestId('error')).toHaveText('Error: Postal Code is required');
  await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
  await expect(page.getByTestId('finish')).toHaveCount(0);
  await expect(page.getByTestId('firstName')).toHaveValue('Case');
  await expect(page.getByTestId('lastName')).toHaveValue('Demo');
  await page.getByTestId('postalCode').fill('12345');
  await page.getByTestId('continue').click();
  await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  await expect(page.getByTestId('inventory-item-name')).toHaveText(['Sauce Labs Backpack']);
  await expect(page.getByTestId('finish')).toBeEnabled();
});
