# Playwright QA project

**31 December 2026 · 15 regression tests passed · 7 tooling checks passed · 4 web findings reproduced**

This project tests the SauceDemo shopping flow and JSONPlaceholder posts API. A separate investigation reproduces four known storefront defects. The optional agent evaluation compares two original runs with two runs using a clearer G09 prompt.

## Run the project

Extract the project into a clean folder and open a terminal in the directory containing this README and `package.json`. Use Node.js 24 with npm, or another version matching the engines field. The public demos require an internet connection. No private credentials are required.

```sh
npm run qa
```

The command installs locked dependencies, sets up Chromium Headless Shell, runs the type checker, linter, formatting and seven local checks, then runs the 15 Playwright tests. For subsequent runs, use `npm test`. On a minimal Linux installation, run `npx playwright install-deps chromium` after installing dependencies if browser libraries are missing.

| Command                                   | Purpose                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `npm run setup:chromium`                  | Install Chromium Headless Shell or verify the path in `PW_CHROMIUM_PATH`.             |
| `npm test`                                | Run W01–W05 and A01–A10 with one worker and zero automatic test retries.              |
| `npm run test:web`                        | Run the five SauceDemo scenarios.                                                     |
| `npm run test:api`                        | Run the ten API scenarios without launching a browser.                                |
| `npm run report`                          | Open the HTML report from the latest local Playwright run.                            |
| `npm run investigate`                     | Reproduce B01–B04 and record outcomes, screenshots and observations.                  |
| `npm run score:agent`                     | Score the latest revised agent transcript offline.                                    |
| `npm run check`                           | Type-check, lint, check formatting and run the seven local checks. Requires Chromium. |
| `npm run test:tools`                      | Check the evidence recorder and image comparison with local fixtures.                 |
| `npm run typecheck`                       | Check all TypeScript source and test files without emitting JavaScript.               |
| `npm run lint` / `npm run lint:fix`       | Report code issues or apply safe automatic fixes.                                     |
| `npm run format:check` / `npm run format` | Verify or apply Prettier formatting.                                                  |

Run public service checks one at a time.

## Project layout

| Location                                            | Responsibility                                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Web tests](tests/web/saucedemo.spec.ts)            | Keyboard login, sorting, cart persistence, checkout totals, lockout and form recovery.                                                                                   |
| [API tests](tests/api/posts.spec.ts)                | Post contracts, filters, pagination, missing records, simulated writes and quota headers.                                                                                |
| [Page objects](pages/)                              | Locators and reusable actions for [login](pages/login-page.ts), [inventory](pages/inventory-page.ts), [cart](pages/cart-page.ts) and [checkout](pages/checkout-page.ts). |
| [Shared helpers](helpers/)                          | [Browser settings](helpers/browser-config.ts) and [API requests and response validation](helpers/api/posts-api.ts).                                                      |
| [Test data](test-data/)                             | Published demo users, product IDs and synthetic checkout inputs.                                                                                                         |
| [Scripts](scripts/)                                 | Chromium setup and [evidence collection](scripts/capture-bug-evidence.ts).                                                                                               |
| [Tool checks](tests/tooling/investigations.test.ts) | Locally simulate incomplete inventories, duplicate names, missing images, disabled checkout and interruptions.                                                           |
| [Strategy](strategy/test-strategy.pdf)              | [Coverage matrix](strategy/traceability-matrix.pdf) and [performance test plan](strategy/performance-test-plan.pdf).                                                     |
| [Reports](reports/README.md)                        | Saved [Playwright report](reports/playwright-report.html), [defect reports](reports/bug-reports.pdf) and supporting evidence.                                            |
| [Agent evaluation](agent-evals/README.md)           | G01–G10, recorded responses, scoring rules and optional model replay.                                                                                                    |

## Read the results

The regression suite, evidence collection and agent evaluation answer separate questions. A passing regression suite can coexist with open bugs. The investigation checks two standard-account checkout problems and two defects specific to `problem_user`. Its records distinguish a reproduced bug, a clean result, a blocked comparison and an automation error. Read [the evidence guide](reports/README.md) before interpreting the exit code.

The two original agent runs scored 4/10. The two [G09 retest runs](agent-evals/README.md#g09-retest) each scored 5/10. The model produced conflicting release decisions. Keep a person responsible for release approval. Use `npm run score:agent -- --gate` to enforce the documented threshold. It returns exit code 1 for the supplied evidence.

## Configuration and maintenance

- [Playwright configuration](playwright.config.ts) sets `data-test` as the test ID attribute. Every web case starts with a fresh browser context. Screenshots and traces are kept on failure.
- A compatible installed Chromium executable can be supplied through `PW_CHROMIUM_PATH`. Use `PW_PROXY` only when your network requires an explicit proxy. The verified Linux run used a preinstalled browser and a trusted proxy with TLS verification enabled.
- The published [SauceDemo](https://www.saucedemo.com/) credentials are demo inputs. [JSONPlaceholder](https://jsonplaceholder.typicode.com/guide/) simulates writes. API request starts are spaced at least one second apart in the serial worker. Recheck changes in public fixtures before updating expected prices, pagination or quotas.
- Local output goes to `playwright-report/`, `test-results/` and `artifacts/`. Each investigation has a unique folder. Keep reviewed snapshots in `reports/`. Inspect logs and traces for local paths and network details before sharing.
- Use kebab-case filenames, `*.spec.ts` for Playwright tests, PascalCase for classes and types, and descriptive camelCase for variables and actions. Keep locators in page objects and business expectations in tests. Preserve case IDs when renaming tests or moving files.

## Scope

Coverage is limited to one desktop browser, one public API and one local model. Mobile, cross-browser testing, a full accessibility audit, real payments and production monitoring remain outside this exercise. The performance plan is for an approved environment. No load test was run.
