import type { Page } from '@playwright/test';
import { CartPage } from '../../pages/cart-page';
import { CheckoutPage } from '../../pages/checkout-page';
import { InventoryPage } from '../../pages/inventory-page';
import { products, validCustomer } from '../../test-data/checkout-data';
import { demoUsers } from '../../test-data/users';
import { BlockedInvestigation, type BugEvidence, type Outcome } from './evidence';
import { collectInventoryEvidence, compareInventories } from './inventory-comparison';

export interface ShopSession {
  page: Page;
  inventory: InventoryPage;
  captureEvidence: (step: string, details?: Record<string, unknown>) => Promise<void>;
}

export type VisitStore = <T>(
  username: string,
  action: (shop: ShopSession) => Promise<T>,
) => Promise<T>;

async function openCart(shop: ShopSession, withBackpack: boolean) {
  const { inventory, page } = shop;
  if (withBackpack) {
    await inventory.addProductToCart(products.backpack.id);
    await inventory.cartBadge.waitFor();
  }
  await inventory.openCart();
  const cart = new CartPage(page);
  await cart.cartList.waitFor();
  const productNames = await cart.productNames.allTextContents();
  if (
    withBackpack
      ? productNames.length !== 1 || productNames[0] !== products.backpack.name
      : productNames.length !== 0
  ) {
    throw new BlockedInvestigation('The cart did not contain the products required for this case.');
  }
  return cart;
}

export async function startBackpackCheckout(shop: ShopSession) {
  const cart = await openCart(shop, true);
  if (!(await cart.checkoutButton.isVisible()) || !(await cart.checkoutButton.isEnabled())) {
    throw new BlockedInvestigation('Checkout is unavailable with one backpack in the cart.');
  }
  await cart.startCheckout();
  const checkout = new CheckoutPage(shop.page);
  await checkout.firstNameInput.waitFor();
  return checkout;
}

async function submitCheckout(shop: ShopSession, checkout: CheckoutPage) {
  await checkout.continueButton.click();
  await checkout.validationError.or(checkout.summary).first().waitFor();
  if (await checkout.validationError.isVisible()) {
    const error = await checkout.validationError.innerText();
    await shop.captureEvidence('validation', { ...(await checkout.getCheckoutValues()), error });
    return error;
  }
  await shop.captureEvidence('overview', {
    rows: await checkout.items.count(),
    total: await checkout.total.innerText(),
  });
  return null;
}

export function investigateEmptyCart(visitStore: VisitStore): Promise<Outcome> {
  return visitStore<Outcome>(demoUsers.standard, async (shop) => {
    const cart = await openCart(shop, false);
    const checkoutEnabled =
      (await cart.checkoutButton.isVisible()) && (await cart.checkoutButton.isEnabled());
    await shop.captureEvidence('cart', { checkoutEnabled, items: [] });
    if (!checkoutEnabled)
      return { status: 'NOT_REPRODUCED', reason: 'The empty cart cannot start checkout.' };
    await cart.startCheckout();
    const checkout = new CheckoutPage(shop.page);
    await checkout.fillCustomerName(validCustomer.firstName, validCustomer.lastName);
    await checkout.postalCodeInput.fill(validCustomer.postalCode);
    const validationError = await submitCheckout(shop, checkout);
    if (validationError)
      return {
        status: 'NOT_REPRODUCED',
        reason: 'Checkout rejected the order. ' + validationError,
      };
    if ((await checkout.items.count()) !== 0)
      throw new BlockedInvestigation('The order gained an item before confirmation.');
    if (!(await checkout.finishButton.isEnabled()))
      return {
        status: 'NOT_REPRODUCED',
        reason: 'Order submission is disabled for an empty cart.',
      };
    await checkout.finishButton.click();
    await checkout.confirmation.waitFor();
    await shop.captureEvidence('confirmation', {
      message: await checkout.confirmation.innerText(),
    });
    return { status: 'REPRODUCED', reason: 'An empty order reached confirmation.' };
  });
}

export function investigateWhitespacePostalCode(visitStore: VisitStore): Promise<Outcome> {
  return visitStore<Outcome>(demoUsers.standard, async (shop) => {
    const checkout = await startBackpackCheckout(shop);
    await checkout.fillCustomerName(validCustomer.firstName, validCustomer.lastName);
    await checkout.continueButton.click();
    await checkout.validationError.or(checkout.summary).first().waitFor();
    if (!(await checkout.validationError.isVisible())) {
      throw new BlockedInvestigation(
        'The empty input was accepted before the whitespace comparison.',
      );
    }
    const emptyError = await checkout.validationError.innerText();
    await shop.captureEvidence('empty', {
      ...(await checkout.getCheckoutValues()),
      error: emptyError,
    });
    if (!/postal code/i.test(emptyError))
      throw new BlockedInvestigation('The control failed for a different field.');
    await checkout.dismissErrorButton.click();
    await checkout.postalCodeInput.fill('   ');
    const values = await checkout.getCheckoutValues();
    await shop.captureEvidence('spaces', { ...values, postalCodeLength: values.postalCode.length });
    const validationError = await submitCheckout(shop, checkout);
    if (validationError && !/postal code/i.test(validationError))
      throw new BlockedInvestigation(validationError);
    return validationError
      ? { status: 'NOT_REPRODUCED', reason: 'The form rejected a whitespace-only postal code.' }
      : { status: 'REPRODUCED', reason: 'Three spaces bypassed the required postal code check.' };
  });
}

export function investigateLastNameOverwrite(visitStore: VisitStore): Promise<Outcome> {
  return visitStore<Outcome>(demoUsers.problem, async (shop) => {
    const checkout = await startBackpackCheckout(shop);
    await checkout.firstNameInput.fill(validCustomer.firstName);
    const before = await checkout.getCheckoutValues();
    await shop.captureEvidence('before', before);
    if (before.firstName !== validCustomer.firstName || before.lastName !== '') {
      throw new BlockedInvestigation('The initial names do not match the test setup.');
    }
    // Reproduce the per-keystroke event that caused B03, which fill() may bypass.
    await checkout.lastNameInput.pressSequentially(validCustomer.lastName);
    const afterTyping = await checkout.getCheckoutValues();
    await shop.captureEvidence('after', {
      ...afterTyping,
      typedIntoLastName: validCustomer.lastName,
    });
    await checkout.postalCodeInput.fill(validCustomer.postalCode);
    const validationError = await submitCheckout(shop, checkout);
    if (afterTyping.firstName !== before.firstName) {
      return { status: 'REPRODUCED', reason: 'Typing into Last Name changed First Name.' };
    }
    if (afterTyping.lastName !== validCustomer.lastName || validationError) {
      throw new BlockedInvestigation('Another checkout problem prevented confirmation of the fix.');
    }
    return {
      status: 'NOT_REPRODUCED',
      reason: 'Both names survived and the order reached review.',
    };
  });
}

export async function investigateProductImages(
  visitStore: VisitStore,
  evidence: BugEvidence,
): Promise<Outcome> {
  const captureInventory = (username: string, step: string) =>
    visitStore(username, async (shop) => {
      const inventory = await collectInventoryEvidence(shop.inventory);
      await shop.captureEvidence(step, inventory);
      return inventory;
    });
  const problemUserInventory = await captureInventory(demoUsers.problem, 'inventory');
  const standardUserInventory = await captureInventory(demoUsers.standard, 'standard');
  const { differences, outcome } = compareInventories(standardUserInventory, problemUserInventory);
  evidence.observation.comparison = differences;
  return outcome;
}
