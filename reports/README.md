# Execution evidence

The [Playwright HTML report](playwright.html) is self-contained. Open it in a browser after extracting the archive. The [machine-readable results](playwright-results.json) preserve the actual case verdicts and timings. Local filesystem and proxy details have been removed or replaced. The optional [curl run](evidence/curl-run.txt) covers the same ten API scenarios.

## Checkout findings

The [three defect reports](bugs.pdf) include steps, expected and observed results, severity, priority, suspected cause, proposed fix and retest plan. Each row links the original screenshots in order.

| ID | Demo account | Evidence sequence |
| --- | --- | --- |
| B01 | standard_user | [Empty cart](evidence/B01-cart.png) → [Zero-item review](evidence/B01-overview.png) → [Confirmation](evidence/B01-confirmation.png) |
| B02 | standard_user | [Empty value rejected](evidence/B02-empty.png) → [Three spaces](evidence/B02-spaces.png) → [Review reached](evidence/B02-overview.png) |
| B03 | problem_user | [First name entered](evidence/B03-before.png) → [After typing Demo](evidence/B03-after.png) → [Last name error](evidence/B03-validation.png) |

The [observation log](evidence/observations.json) records URLs, cart contents and input values. For B02, check the postal code length of three. A screenshot alone cannot distinguish three spaces from an empty string.

**Severity** reflects the impact within the affected flow. **Priority** reflects urgency for a comparable storefront. P1 findings affect a standard shopper and need attention before release. The P3 finding is isolated to a practice persona and requires escalation if it occurs for a regular shopper. The demo provides no published store policy for empty carts. B01 uses the assumption that a shippable order must contain at least one product. B02 follows the form's own required-field validation.

Run `npm run investigate` after setup to capture a new observation set in `artifacts/observations/`. The script records what it sees. A successful script exit means the capture completed. Compare the evidence with the expected behavior in each report to decide whether a defect persists.
