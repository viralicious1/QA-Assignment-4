import { expect, type Page } from '@playwright/test';

// The public demo publishes these credentials on its sign-in screen.
export const password = 'secret_sauce';

export async function signIn(page: Page, username = 'standard_user') {
  await page.getByTestId('username').fill(username);
  await page.getByTestId('password').fill(password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
}

export async function openStore(page: Page) {
  await signIn(page);
  await expect(page).toHaveURL(/\/inventory\.html$/);
  await expect(page.getByTestId('title')).toHaveText('Products');
}

export async function addBackpack(page: Page) {
  await page.getByTestId('add-to-cart-sauce-labs-backpack').click();
  await expect(page.getByTestId('shopping-cart-badge')).toHaveText('1');
}

export async function openCart(page: Page) {
  await page.getByTestId('shopping-cart-link').click();
  await expect(page.getByTestId('cart-list')).toBeVisible();
}

export async function enterName(page: Page) {
  await page.getByTestId('checkout').click();
  await expect(page).toHaveURL(/\/checkout-step-one\.html$/);
  await page.getByTestId('firstName').fill('Case');
  await page.getByTestId('lastName').fill('Demo');
}
