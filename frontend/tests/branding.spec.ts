import { expect, test } from '@playwright/test';

test('KirayaBook shows Invincible Systems on login and in both role footers', async ({ page }) => {
  await page.goto('/login');
  await expect(page).toHaveTitle('KirayaBook | Good spaces. Better living.');
  await expect(page.locator('.auth-visual .brand strong')).toHaveText('KirayaBook');
  await expect(page.locator('.auth-brand-credit')).toHaveText('Powered by Invincible Systems');
  await expect(page.locator('.auth-brand-credit')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Pgrova|Staywise/i);

  await page.getByRole('button', { name: 'Explore demo workspace' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Ajay/ })).toBeVisible();
  await expect(page.locator('.sidebar .brand strong')).toHaveText('KirayaBook');
  await expect(page.locator('.app-footer .brand-credit')).toHaveText('Powered by Invincible Systems');
  await expect(page.locator('.app-footer .brand-credit')).toBeVisible();

  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Open super admin demo' }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await expect(page.locator('.workspace-switcher')).toContainText('KirayaBook Platform');
  await expect(page.locator('.app-footer .brand-credit')).toHaveText('Powered by Invincible Systems');
  await expect(page.locator('.app-footer .brand-credit')).toBeVisible();

  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  await expect(page.locator('.auth-brand-credit')).toBeVisible();
  await expect(page.locator('.auth-brand-credit')).toHaveText('Powered by Invincible Systems');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('legacy demo data and the old admin email still work under the new branding', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Backend unavailable' } }));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('branding-seeded')) return;
    sessionStorage.setItem('branding-seeded', 'true');
    localStorage.setItem('pgrova-demo-user', JSON.stringify({ id: 900001, name: 'Platform Demo', email: 'admin@pgrova.example', role: 'SUPER_ADMIN', businessId: 0, businessName: 'Pgrova Platform', verified: true }));
    localStorage.setItem('pgrova-demo-properties', '[]');
    localStorage.setItem('pgrova-theme', 'dark');
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await expect(page.locator('.workspace-switcher')).toContainText('KirayaBook Platform');
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(await page.evaluate(() => localStorage.getItem('kirayabook-demo-properties'))).toBe('[]');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('kirayabook-demo-user') || '{}').email)).toBe('admin@kirayabook.example');
  await expect(page.locator('body')).not.toContainText(/Pgrova|Staywise/i);

  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email address').fill('admin@pgrova.example');
  await page.getByLabel('Password', { exact: true }).fill('Admin@123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await page.locator('.profile-button').click();
  await expect(page.getByText('admin@kirayabook.example', { exact: true })).toBeVisible();
});
