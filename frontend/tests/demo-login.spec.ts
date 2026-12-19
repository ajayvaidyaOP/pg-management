import { expect, test } from '@playwright/test';

const signOut = async (page: import('@playwright/test').Page) => {
  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
};

test('both demo roles sign in with displayed credentials and can switch without losing the workspace', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('admin@kirayabook.example', { exact: true })).toBeVisible();
  await expect(page.getByText('ajay@urbannest.in', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Use super admin credentials' }).click();
  await expect(page.getByLabel('Email address')).toHaveValue('admin@kirayabook.example');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('Admin@123456');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  await page.getByRole('button', { name: 'Use super admin credentials' }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await expect(page.getByText('Demo platform · local preview')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Help & getting started' }).click();
  await page.getByRole('button', { name: /Demo walkthrough/ }).click();
  await expect(page.getByRole('dialog', { name: 'How to explore KirayaBook' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Open subscriber demo' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Ajay/ })).toBeVisible();
  await expect(page.getByText('₹8,42,500').first()).toBeVisible();
  await page.locator('.profile-button').click();
  await page.getByRole('button', { name: 'Open super admin demo' }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await signOut(page);
  await page.getByRole('button', { name: 'Use subscriber credentials' }).click();
  await expect(page.getByLabel('Email address')).toHaveValue('ajay@urbannest.in');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('Demo@12345');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Ajay/ })).toBeVisible();
  await page.getByRole('link', { name: 'Subscription', exact: true }).click();
  await expect(page.getByText('4 property subscriptions · 4 in use')).toBeVisible();
});

test('mobile login shows both roles and a usable demo walkthrough', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Explore platform demo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Explore demo workspace' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'How does the demo work?' }).click();
  const guide = page.getByRole('dialog', { name: 'How to explore KirayaBook' });
  await expect(guide.getByRole('heading', { name: 'Manage the platform' })).toBeVisible();
  await expect(guide.getByRole('heading', { name: 'Run your PG business' })).toBeVisible();
  await expect(guide.getByRole('heading', { name: 'From enquiry to checkout' })).toBeVisible();
  await guide.getByRole('button', { name: 'Got it' }).click();
  await expect(guide).toHaveCount(0);
  await page.getByRole('button', { name: 'Explore demo workspace' }).click();
  await expect(page.getByRole('heading', { name: /Good morning, Ajay/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});


test('connected demo shortcut authenticates the super admin instead of spoofing the role', async ({ page }) => {
  let loginPayload: { email?: string; password?: string } | undefined;
  const owner = { id: 1, name: 'Ajay Kumar', email: 'ajay@urbannest.in', role: 'OWNER', businessId: 1, businessName: 'Urban Nest Living', verified: true };
  const admin = { id: 2, name: 'Platform Demo', email: 'admin@kirayabook.example', role: 'SUPER_ADMIN', businessId: null, businessName: 'Platform', verified: true };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ status: 401, json: { message: 'Sign in to continue.' } });
    if (path === '/api/auth/demo') return route.fulfill({ json: owner });
    if (path === '/api/auth/login') {
      loginPayload = route.request().postDataJSON();
      return route.fulfill({ json: admin });
    }
    if (path === '/api/auth/csrf') return route.fulfill({ json: { token: 'test-token' } });
    if (path === '/api/admin/overview') return route.fulfill({ json: { businesses: 0, propertySubscriptions: 0, active: 0, paidSubscribers: 0, activePaid: 0, trials: 0, expired: 0, pastDue: 0, suspended: 0, cancelled: 0, pendingInvoices: 0, pendingAmount: 0, collected: 0, mrr: 0, arr: 0, trialsExpiring: 0, requests: 0, newBusinesses: 0 } });
    return route.fulfill({ json: [] });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore platform demo' }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await expect(page.getByText('Platform connected')).toBeVisible();
  expect(loginPayload).toEqual({ email: 'admin@kirayabook.example', password: 'Admin@123456' });
});
