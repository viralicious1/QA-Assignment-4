import type { Browser, Page } from '@playwright/test';
import { restrictDemoRequests, sauceDemoUrl, viewport } from '../../helpers/browser-config';
import { LoginPage } from '../../pages/login-page';
import { InventoryPage } from '../../pages/inventory-page';
import { demoPassword } from '../../test-data/users';
import {
  type BugEvidence,
  type BugId,
  type EvidenceRun,
  type Outcome,
  BlockedInvestigation,
} from './evidence';
import {
  type ShopSession,
  type VisitStore,
  investigateEmptyCart,
  investigateWhitespacePostalCode,
  investigateLastNameOverwrite,
  investigateProductImages,
} from './scenarios';

type Scenario = (visitStore: VisitStore, evidence: BugEvidence) => Promise<Outcome>;
export const scenarios: Record<BugId, Scenario> = {
  B01: investigateEmptyCart,
  B02: investigateWhitespacePostalCode,
  B03: investigateLastNameOverwrite,
  B04: investigateProductImages,
};

export async function openDemoPage(browser: Browser) {
  const page = await browser.newPage({ baseURL: sauceDemoUrl, viewport, serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  await restrictDemoRequests(page);
  return page;
}

function createStoreVisit(openPage: () => Promise<Page>, evidence: BugEvidence): VisitStore {
  return async <T>(username: string, action: (shop: ShopSession) => Promise<T>) => {
    const page = await openPage();
    const captureEvidence: ShopSession['captureEvidence'] = (step, details) =>
      evidence.captureEvidence(page, username, step, details);
    try {
      const login = new LoginPage(page);
      const inventory = new InventoryPage(page);
      await login.navigate();
      await login.login(username, demoPassword);
      await inventory.inventoryList.or(login.loginErrorAlert).first().waitFor();
      if (await login.loginErrorAlert.isVisible())
        throw new BlockedInvestigation('The demo account could not sign in.');
      return await action({ page, inventory, captureEvidence });
    } catch (error) {
      const step = error instanceof BlockedInvestigation ? 'blocked' : 'error';
      if (!page.isClosed()) await captureEvidence(step);
      throw error;
    } finally {
      await page.close();
    }
  };
}

export async function runCase(run: EvidenceRun, id: BugId, openPage: () => Promise<Page>) {
  const evidence = await run.begin(id);
  let outcome: Outcome;
  try {
    outcome = await scenarios[id](createStoreVisit(openPage, evidence), evidence);
  } catch (error) {
    outcome = {
      status: error instanceof BlockedInvestigation ? 'BLOCKED' : 'ERROR',
      reason: error instanceof Error ? error.message.split('\n')[0] : String(error),
    };
  }
  await evidence.finish(outcome);
  return evidence.observation;
}
