import type { Page } from '@playwright/test';

export class CheckoutPage {
  readonly firstNameInput;
  readonly lastNameInput;
  readonly postalCodeInput;
  readonly continueButton;
  readonly validationError;
  readonly dismissErrorButton;
  readonly summary;
  readonly items;
  readonly productNames;
  readonly itemQuantity;
  readonly itemPrice;
  readonly subtotal;
  readonly tax;
  readonly total;
  readonly finishButton;
  readonly confirmation;
  readonly backToProductsButton;

  constructor(page: Page) {
    this.firstNameInput = page.getByTestId('firstName');
    this.lastNameInput = page.getByTestId('lastName');
    this.postalCodeInput = page.getByTestId('postalCode');
    this.continueButton = page.getByTestId('continue');
    this.validationError = page.getByTestId('error');
    this.dismissErrorButton = page.getByTestId('error-button');
    this.summary = page.getByTestId('checkout-summary-container');
    this.items = this.summary.getByTestId('inventory-item');
    this.productNames = this.items.getByTestId('inventory-item-name');
    this.itemQuantity = this.items.getByTestId('item-quantity');
    this.itemPrice = this.items.getByTestId('inventory-item-price');
    this.subtotal = this.summary.getByTestId('subtotal-label');
    this.tax = this.summary.getByTestId('tax-label');
    this.total = this.summary.getByTestId('total-label');
    this.finishButton = page.getByRole('button', { name: 'Finish', exact: true });
    this.confirmation = page.getByRole('heading', { name: 'Thank you for your order!' });
    this.backToProductsButton = page.getByTestId('back-to-products');
  }

  async fillCustomerName(firstName: string, lastName: string) {
    await this.firstNameInput.fill(firstName);
    await this.lastNameInput.fill(lastName);
  }

  async getCheckoutValues() {
    return {
      firstName: await this.firstNameInput.inputValue(),
      lastName: await this.lastNameInput.inputValue(),
      postalCode: await this.postalCodeInput.inputValue(),
    };
  }
}
