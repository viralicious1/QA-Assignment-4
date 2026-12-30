# Execution evidence

The [Playwright HTML report](playwright.html) is self-contained. Open it in a browser after extracting the archive. The [machine-readable results](playwright-results.json) preserve the actual case verdicts and timings. Local filesystem and proxy details have been removed or replaced. The optional [curl run](evidence/curl-run.txt) covers the same ten API scenarios.

## Checkout and inventory findings

The [four defect reports](bugs.pdf) include steps, expected and observed results, severity, priority, suspected cause, proposed fix and retest plan. Each row links the original screenshots in order.

| ID | Demo account | Evidence sequence |
| --- | --- | --- |
| B01 | standard_user | [Empty cart](evidence/B01-cart.png) → [Zero-item review](evidence/B01-overview.png) → [Confirmation](evidence/B01-confirmation.png) |
| B02 | standard_user | [Empty value rejected](evidence/B02-empty.png) → [Three spaces](evidence/B02-spaces.png) → [Review reached](evidence/B02-overview.png) |
| B03 | problem_user | [First name entered](evidence/B03-before.png) → [After typing Demo](evidence/B03-after.png) → [Last name error](evidence/B03-validation.png) |
| B04 | problem_user and standard_user | [One image across six products](evidence/B04-inventory.png) → [Six distinct product images](evidence/B04-standard.png) |

The [observation log](evidence/observations.json) records URLs, cart contents and input values. For B02, check the postal code length of three. A screenshot alone cannot distinguish three spaces from an empty string.

### B04 · All six products show the same image

On 31 December 2026 (Pakistan time), Playwright loaded the inventory in a fresh session for each account. Both accounts showed the same six product names, and all 12 image elements loaded successfully. Every card for `problem_user` used `/assets/sl-404-Cq1a9k9X.jpg`. Each card for `standard_user` used a different product image.

In [observations.json](evidence/observations.json), find `B04`. The first step captures `problem_user` and the second captures `standard_user`. Each step lists `productName`, `alt`, `imageSource` and `imageLoaded` for every card. The `uniqueImageCount` values were 1 and 6. The `differentImages` list contains all six names whose image sources differed across accounts. The comparison matches products by name so display order can vary.

For a retest, check that every image loads and shows the right product. Compare both accounts by product name after sorting and refreshing. Six unique image URLs alone would miss two products with swapped photos.

## Triage and replay

**Severity** reflects the impact within the affected flow. **Priority** reflects urgency for a comparable storefront. P1 findings affect a standard shopper and need attention before release. B03 and B04 are P3 findings on a practice account. Escalate either one if it affects regular shoppers. The demo provides no published store policy for empty carts. B01 uses the assumption that a shippable order must contain at least one product. B02 follows the form's own required-field validation.

From the project root, run `npm run investigate` or `node reports/reproduce.cjs` after setup to capture a new observation set in `artifacts/observations/`. The browser allows requests to SauceDemo and the two Google Fonts hosts. The script records what it sees. A successful script exit means the capture completed. Compare the evidence with the expected behavior in each report to decide whether a defect persists.
