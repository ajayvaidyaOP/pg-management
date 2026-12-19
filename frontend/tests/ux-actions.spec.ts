import { expect, test } from '@playwright/test';

const mobile = { width: 390, height: 844 };

test('settings switches expose state and saving confirms', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Business settings' })).toBeVisible();
  const food = page.getByRole('switch', { name: 'Toggle food module' });
  await expect(food).toHaveAttribute('aria-checked', 'true');
  await food.click();
  await expect(food).toHaveAttribute('aria-checked', 'false');
  const notifications = page.getByRole('switch', { name: 'Toggle notifications' });
  await expect(notifications).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
});

test('notifications mark-all disables once everything is read', async ({ page }) => {
  await page.goto('/notifications');
  const markAll = page.getByRole('button', { name: 'Mark all as read' });
  await expect(markAll).toBeEnabled();
  await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await markAll.click();
  await expect(markAll).toBeDisabled();
  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  await expect(page.getByText("You're all caught up")).toBeVisible();
});

test('header dropdowns expose expanded state and close on outside click', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  const profile = page.locator('.profile-button');
  await expect(profile).toHaveAttribute('aria-expanded', 'false');
  await profile.click();
  await expect(profile).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.profile-dropdown')).toBeVisible();
  await page.getByRole('heading', { name: /Good morning/ }).click();
  await expect(page.locator('.profile-dropdown')).toHaveCount(0);
  const bell = page.getByRole('button', { name: 'Notifications', exact: true });
  await bell.click();
  await expect(bell).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.notification-dropdown')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.notification-dropdown')).toHaveCount(0);
});

test('exporting an empty filtered view reports nothing instead of success', async ({ page }) => {
  await page.goto('/tenants');
  await page.getByRole('textbox', { name: 'Search tenants...' }).fill('zzz-no-match');
  await expect(page.getByText('No tenants found')).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Nothing to export' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Tenants exported' })).toHaveCount(0);
});

test('subscription billing cycle buttons expose pressed state', async ({ page }) => {
  await page.goto('/subscription');
  const monthly = page.getByRole('button', { name: 'Monthly', exact: true });
  const annually = page.getByRole('button', { name: 'Annually', exact: true });
  await expect(monthly).toHaveAttribute('aria-pressed', 'true');
  await annually.click();
  await expect(annually).toHaveAttribute('aria-pressed', 'true');
  await expect(monthly).toHaveAttribute('aria-pressed', 'false');
});

test('integration configure dialogs explain status and link to the module', async ({ page }) => {
  await page.goto('/integrations');
  await page.getByRole('button', { name: 'Configure Email notifications' }).click();
  const dialog = page.getByRole('dialog', { name: 'Configure Email notifications' });
  await expect(dialog).toContainText('SMTP_HOST');
  await dialog.getByRole('button', { name: 'Open in-app notifications' }).click();
  await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
});

test('pagination marks the current page for assistive technology', async ({ page }) => {
  await page.goto('/tenants');
  await expect(page.locator('.pagination [aria-current="page"]')).toHaveText('1');
});

test('module filter tabs expose pressed state', async ({ page }) => {
  await page.goto('/expenses');
  const tabs = page.locator('.filter-tabs');
  const all = tabs.getByRole('button', { name: 'All' });
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  const pending = tabs.getByRole('button', { name: 'Pending', exact: true });
  await pending.click();
  await expect(pending).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toHaveAttribute('aria-pressed', 'false');
});

test('mobile more menu exposes every workspace module', async ({ page }) => {
  await page.setViewportSize(mobile);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Mobile navigation' });
  const more = nav.getByRole('button', { name: 'More' });
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.click();
  const dialog = page.getByRole('dialog', { name: 'More' });
  await expect(dialog).toBeVisible();
  for (const label of ['Rooms & Beds','Rent reminders','Deposits','Staff','Complaints','Maintenance','Visitors','Attendance','Food & Mess','Inventory','Agreements','Analytics','Users & Permissions','Integrations','Audit Logs']) {
    await expect(dialog.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  await dialog.getByRole('button', { name: 'Rent reminders', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rent reminders', exact: true })).toBeVisible();
});

test('mobile search offers a clear control', async ({ page }) => {
  await page.setViewportSize(mobile);
  await page.goto('/properties');
  const search = page.getByRole('textbox', { name: 'Search properties...' });
  await search.fill('Wakad');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
});
