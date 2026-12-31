import type { Page } from '@playwright/test';

export class InventoryPage {
  readonly title;
  readonly inventoryList;
  readonly productCards;
  readonly productNames;
  readonly productPrices;
  readonly sortDropdown;
  readonly cartBadge;
  readonly cartLink;

  constructor(private readonly page: Page) {
    this.title = page.getByTestId('title');
    this.inventoryList = page.getByTestId('inventory-list');
    this.productCards = this.inventoryList.getByTestId('inventory-item');
    this.productNames = this.productCards.getByTestId('inventory-item-name');
    this.productPrices = this.productCards.getByTestId('inventory-item-price');
    this.sortDropdown = page.getByRole('combobox', { name: 'Sort products' });
    this.cartBadge = page.getByTestId('shopping-cart-badge');
    this.cartLink = page.getByTestId('shopping-cart-link');
  }

  async addProductToCart(productId: string) {
    await this.page.getByTestId(`add-to-cart-${productId}`).click();
  }

  async openCart() {
    await this.cartLink.click();
  }

  async sortByLowestPrice() {
    await this.sortDropdown.selectOption({ label: 'Price (low to high)' });
  }
}
