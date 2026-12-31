import { version as playwrightVersion } from '@playwright/test/package.json';
import { chromium, selectors } from '@playwright/test';
import { join } from 'node:path';
import { arch, platform } from 'node:os';
import { launchOptions, proxy, sauceDemoUrl, testIdAttribute } from '../helpers/browser-config';
import { type BugId, EvidenceRun } from './investigations/evidence';
import { openDemoPage, runCase, scenarios } from './investigations/run-case';

async function main() {
  selectors.setTestIdAttribute(testIdAttribute);
  const browser = await chromium.launch({
    ...launchOptions,
    proxy,
    handleSIGINT: false,
    handleSIGTERM: false,
  });
  let interrupted = false;
  const stop = () => {
    interrupted = true;
    void browser.close().catch(() => undefined);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    const run = await EvidenceRun.create(join(__dirname, '..', 'artifacts', 'observations'), {
      site: sauceDemoUrl,
      platform: platform() + '-' + arch(),
      chromium: browser.version(),
      playwright: playwrightVersion,
    });
    console.log('Evidence directory', run.directory);
    try {
      for (const id of Object.keys(scenarios) as BugId[]) {
        if (interrupted) break;
        const observation = await runCase(run, id, () => openDemoPage(browser));
        console.log(id, observation.status, observation.reason);
        if (observation.comparison) console.log(observation.comparison);
      }
    } finally {
      const incomplete =
        run.observations.length !== Object.keys(scenarios).length ||
        run.observations.some(
          ({ status }) => status !== 'REPRODUCED' && status !== 'NOT_REPRODUCED',
        );
      await run.save(interrupted ? 'INTERRUPTED' : incomplete ? 'INCOMPLETE' : 'COMPLETED');
      if (interrupted || incomplete) process.exitCode = 1;
    }
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
