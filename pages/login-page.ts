import type { Page } from '@playwright/test';

export class LoginPage {
  readonly usernameInput;
  readonly passwordInput;
  readonly loginButton;
  readonly loginErrorAlert;
  readonly dismissErrorButton;

  constructor(private readonly page: Page) {
    this.usernameInput = page.getByTestId('username');
    this.passwordInput = page.getByTestId('password');
    this.loginButton = page.getByRole('button', { name: 'Login', exact: true });
    this.loginErrorAlert = page.getByRole('alert');
    this.dismissErrorButton = page.getByRole('button', { name: 'Dismiss error' });
  }

  async navigate() {
    await this.page.goto('/', { waitUntil: 'domcontentloaded' });
  }

  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
  }
}
