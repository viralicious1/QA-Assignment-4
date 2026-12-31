import type { InventoryPage } from '../../pages/inventory-page';
import type { Outcome } from './evidence';

export interface ProductImage {
  productName: string;
  alt: string | null;
  imageSource: string | null;
  isImageLoaded: boolean;
}

export async function collectInventoryEvidence(inventory: InventoryPage) {
  // Wait for the image requests to settle, including failures. A missing image is evidence.
  const products = await inventory.productCards.evaluateAll(async (cards) => {
    return Promise.all(
      cards.map(async (card) => {
        const productImage = card.querySelector('img');
        if (productImage) {
          try {
            await productImage.decode();
          } catch {
            // Record broken images alongside the products that loaded.
          }
        }
        return {
          productName:
            card.querySelector('[data-test="inventory-item-name"]')?.textContent?.trim() ?? '',
          alt: productImage?.alt ?? null,
          imageSource: productImage?.getAttribute('src') ?? null,
          isImageLoaded: Boolean(productImage?.complete && productImage.naturalWidth > 0),
        };
      }),
    );
  });
  return summarizeInventory(products);
}

export function summarizeInventory(products: ProductImage[]) {
  const names = products.map((product) => product.productName);
  const imageSources = products.map((product) => product.imageSource).filter(Boolean);
  return {
    products,
    totalProducts: products.length,
    uniqueImageSourceCount: new Set(imageSources).size,
    duplicateProductNames: [
      ...new Set(names.filter((name, index) => names.indexOf(name) !== index)),
    ],
    failedImageProductNames: products
      .filter((product) => !product.imageSource || !product.isImageLoaded)
      .map((product) => product.productName),
    unnamedProductCount: names.filter((name) => !name).length,
  };
}

type Inventory = ReturnType<typeof summarizeInventory>;
const EXPECTED_PRODUCT_COUNT = 6;

function hasInvalidProducts(inventory: Inventory) {
  return (
    inventory.totalProducts !== EXPECTED_PRODUCT_COUNT ||
    inventory.duplicateProductNames.length > 0 ||
    inventory.unnamedProductCount > 0 ||
    inventory.failedImageProductNames.length > 0
  );
}

export function compareInventories(
  standardUserInventory: Inventory,
  problemUserInventory: Inventory,
) {
  const standardByName = new Map(
    standardUserInventory.products.map((product) => [product.productName, product.imageSource]),
  );
  const problemByName = new Map(
    problemUserInventory.products.map((product) => [product.productName, product.imageSource]),
  );
  const missingProductNames = [...standardByName.keys()].filter((name) => !problemByName.has(name));
  const unexpectedProductNames = [...problemByName.keys()].filter(
    (name) => !standardByName.has(name),
  );
  const mismatchedProductNames = [...standardByName.keys()].filter(
    (name) => problemByName.has(name) && standardByName.get(name) !== problemByName.get(name),
  );
  const differences = { missingProductNames, unexpectedProductNames, mismatchedProductNames };

  let outcome: Outcome;
  if (
    hasInvalidProducts(standardUserInventory) ||
    hasInvalidProducts(problemUserInventory) ||
    standardUserInventory.uniqueImageSourceCount !== EXPECTED_PRODUCT_COUNT ||
    missingProductNames.length ||
    unexpectedProductNames.length
  ) {
    outcome = {
      status: 'BLOCKED',
      reason:
        'Cannot compare six matching products with loaded images and a distinct control image for each product.',
    };
  } else if (problemUserInventory.uniqueImageSourceCount === 1) {
    outcome = {
      status: 'REPRODUCED',
      reason: 'All six products use one image source for problem_user.',
    };
  } else if (mismatchedProductNames.length) {
    outcome = {
      status: 'BLOCKED',
      reason:
        'The single placeholder is absent, but some product images still differ. Review the named products.',
    };
  } else {
    outcome = {
      status: 'NOT_REPRODUCED',
      reason: 'All six loaded images match the standard account by product name.',
    };
  }
  return { differences, outcome };
}
