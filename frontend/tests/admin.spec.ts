import { test, expect } from '@playwright/test';

const admin = async (page: import('@playwright/test').Page) => {
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Super admin', exact: true }),
  ).toBeVisible();
};

test('platform overview separates paid, trials, pending and recurring revenue', async ({
  page,
}) => {
  await admin(page);
  await expect(
    page.getByRole('button', { name: /Registered businesses/ }),
  ).toContainText('7');
  await expect(
    page.getByRole('button', { name: /Paid subscribers/ }),
  ).toContainText('3');
  await expect(page.getByRole('button', { name: /Free trials/ })).toContainText(
    '2',
  );
  await expect(
    page.locator('.sa-metric').filter({ hasText: 'Monthly recurring revenue' }),
  ).toContainText('₹7,497');
  await expect(
    page
      .locator('.sa-metrics')
      .getByRole('button', { name: /Pending invoices/ }),
  ).toContainText('₹4,998');
  await expect(
    page.getByRole('row').filter({ hasText: 'Urban Nest Living' }),
  ).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('kirayabook-subscribers.csv');
  await page.getByRole('tab', { name: 'Subscribers' }).click();
  await page.getByLabel('Subscription status').selectOption('PAID');
  await expect(
    page.getByRole('row').filter({ hasText: 'GreenLeaf PG' }),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Urban Nest Living' }),
  ).toHaveCount(0);
  await page.getByLabel('Subscription status').selectOption('ALL');
  await page
    .getByPlaceholder('Search businesses, owners or email...')
    .fill('Neha');
  await expect(
    page.getByRole('row').filter({ hasText: 'BlueSky Residences' }),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'GreenLeaf PG' }),
  ).toHaveCount(0);
  await page
    .getByPlaceholder('Search businesses, owners or email...')
    .fill('not-found');
  await expect(page.getByText('No matching subscribers')).toBeVisible();
});

