// Use an existing binary on machines that cannot reach the Playwright CDN.
const { execFileSync } = require('node:child_process');
const { accessSync, constants } = require('node:fs');
const { dirname, join } = require('node:path');

if (process.env.PW_CHROMIUM_PATH) {
  accessSync(process.env.PW_CHROMIUM_PATH, constants.X_OK);
} else {
  const cli = join(dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
  execFileSync(process.execPath, [cli, 'install', 'chromium', '--only-shell'], {
    stdio: 'inherit',
  });
}
