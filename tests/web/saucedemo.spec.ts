import { expect, test, type Page } from '@playwright/test';
import { restrictDemoRequests } from '../../helpers/browser-config';
import { LoginPage } from '../../pages/login-page';
import { InventoryPage } from '../../pages/inventory-page';
import { CartPage } from '../../pages/cart-page';
import { CheckoutPage } from '../../pages/checkout-page';
import { demoPassword, demoUsers } from '../../test-data/users';
import { products, validCustomer } from '../../test-data/checkout-data';

test.beforeEach(async ({ page }) => {
  const login = new LoginPage(page);
  await restrictDemoRequests(page);
  await login.navigate();
  await expect(login.loginButton).toBeVisible();
});

async function signInAsStandardUser(page: Page) {
  await new LoginPage(page).login(demoUsers.standard, demoPassword);
  const inventory = new InventoryPage(page);
  await expect(page).toHaveURL(/\/inventory\.html$/);
  await expect(inventory.title).toHaveText('Products');
  return inventory;
}

async function startBackpackCheckout(page: Page) {
  const inventory = await signInAsStandardUser(page);
  await inventory.addProductToCart(products.backpack.id);
  await expect(inventory.cartBadge).toHaveText('1');
  await inventory.openCart();
  const cart = new CartPage(page);
  await expect(cart.cartList).toBeVisible();
  await expect(cart.productNames).toHaveText([products.backpack.name]);
  await cart.startCheckout();
  await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
  return new CheckoutPage(page);
}

test('W01 Keyboard login reaches the catalog and sorts all six prices', async ({ page }) => {
  const { usernameInput, passwordInput, loginButton } = new LoginPage(page);
  const inventory = new InventoryPage(page);

  await test.step('Check field labels and sign in using only the keyboard', async () => {
    await expect(usernameInput).toHaveAccessibleName('Username');
    await expect(passwordInput).toHaveAccessibleName('Password');
    await expect(passwordInput).toHaveAttribute('type', 'password');
    await page.keyboard.press('Tab');
    await expect(usernameInput).toBeFocused();
    await page.keyboard.type(demoUsers.standard);
    await page.keyboard.press('Tab');
    await expect(passwordInput).toBeFocused();
    await page.keyboard.type(demoPassword);
    await page.keyboard.press('Tab');
    await expect(loginButton).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/inventory\.html$/);
  });

  await test.step('Sort by price and check all six values', async () => {
    await inventory.sortByLowestPrice();
    await expect(inventory.sortDropdown).toHaveValue('lohi');
    await expect(inventory.productPrices).toHaveText([
      '$7.99',
      '$9.99',
      '$15.99',
      '$15.99',
      '$29.99',
      '$49.99',
    ]);
    await expect(inventory.productNames.first()).toHaveText('Sauce Labs Onesie');
  });
});

test('W02 Removing one product keeps the other across a reload', async ({ page }) => {
  const cart = new CartPage(page);

  await test.step('Add two products and remove the backpack', async () => {
    const inventory = await signInAsStandardUser(page);
    await inventory.addProductToCart(products.backpack.id);
    await expect(inventory.cartBadge).toHaveText('1');
    await inventory.addProductToCart(products.bikeLight.id);
    await expect(inventory.cartBadge).toHaveText('2');
    await inventory.openCart();
    await expect(cart.cartList).toBeVisible();
    await expect(cart.items).toHaveCount(2);
    await cart.removeProduct(products.backpack.id);
    await expect(cart.cartBadge).toHaveText('1');
  });

  await test.step('Reload and verify the remaining bike light', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(cart.cartList).toBeVisible();
    await expect(cart.productNames).toHaveText([products.bikeLight.name]);
    await expect(cart.itemQuantity).toHaveText('1');
    await expect(cart.itemPrice).toHaveText('$9.99');
    await expect(cart.cartBadge).toHaveText('1');
  });
});

test('W03 Checkout reconciles the backpack price, tax and total, then empties the cart', async ({
  page,
}) => {
  const checkout = await test.step('Sign in and start checkout with one backpack', () =>
    startBackpackCheckout(page));

  await test.step('Enter valid customer details', async () => {
    await checkout.fillCustomerName(validCustomer.firstName, validCustomer.lastName);
    await checkout.postalCodeInput.fill(validCustomer.postalCode);
    await checkout.continueButton.click();
    await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  });

  await test.step('Check the order line, subtotal, tax and final amount', async () => {
    await expect(checkout.productNames).toHaveText([products.backpack.name]);
    await expect(checkout.itemQuantity).toHaveText('1');
    await expect(checkout.itemPrice).toHaveText('$29.99');
    await expect(checkout.subtotal).toHaveText('Item total: $29.99');
    await expect(checkout.tax).toHaveText('Tax: $2.40');
    await expect(checkout.total).toHaveText('Total: $32.39');
  });

  await test.step('Finish the order and verify the cart is empty', async () => {
    await checkout.finishButton.click();
    await expect(checkout.confirmation).toBeVisible();
    await expect(page).toHaveURL(/\/checkout-complete\.html$/);
    await checkout.backToProductsButton.click();
    await new InventoryPage(page).openCart();
    const cart = new CartPage(page);
    await expect(cart.cartList).toBeVisible();
    await expect(cart.items).toHaveCount(0);
    await expect(cart.cartBadge).toHaveCount(0);
  });
});

test('W04 Locked shopper stays on the login screen with an accessible error', async ({ page }) => {
  const login = new LoginPage(page);
  await login.login(demoUsers.locked, demoPassword);
  await expect(login.loginErrorAlert).toBeVisible();
  await expect(login.loginErrorAlert).toHaveText(
    'Epic sadface: Sorry, this user has been locked out.',
  );
  await expect(page).toHaveURL('/');
  await expect(new InventoryPage(page).inventoryList).toHaveCount(0);
  await login.dismissErrorButton.click();
  await expect(login.loginErrorAlert).toHaveCount(0);
  await expect(login.usernameInput).toBeEditable();
});

test('W05 Missing postal code blocks checkout until corrected without losing the cart', async ({
  page,
}) => {
  const checkout = await test.step('Start a single-product checkout', () =>
    startBackpackCheckout(page));

  await test.step('Submit without a postal code and check the retained names', async () => {
    await checkout.fillCustomerName(validCustomer.firstName, validCustomer.lastName);
    await checkout.continueButton.click();
    await expect(checkout.validationError).toHaveText('Error: Postal Code is required');
    await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
    await expect(checkout.finishButton).toHaveCount(0);
    await expect(checkout.firstNameInput).toHaveValue(validCustomer.firstName);
    await expect(checkout.lastNameInput).toHaveValue(validCustomer.lastName);
  });

  await test.step('Correct the postal code and verify the product survives', async () => {
    await checkout.postalCodeInput.fill(validCustomer.postalCode);
    await checkout.continueButton.click();
    await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
    await expect(checkout.productNames).toHaveText([products.backpack.name]);
    await expect(checkout.finishButton).toBeEnabled();
  });
});
