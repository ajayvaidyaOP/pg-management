import { test, expect } from '@playwright/test';

test('closing a deep-linked tenant profile keeps the active search', async ({ page }) => {
  await page.goto('/tenants?tenant=3');
  const profile = page.getByRole('dialog', { name: 'Tenant profile' });
  await expect(profile).toBeVisible();
  const search = page.getByPlaceholder('Search tenants...');
  await search.fill('Rohan', { force: true });
  await profile.getByRole('button', { name: 'Close', exact: true }).first().click();
  await expect(profile).not.toBeVisible();
  await expect(search).toHaveValue('Rohan');
});

test('deep-linked record detail clears the record param when closed', async ({ page }) => {
  await page.goto('/payments?record=3');
  const detail = page.getByRole('dialog', { name: 'Rohan Mehta' });
  await expect(detail).toBeVisible();
  await detail.getByRole('button', { name: 'Close', exact: true }).first().click();
  await expect(detail).not.toBeVisible();
  await expect(page).not.toHaveURL(/record=/);
});

test('rent approval deep link cleans its params and leaves the search box empty', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.goto('/rent-reminders?tenant=3&approve=true');
  const approval = page.getByRole('dialog', { name: 'Approve rent · Rohan Mehta' });
  await expect(approval).toBeVisible();
  await expect(approval.getByLabel('Received amount (INR)')).toHaveValue('7500');
  await approval.getByRole('button', { name: 'Cancel' }).click();
  await expect(approval).not.toBeVisible();
  await expect(page).not.toHaveURL(/tenant=/);
  await expect(page.getByPlaceholder('Search tenant or property...')).toHaveValue('');
});

test('runtime notifications render a friendly time instead of a raw timestamp', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.goto('/rent-reminders');
  await expect(page.locator('.rent-table').getByRole('row').filter({ hasText: 'Rohan Mehta' })).toBeVisible();
  await page.getByRole('button', { name: 'Notifications', exact: true }).click();
  const item = page.locator('.notification-dropdown .notification-item').filter({ hasText: 'Rent reminders ·' });
  await expect(item).toBeVisible();
  const text = ((await item.locator('em').textContent()) || '').trim();
  expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  expect(text).toContain('Dec');
});

test('CRM view tabs expose pressed state and clear the stale view param', async ({ page }) => {
  await page.goto('/enquiries?view=followups');
  const followups = page.getByRole('button', { name: /Follow-ups/ });
  await expect(followups).toHaveAttribute('aria-pressed', 'true');
  const pipeline = page.getByRole('button', { name: 'Pipeline', exact: true });
  await expect(pipeline).toHaveAttribute('aria-pressed', 'false');
  await pipeline.click();
  await expect(pipeline).toHaveAttribute('aria-pressed', 'true');
  await expect(page).not.toHaveURL(/view=followups/);
  await expect(page.locator('.crm-board')).toBeVisible();
});

test('scheduled follow-ups log a friendly activity time, not a raw timestamp', async ({ page }) => {
  await page.goto('/enquiries');
  await page.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add enquiry' });
  await form.getByLabel('Full name').fill('Activity Time QA');
  await form.getByLabel('Mobile number').fill('+91 98765 44441');
  await form.getByLabel('Property').selectOption('2');
  await form.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  await page.getByRole('button', { name: /Activity Time QA/ }).click();
  const detail = page.getByRole('dialog', { name: 'Activity Time QA' });
  await detail.getByRole('button', { name: 'Follow-ups', exact: true }).click();
  await detail.getByLabel('Next follow-up').fill('2030-03-05T11:00');
  await detail.getByRole('button', { name: 'Schedule follow-up' }).click();
  await expect(page.getByText('Follow-up scheduled', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Activity', exact: true }).click();
  const timeline = detail.locator('.crm-timeline');
  await expect(timeline).toContainText('Follow-up scheduled for');
  const text = (await timeline.textContent()) || '';
  expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  expect(text).toContain('Mar');
});

test('clearing the budget on an enquiry edit persists', async ({ page }) => {
  await page.goto('/enquiries');
  await page.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add enquiry' });
  await form.getByLabel('Full name').fill('Budget Clear QA');
  await form.getByLabel('Mobile number').fill('+91 98765 44442');
  await form.getByLabel('Property').selectOption('2');
  await form.getByLabel('Budget (INR)').fill('5000');
  await form.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  await page.getByRole('button', { name: /Budget Clear QA/ }).click();
  const detail = page.getByRole('dialog', { name: 'Budget Clear QA' });
  await expect(detail.locator('.detail-grid').getByText('₹5,000', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Edit details' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit enquiry' });
  await edit.getByLabel('Budget (INR)').fill('');
  await edit.getByRole('button', { name: 'Save enquiry' }).click();
  await expect(page.getByText('Enquiry updated', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Budget Clear QA/ }).click();
  const reopened = page.getByRole('dialog', { name: 'Budget Clear QA' });
  await expect(reopened.locator('.detail-grid').getByText('₹0', { exact: true })).toBeVisible();
});