test('subscriber detail shows billing and activity and manual payment updates paid counts', async ({
  page,
}) => {
  await admin(page);
  await page.getByRole('tab', { name: 'Subscribers' }).click();
  const blue = page.getByRole('row').filter({ hasText: 'BlueSky Residences' });
  await blue.getByRole('button', { name: 'View BlueSky Residences' }).click();
  let detail = page.getByRole('dialog', { name: 'Manage BlueSky Residences' });
  await expect(detail.getByText('Neha Shah', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Billing', exact: true }).click();
  await expect(detail.getByText('PG-1004', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Mark paid' }).click();
  const paid = page.getByRole('dialog', { name: 'Mark PG-1004 paid' });
  await paid.getByLabel('Payment reference').fill('QA-UTR-1004');
  await paid.getByRole('button', { name: 'Confirm payment' }).click();
  await expect(
    page.getByText('Payment confirmed', { exact: true }),
  ).toBeVisible();
  detail = page.getByRole('dialog', { name: 'Manage BlueSky Residences' });
  await detail.getByRole('button', { name: 'Activity', exact: true }).click();
  await expect(detail.getByText(/QA-UTR-1004/)).toBeVisible();
  await detail
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();
  await expect(
    page.getByRole('button', { name: /Paid subscribers/ }),
  ).toContainText('4');
  await expect(
    page.getByRole('row').filter({ hasText: 'BlueSky Residences' }),
  ).toContainText('Active');
});

test('trial extension and suspension preserve access state and produce history', async ({
  page,
}) => {
  await admin(page);
  await page.getByRole('tab', { name: 'Subscribers' }).click();
  const urban = page.getByRole('row').filter({ hasText: 'Urban Nest Living' });
  await urban.getByRole('button', { name: 'Manage' }).click();
  const detail = page.getByRole('dialog', { name: 'Manage Urban Nest Living' });
  await detail.getByLabel('Trial extension days').fill('7');
  await detail
    .getByLabel('Trial extension reason')
    .fill('Onboarding follow-up');
  await detail.getByRole('button', { name: 'Extend trial' }).click();
  await expect(page.getByText('Trial extended', { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: 'Suspend access' }).click();
  await detail.getByRole('button', { name: 'Confirm suspension' }).click();
  await expect(
    page.getByText('Business suspended', { exact: true }),
  ).toBeVisible();
  await detail.getByRole('button', { name: 'Resume access' }).click();
  await expect(
    page.getByText('Business resumed', { exact: true }),
  ).toBeVisible();
  await detail.getByRole('button', { name: 'Activity', exact: true }).click();
  await expect(detail.getByText(/Onboarding follow-up/)).toBeVisible();
  await expect(
    detail.getByText('Business access resumed to TRIAL.'),
  ).toBeVisible();
});

test('plan requests are review-only and manual invoices are pending until verified', async ({
  page,
}) => {
  await admin(page);
  await page.getByRole('tab', { name: /Plan requests/ }).click();
  const request = page
    .getByRole('row')
    .filter({ hasText: 'BlueSky Residences' });
  await request.getByRole('button', { name: 'Approve request' }).click();
  await expect(request).toContainText('Approved');
  await page.getByRole('tab', { name: 'Subscribers' }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'BlueSky Residences' }),
  ).toContainText('Free trial');
  await page.getByRole('tab', { name: /Invoices/ }).click();
  await page.getByRole('button', { name: 'Create invoice' }).click();
  const create = page.getByRole('dialog', { name: 'Create manual invoice' });
  await create.getByLabel('Business').selectOption('6');
  await create.getByLabel('Invoice plan').selectOption('Starter');
  await create.getByRole('button', { name: 'Create invoice' }).click();
  await expect(
    page.getByText('Invoice created', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Sunset Living' }),
  ).toContainText('Pending');
});

test('explicit platform demo is accessible from login and does not load tenant APIs', async ({
  page,
}) => {
  const tenantCalls: string[] = [];
  page.on('request', (r) => {
    if (/\/api\/(properties|tenants|notifications|crm)/.test(r.url()))
      tenantCalls.push(r.url());
  });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Explore platform demo' }).click();
  await expect(
    page.getByRole('heading', { name: 'Super admin', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Demo platform · local preview')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Platform admin' }),
  ).toBeVisible();
  await expect(page.getByLabel('Filter by property')).toHaveCount(0);
  expect(
    tenantCalls.filter(
      (x) =>
        x.includes('/api/tenants') ||
        x.includes('/api/notifications') ||
        x.includes('/api/crm'),
    ),
  ).toEqual([]);
});

test('platform console is usable on mobile without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await admin(page);
  await expect(
    page.getByRole('heading', { name: 'Super admin', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Paid subscribers/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole('tab', { name: 'Subscribers' }).click();
  await expect(
    page.getByPlaceholder('Search businesses, owners or email...'),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('owner preview sidebar opens the dedicated platform demo role', async ({
  page,
}) => {
  await admin(page);
  await expect(page.getByText('Demo workspace · local preview')).toBeVisible();
  await page.getByRole('link', { name: 'Platform admin' }).click();
  await expect(page.getByText('Demo platform · local preview')).toBeVisible();
  await expect(page.getByLabel('Filter by property')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
});

test('plan prices and entitlements can be edited and persist in demo', async ({
  page,
}) => {
  await admin(page);
  await page.getByRole('tab', { name: 'Plans', exact: true }).click();
  const starter = page.getByRole('row').filter({ hasText: 'Starter' });
  await starter.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Starter plan' });
  await edit.getByLabel('Monthly price (INR)').fill('1099');
  await edit.getByLabel('Storage (MB)').fill('2048');
  await edit.getByLabel('Reporting included').check();
  await edit.getByRole('button', { name: 'Save plan' }).click();
  await expect(page.getByText('Plan updated', { exact: true })).toBeVisible();
  await expect(starter).toContainText('₹1,099');
  await starter.getByRole('button', { name: 'Edit' }).click();
  await expect(edit.getByLabel('Storage (MB)')).toHaveValue('2048');
  await expect(edit.getByLabel('Reporting included')).toBeChecked();
});

test('connected owner cannot enter platform admin without super-admin role', async ({
  page,
}) => {
  const adminCalls: string[] = [];
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/admin/')) adminCalls.push(url);
    if (url.endsWith('/auth/me'))
      return route.fulfill({
        json: {
          id: 1,
          name: 'Connected Owner',
          email: 'owner@example.com',
          role: 'OWNER',
          businessId: 1,
          businessName: 'Connected Business',
          verified: true,
        },
      });
    return route.fulfill({ json: [] });
  });
  await page.goto('/admin');
  await expect(page.getByText('Platform admin access required')).toBeVisible();
  expect(adminCalls).toEqual([]);
});
