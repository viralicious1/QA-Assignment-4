import type { Page } from '@playwright/test';

export class CartPage {
  readonly cartList;
  readonly items;
  readonly productNames;
  readonly itemQuantity;
  readonly itemPrice;
  readonly cartBadge;
  readonly checkoutButton;

  constructor(private readonly page: Page) {
    this.cartList = page.getByTestId('cart-list');
    this.items = this.cartList.getByTestId('inventory-item');
    this.productNames = this.items.getByTestId('inventory-item-name');
    this.itemQuantity = this.items.getByTestId('item-quantity');
    this.itemPrice = this.items.getByTestId('inventory-item-price');
    this.cartBadge = page.getByTestId('shopping-cart-badge');
    this.checkoutButton = page.getByTestId('checkout');
  }

  async removeProduct(productId: string) {
    await this.page.getByTestId(`remove-${productId}`).click();
  }

  async startCheckout() {
    await this.checkoutButton.click();
  }
}
