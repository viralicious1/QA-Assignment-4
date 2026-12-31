# Execution evidence

The [Playwright report](playwright-report.html) opens locally after extraction. The [JSON results](playwright-results.json) contain individual timings and outcomes. The [traceability matrix](../strategy/traceability-matrix.pdf) maps test IDs to their acceptance criteria.

## Verification on 31 December 2026

The saved clean run passed 5 web tests and 10 API tests in 109.2 seconds with one worker, zero retries and zero skips. All seven offline checks also passed. The saved JSON uses relative paths and omits local proxy addresses.

An earlier full run recorded 14 passes when the GET request in A08 lost its connection. A03 and A04 also saw connection resets in an earlier API-only run. Both passed on a focused rerun. The final full run used the same assertions and retry settings. Check connectivity before investigating a reset as an application failure.

## Checkout and inventory findings

The [four bug reports](bug-reports.pdf) describe impact, reproduction steps, expected behavior, suspected causes and retest plans. The [observation log](evidence/observations.json) records the URL, username and field values for each screenshot. File paths in the log are relative to the directory containing the log.

| ID  | Account                        | Evidence in capture order                                                                                                                          |
| --- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| B01 | standard_user                  | [Empty cart](evidence/B01/B01-cart.png) → [Zero-item review](evidence/B01/B01-overview.png) → [Confirmation](evidence/B01/B01-confirmation.png)    |
| B02 | standard_user                  | [Empty value rejected](evidence/B02/B02-empty.png) → [Three spaces](evidence/B02/B02-spaces.png) → [Review reached](evidence/B02/B02-overview.png) |
| B03 | problem_user                   | [First name](evidence/B03/B03-before.png) → [After typing Demo](evidence/B03/B03-after.png) → [Last name error](evidence/B03/B03-validation.png)   |
| B04 | problem_user and standard_user | [One shared placeholder](evidence/B04/B04-inventory.png) → [Six distinct images](evidence/B04/B04-standard.png)                                    |

On 31 December 2026, all four investigations reproduced their reported behavior. For B02, `postalCodeLength` confirms the three spaces that are invisible in a screenshot. For B03, `pressSequentially` reproduces the per-keystroke behavior.

For B04, both accounts had the same six product names. All 12 images loaded. The problem account used the same dog placeholder on every card. The standard account had six distinct image sources. The log includes `productName`, `imageSource`, `alt` and `isImageLoaded`. The comparison matches products by name regardless of order. Check `missingProductNames`, `unexpectedProductNames` and `mismatchedProductNames` alongside duplicate names, failed loads and `uniqueImageSourceCount` in each inventory.

For a retest, compare each visible photo to its product name, then sort and refresh. Comparing URLs alone cannot establish the contents of an image. Treat changes to the six-product control catalog as a reason to review the baseline.

## Replay and outcomes

Run `npm run investigate` from the project root after setup. [The TypeScript runner](../scripts/capture-bug-evidence.ts) shares page objects with the regression tests. It opens a new session for each account, restricts browser traffic to the demo and its fonts, and writes a timestamped folder under `artifacts/observations/`. Screenshots are grouped by ID. The log is replaced atomically after each capture and case.

| Outcome          | Interpretation                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `REPRODUCED`     | The reported behavior occurred. Review the evidence and keep the finding open.                |
| `NOT_REPRODUCED` | The replay did not show the behavior. Confirm the expected result before closing the finding. |
| `BLOCKED`        | A prerequisite failed or the control data made the comparison inconclusive.                   |
| `ERROR`          | The automation could not complete the scenario. Inspect the recorded reason.                  |

A completed evidence run can contain reproduced bugs and still exit successfully. A blocked case, automation error or handled interruption produces a nonzero exit code. An abrupt termination can leave an `IN_PROGRESS` checkpoint. Do not treat that folder as a completed report.

## Triage

Severity reflects user impact. Priority reflects urgency for a comparable storefront. B01 and B02 affect standard shoppers and warrant fixes before release. B01 assumes an order must contain a product. B02 follows the form’s required-field rule. Escalate B03 or B04 if it occurs for standard shoppers. All four investigations are tracked separately from the 15 regression tests.
