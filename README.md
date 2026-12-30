# Playwright QA take-home

**Updated 31 December 2026 · 15 of 15 Playwright cases passed · 4 web findings · 4 of 10 agent cases passed**

The standard SauceDemo account could confirm an empty order and proceed with a postal code made of spaces. Both cases warrant fixes before shipping a comparable checkout. The assistant gave conflicting release decisions, so a person should review its recommendations. The API passed all sampled checks.

On 31 December, a Playwright investigation reproduced the three checkout findings and confirmed [B04](reports/README.md#checkout-and-inventory-findings). All six products showed the same placeholder image for `problem_user`. The same products showed six distinct images for `standard_user`. The automated test and agent results above are from 29 December.

## One-command setup and run

Extract the ZIP, open a terminal in the directory containing this README and use Node.js 22 or 24 with npm. The tests contact two public demos. No private credentials, paid keys or environment variables are required on a normal network.

```sh
npm run qa
```

This installs locked dependencies, installs Chromium Headless Shell, type-checks the TypeScript and runs five web tests and ten API tests in one worker. On a minimal Linux host, install missing browser system libraries with `npx playwright install-deps chromium` after the npm dependencies are available.

The clean run took **98.3 seconds** for the tests, with zero skips, retries or flaky results. Open [the captured report](reports/playwright.html) locally to inspect each case. Use `npm run report` to view your own latest run.

| Command after setup | Purpose |
| --- | --- |
| `npm test` | Run all 15 Playwright tests again. |
| `npm run test:web` | Run the five Chromium journeys. |
| `npm run test:api` | Run the ten Playwright API cases without starting a browser. |
| `npm run typecheck` | Check TypeScript without sending any requests. |
| `npm run investigate` | Capture the three checkout flows and compare product images across accounts (B01–B04). |
| `npm run score:agent` | Grade the saved agent transcript offline, without installing the model. |
| `bash tests/api/check.sh` | Optional standalone check of the same ten API cases using Bash, curl and jq. |

The public browser download endpoint was inaccessible during the recorded run. The verified alternative used an installed Chromium 158.0.8127.0 binary through `PW_CHROMIUM_PATH`. If using a preinstalled compatible browser, set that variable to the full executable path before `npm run qa`. An explicit network proxy can be provided through `PW_PROXY`. The recorded run used a trusted environment proxy. TLS verification stayed enabled.

## Review guide

| Deliverable | Where to start |
| --- | --- |
| Strategy and risk decisions | [Two-page test strategy](strategy/test-strategy.pdf) |
| Flow-to-test mapping | [One-page traceability matrix](strategy/traceability.pdf) |
| Automation | [Web tests](tests/web/shop.spec.ts) · [API tests](tests/api/posts.spec.ts) · [Playwright configuration](playwright.config.ts) |
| Public assistant | [Evaluation rubric, transcripts and optional replay](agent-evals/README.md) |
| Bugs and evidence | [Bug reports](reports/bugs.pdf) · [Screenshot index and execution evidence](reports/README.md) |
| Performance and observability | [One-page resilience plan](strategy/performance.pdf) |

## Scope and assumptions

- **Web.** [SauceDemo](https://www.saucedemo.com/) publishes demo accounts and a shared password on its login screen. W01 covers keyboard focus order, accessible names and price sorting. W02 and W03 verify cart state and checkout arithmetic. W04 and W05 cover lockout and missing postal code recovery. Each case starts in a new context. B01–B04 are exploratory findings tracked separately from the 15 regression tests.
- **API.** [JSONPlaceholder](https://jsonplaceholder.typicode.com/guide/) exposes public sample records without an authentication flow. The suite uses its 100-post fixture and simulated writes. A09 verifies that the original post is readable after DELETE. No shared records are created for later tests. Pagination, quota headers and catalog prices are observed baselines that may change. Review provider changes before updating expectations.
- **Agent.** The public Qwen2.5-1.5B-Instruct assistant ran locally with a synthetic read-only tool. Ten cases use eleven turns. Two runs returned the same answers and tool calls. Optional model replay is separate from Playwright.
- **Diagnostics.** Local runs create `playwright-report/`, `artifacts/results.json` and `test-results/`. Browser failures retain a screenshot and a trace. Inspect logs and traces for local network details before sharing. The supplied reports contain demo data only.
- **Service limits.** Requests run serially. API starts are spaced at least one second apart. Avoid concurrent runs against the public demos. The performance exercise is a plan for an approved environment. No load test was sent to a public service.

## Time spent and trade-offs

Approximately 20 minutes of AI-assisted work on 29 December 2026 covered setup, exploratory checks, automation, two agent runs, evidence review and packaging. The 24-hour window was a maximum. Scope was limited to one desktop browser, one sample REST API and one local assistant. Accessibility coverage focuses on keyboard interaction, accessible names and an alert role. Cross-browser and mobile coverage, a full accessibility audit, persistent storage, real payments and production telemetry remain outside this exercise. The three targets are independent.
