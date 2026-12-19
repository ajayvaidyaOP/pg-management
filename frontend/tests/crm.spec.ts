import { test, expect } from '@playwright/test';

test('CRM lead, follow-up, booking, conversion, payment and checkout work end to end', async ({
  page,
}) => {
  await page.goto('/enquiries');
  await expect(
    page.getByRole('heading', { name: 'Enquiries', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add enquiry' });
  await form.getByLabel('Full name').fill('Test CRM Resident');
  await form.getByLabel('Mobile number').fill('+91 98765 99999');
  await form.getByLabel('Property').selectOption('2');
  await form.getByLabel('Budget (INR)').fill('8000');
  await form.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Test CRM Resident/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Test CRM Resident/ }).click();
  const detail = page.getByRole('dialog', { name: 'Test CRM Resident' });
  await expect(detail.getByRole('link', { name: 'Open WhatsApp' })).toHaveAttribute('href', 'https://wa.me/919876599999');
  await detail
    .getByLabel('Activity note')
    .fill('Called and confirmed the move-in date.');
  await detail.getByRole('button', { name: 'Log activity' }).click();
  await expect(
    detail.getByText('Called and confirmed the move-in date.'),
  ).toBeVisible();
  await detail.getByRole('button', { name: 'Follow-ups', exact: true }).click();
  await detail.getByLabel('Next follow-up').fill('2030-01-10T10:00');
  await detail.getByLabel('Reminder note').fill('Confirm documents');
  await detail.getByRole('button', { name: 'Schedule follow-up' }).click();
  await expect(detail.getByText('Confirm documents')).toBeVisible();
  await detail.getByRole('button', { name: 'Book a bed' }).click();
  const booking = page.getByRole('dialog', {
    name: 'Book a bed for Test CRM Resident',
  });
  await booking.getByLabel('Available bed').selectOption({ index: 1 });
  await booking.getByLabel('Booking amount (INR)').fill('3000');
  await booking.getByRole('button', { name: 'Reserve bed' }).click();
  await expect(page.getByText('Bed reserved', { exact: true })).toBeVisible();
  await page.goto('/bookings');
  const row = page.getByRole('row').filter({ hasText: 'Test CRM Resident' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Convert & check in' }).click();
  const convert = page.getByRole('dialog', {
    name: 'Check in Test CRM Resident',
  });
  await convert.getByLabel('Monthly rent (INR)').fill('8000');
  await convert.getByLabel('Security deposit (INR)').fill('16000');
  await convert.getByRole('button', { name: 'Convert & check in' }).click();
  await expect(
    page.getByText('Tenant checked in', { exact: true }),
  ).toBeVisible();
  await page.goto('/tenants?search=Test%20CRM%20Resident');
  await page.getByText('Test CRM Resident', { exact: true }).click();
  const profile = page.getByRole('dialog', { name: 'Tenant profile' });
  await expect(profile.getByText('₹16,000', { exact: true })).toBeVisible();
  await profile.getByRole('button', { name: 'Activity', exact: true }).click();
  await expect(
    profile.getByText('Called and confirmed the move-in date.'),
  ).toBeVisible();
  await profile.getByRole('button', { name: 'Bookings', exact: true }).click();
  await expect(profile.getByText('Converted', { exact: true })).toBeVisible();
  await profile.getByRole('button', { name: 'Record payment' }).click();
  const payment = page.getByRole('dialog', {
    name: 'Record payment · Test CRM Resident',
  });
  await payment.getByLabel('Amount (INR)').fill('8000');
  await payment.getByRole('button', { name: 'Record payment' }).click();
  await expect(
    page.getByText('Payment recorded', { exact: true }),
  ).toBeVisible();
  await profile.getByRole('button', { name: 'Payments', exact: true }).click();
  await expect(profile.getByText('₹8,000', { exact: true })).toBeVisible();
  await profile.getByRole('button', { name: 'Check out', exact: true }).click();
  const checkout = page.getByRole('dialog', {
    name: 'Check out Test CRM Resident',
  });
  await checkout.getByLabel('Deductions (INR)').fill('1000');
  await checkout.getByRole('button', { name: 'Confirm checkout' }).click();
  await expect(
    page.getByText('Tenant checked out', { exact: true }),
  ).toBeVisible();
});

test('subscription checkout clearly labels demo and updates the plan', async ({
  page,
}) => {
  await page.goto('/subscription');
  await expect(
    page.getByRole('heading', { name: 'Subscription', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Choose Business' }).click();
  const checkout = page.getByRole('dialog', { name: 'Manage Business plan' });
  await expect(
    checkout.getByText('Demo checkout · no money will be charged.'),
  ).toBeVisible();
  await checkout.getByRole('button', { name: 'Activate demo plan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Your current plan: Business' }),
  ).toBeVisible();
  await expect(page.getByText('No money was charged.')).toBeVisible();
});

test('team invitation and permission controls work in demo', async ({
  page,
}) => {
  await page.goto('/users');
  await expect(
    page.getByRole('heading', { name: 'Users & permissions' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Invite team member' }).click();
  const invite = page.getByRole('dialog', { name: 'Invite team member' });
  await invite.getByLabel('Full name').fill('Test Receptionist');
  await invite.getByLabel('Email').fill('reception@example.com');
  await invite.getByLabel('Role').selectOption('RECEPTIONIST');
  await invite.getByLabel('Urban Nest – Hinjewadi').check();
  await invite.getByRole('button', { name: 'Create invitation' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Invitation created' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Email is not configured. Share this invitation link manually.',
    ),
  ).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Invitation created' })
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();
  const member = page.getByRole('row').filter({ hasText: 'Test Receptionist' });
  await expect(member).toBeVisible();
  await member.getByRole('button', { name: 'Edit', exact: true }).click();
  const access = page.getByRole('dialog', { name: 'Edit team access' });
  await access.getByLabel('Urban Nest – Hinjewadi').uncheck();
  await access.getByLabel('Urban Nest – Wakad').check();
  await access.getByRole('button', { name: 'Save access' }).click();
  await expect(member).toContainText('Urban Nest – Wakad');
  await member.getByRole('button', { name: 'Resend', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Invitation created' }),
  ).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Invitation created' })
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();
  await page.getByRole('button', { name: 'Permissions', exact: true }).click();
  await expect(page.getByLabel('enquiries VIEW')).toBeVisible();
});

test('direct tenant allocation and connected stay view work', async ({
  page,
}) => {
  await page.goto('/tenants');
  await page.getByRole('button', { name: 'Add tenant', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add tenant' });
  await form.getByLabel('Full name').fill('Direct Resident');
  await form.getByLabel('Mobile number').fill('+91 98765 99998');
  await form.getByLabel('Property').selectOption('2');
  await form.getByLabel('Available bed').selectOption({ index: 1 });
  await form.getByRole('button', { name: 'Add tenant', exact: true }).click();
  await expect(
    page.getByText('Direct Resident', { exact: true }),
  ).toBeVisible();
  await page.goto('/check-in-out');
  await expect(
    page.getByRole('heading', { name: 'Check-in / Check-out' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Checked In', exact: true }).click();
  await expect(
    page.getByRole('row').filter({ hasText: 'Direct Resident' }),
  ).toBeVisible();
});

test('platform admin preview shows businesses and plan controls', async ({
  page,
}) => {
  await page.goto('/admin');
  await expect(
    page.getByRole('heading', { name: 'Super admin', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Demo admin preview · Changes are stored only in this browser. Production admin access requires the SUPER_ADMIN role.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: 'Urban Nest Living' }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Plans', exact: true }).click();
  await expect(page.getByText('Starter', { exact: true })).toBeVisible();
});

test('seeded checkout releases its physical bed and appears in immutable audit logs', async ({
  page,
}) => {
  await page.goto('/tenants?search=Aarav');
  await page.getByText('Aarav Sharma', { exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Tenant profile' })
    .getByRole('button', { name: 'Check out' })
    .click();
  const checkout = page.getByRole('dialog', { name: 'Check out Aarav Sharma' });
  await checkout.getByLabel('Checkout date').fill('2026-12-15');
  await checkout.getByLabel('Deductions (INR)').fill('1000');
  await checkout.getByRole('button', { name: 'Confirm checkout' }).click();
  await expect(page.getByText('The bed has been released.')).toBeVisible();
  await page.goto('/rooms');
  await page.getByLabel('Filter by property').selectOption('1');
  await page.getByPlaceholder('Search room number...').fill('101');
  const room = page.locator('article').filter({ hasText: 'Room 101' });
  await expect(room.getByRole('button', { name: /Bed A/ })).toContainText(
    'Available',
  );
  await page.goto('/audit');
  await expect(
    page.getByRole('heading', { name: 'Audit logs', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Aarav Sharma checked in to Hinjewadi', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Checked out Aarav Sharma', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add activity' })).toHaveCount(
    0,
  );
  await page.getByLabel('Filter by property').selectOption('1');
  await expect(
    page.getByText('Checked out Aarav Sharma', { exact: true }),
  ).toBeVisible();
});

test('financial references are global and category and method edits persist', async ({
  page,
}) => {
  await page.goto('/payments');
  await page.getByRole('button', { name: 'Add payment', exact: true }).click();
  let form = page.getByRole('dialog', { name: 'Add payment' });
  await form.getByLabel('Name / title').fill('Duplicate reference');
  await form.getByLabel('Amount (INR)').fill('100');
  await form.getByLabel('Payment reference').fill('INV-2026-001');
  await form.getByRole('button', { name: 'Add payment', exact: true }).click();
  await expect(
    page.getByText('This payment reference already exists.'),
  ).toBeVisible();
  await page
    .getByRole('status')
    .filter({ hasText: 'This payment reference already exists.' })
    .getByRole('button', { name: 'Dismiss notification' })
    .click();
  await form.getByLabel('Payment reference').fill('QA-REF-1');
  await form.getByRole('button', { name: 'Add payment', exact: true }).click();
  await expect(
    page.getByText('Duplicate reference', { exact: true }),
  ).toBeVisible();
  await page.goto('/deposits');
  await page.getByRole('button', { name: 'Add deposit', exact: true }).click();
  form = page.getByRole('dialog', { name: 'Add deposit' });
  await form.getByLabel('Name / title').fill('Cross-module reference');
  await form.getByLabel('Deposit amount (INR)').fill('100');
  await form.getByLabel('Payment reference').fill('QA-REF-1');
  await form.getByRole('button', { name: 'Add deposit', exact: true }).click();
  await expect(
    page.getByText('This payment reference already exists.'),
  ).toBeVisible();
  await form.getByRole('button', { name: 'Cancel' }).click();
  await page.goto('/payments');
  await page
    .getByRole('button', { name: 'Edit Aarav Sharma', exact: true })
    .click();
  form = page.getByRole('dialog', { name: 'Edit payment' });
  await form.getByLabel('Category').selectOption('Other');
  await form.getByLabel('Method', { exact: true }).selectOption('Cash');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await page
    .getByRole('button', { name: 'Edit Aarav Sharma', exact: true })
    .click();
  form = page.getByRole('dialog', { name: 'Edit payment' });
  await expect(form.getByLabel('Category')).toHaveValue('Other');
  await expect(form.getByLabel('Method', { exact: true })).toHaveValue('Cash');
  await expect(form.getByLabel('Payment reference')).toHaveValue(
    'INV-2026-001',
  );
});

test('deactivated invitations can be reissued without accepting the old token', async ({
  page,
}) => {
  await page.goto('/users');
  await page.getByRole('button', { name: 'Invite team member' }).click();
  const invite = page.getByRole('dialog', { name: 'Invite team member' });
  await invite.getByLabel('Full name').fill('Lifecycle Staff');
  await invite.getByLabel('Email').fill('lifecycle@example.com');
  await invite.getByLabel('Urban Nest – Hinjewadi').check();
  await invite.getByRole('button', { name: 'Create invitation' }).click();
  let modal = page.getByRole('dialog', { name: 'Invitation created' });
  const oldUrl = await modal.getByLabel('Invitation link').inputValue();
  await modal
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();
  const member = page.getByRole('row').filter({ hasText: 'Lifecycle Staff' });
  await member.getByRole('button', { name: 'Deactivate' }).click();
  await expect(member).toContainText('Inactive');
  await expect(member.getByRole('button', { name: 'Reactivate' })).toHaveCount(
    0,
  );
  await member.getByRole('button', { name: 'Resend' }).click();
  modal = page.getByRole('dialog', { name: 'Invitation created' });
  const newUrl = await modal.getByLabel('Invitation link').inputValue();
  expect(newUrl).not.toBe(oldUrl);
  await page.goto(oldUrl);
  await page.getByLabel('Password', { exact: true }).fill('Password@123');
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(page.getByText('Invalid or expired invitation.')).toBeVisible();
  await page.goto(newUrl);
  await page.getByLabel('Password', { exact: true }).fill('Password@123');
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    page.getByRole('heading', { name: /Good morning/ }),
  ).toBeVisible();
  await expect(
    page.getByText('Lifecycle Staff', { exact: true }),
  ).toBeVisible();
});

test('subscription downgrades are blocked when current usage exceeds capacity', async ({
  page,
}) => {
  await page.goto('/subscription');
  await page.getByRole('button', { name: 'Choose Starter' }).click();
  await expect(
    page.getByText(
      'Your current usage exceeds this plan. Reduce usage or choose a higher plan.',
    ),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page
    .getByRole('status')
    .filter({ hasText: 'Your current usage exceeds this plan.' })
    .getByRole('button', { name: 'Dismiss notification' })
    .click();
  await page.goto('/admin');
  const business = page
    .getByRole('row')
    .filter({ hasText: 'Urban Nest Living' });
  await business.getByRole('button', { name: 'Manage' }).click();
  const form = page.getByRole('dialog', { name: 'Manage Urban Nest Living' });
  await form.getByLabel('Plan').selectOption('Starter');
  await form.getByRole('button', { name: 'Activate plan' }).click();
  await expect(
    page.getByText(
      'Your current usage exceeds this plan. Reduce usage or choose a higher plan.',
    ),
  ).toBeVisible();
  await expect(form).toBeVisible();
  await expect(business).toContainText('Growth');
});

test('seeded confirmed booking converts the existing reserved tenant without duplication', async ({
  page,
}) => {
  await page.goto('/bookings');
  const row = page.getByRole('row').filter({ hasText: 'Sneha Kulkarni' });
  await row.getByRole('button', { name: 'Convert & check in' }).click();
  const form = page.getByRole('dialog', { name: 'Check in Sneha Kulkarni' });
  await form.getByLabel('Joining date').fill('2026-12-20');
  await form.getByRole('button', { name: 'Convert & check in' }).click();
  await expect(
    page.getByText('Tenant checked in', { exact: true }),
  ).toBeVisible();
  await page.goto('/tenants?search=Sneha');
  await expect(
    page.getByRole('row').filter({ hasText: 'Sneha Kulkarni' }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('row').filter({ hasText: 'Sneha Kulkarni' }),
  ).toContainText('Active');
});

test('CRM overview, owner and property filters, and header reminders are connected', async ({
  page,
}) => {
  await page.goto('/enquiries');
  await page.getByRole('button', { name: 'Overview', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Pipeline funnel' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Lead sources' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Team workload' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recent activity' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Pipeline', exact: true }).click();
  await page.getByLabel('Filter by source').selectOption('Website');
  await expect(page.getByRole('button', { name: /Isha Kapoor/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Kunal Verma/ })).toHaveCount(
    0,
  );
  await page.getByLabel('Filter by owner').selectOption('1');
  await expect(page.getByRole('button', { name: /Isha Kapoor/ })).toBeVisible();
  await page.getByLabel('Filter by source').selectOption('All');
  await page.getByLabel('Filter by owner').selectOption('All');
  await page.getByLabel('Filter by property').selectOption('2');
  await expect(page.getByRole('button', { name: /Kunal Verma/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Isha Kapoor/ })).toHaveCount(
    0,
  );
  await page
    .getByRole('button', { name: 'Notifications', exact: true })
    .click();
  await page.getByRole('button', { name: /CRM follow-ups/ }).click();
  await expect(
    page.locator('.crm-reminder').filter({ hasText: 'Kunal Verma' }),
  ).toBeVisible();
  await expect(
    page.locator('.crm-reminder').filter({ hasText: 'Isha Kapoor' }),
  ).toHaveCount(0);
});

test('CRM follow-ups can be rescheduled, completed and cancelled with history', async ({
  page,
}) => {
  await page.goto('/enquiries?view=followups');
  let row = page.locator('.crm-reminder').filter({ hasText: 'Kunal Verma' });
  await row.getByRole('button', { name: 'Reschedule' }).click();
  const editor = page.getByRole('dialog', { name: 'Reschedule follow-up' });
  await editor.getByLabel('Next follow-up').fill('2030-02-01T10:00');
  await editor.getByLabel('Reminder note').fill('Rescheduled callback');
  await editor.getByRole('button', { name: 'Save reminder' }).click();
  await expect(
    page.getByText('Follow-up rescheduled', { exact: true }),
  ).toBeVisible();
  row = page.locator('.crm-reminder').filter({ hasText: 'Kunal Verma' });
  await expect(row).toContainText('Rescheduled callback');
  await row.getByRole('button', { name: 'Done' }).click();
  await expect(row).toHaveCount(0);
  await page.goto('/enquiries?lead=1');
  const detail = page.getByRole('dialog', { name: 'Kunal Verma' });
  await detail.getByRole('button', { name: 'Follow-ups', exact: true }).click();
  await expect(detail.getByText('Rescheduled callback')).toBeVisible();
  await expect(detail.getByText('DONE', { exact: true })).toBeVisible();
  await detail.getByLabel('Next follow-up').fill('2030-02-02T10:00');
  await detail.getByLabel('Reminder note').fill('Cancel me');
  await detail.getByRole('button', { name: 'Schedule follow-up' }).click();
  await expect(detail.getByText('Cancel me')).toBeVisible();
  await detail
    .getByRole('button', { name: 'Cancel follow-up for Kunal Verma' })
    .click();
  await expect(detail.getByText('CANCELLED', { exact: true })).toBeVisible();
});

test('lost enquiries require a reason and cancel pending reminders', async ({
  page,
}) => {
  await page.goto('/enquiries?lead=1');
  const detail = page.getByRole('dialog', { name: 'Kunal Verma' });
  await detail.getByLabel('Pipeline stage').selectOption('Lost');
  await expect(
    detail.getByRole('button', { name: 'Update stage' }),
  ).toBeDisabled();
  await detail.getByLabel('Lost reason').fill('Chose another property');
  await detail.getByRole('button', { name: 'Update stage' }).click();
  await expect(
    detail.locator('.lead-detail-top').getByText('Lost', { exact: true }),
  ).toBeVisible();
  await expect(detail.locator('.crm-lost-note')).toContainText(
    'Chose another property',
  );
  await detail.getByRole('button', { name: 'Follow-ups', exact: true }).click();
  await expect(detail.getByText('CANCELLED', { exact: true })).toBeVisible();
  await expect(
    detail.getByRole('button', { name: 'Schedule follow-up' }),
  ).toHaveCount(0);
  await detail
    .getByRole('button', { name: 'Close', exact: true })
    .last()
    .click();
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByLabel('Filter by stage').selectOption('Lost');
  await expect(
    page.getByRole('row').filter({ hasText: 'Kunal Verma' }),
  ).toContainText('Lost');
});

test('booking cancellation releases the bed and returns the enquiry to Interested', async ({
  page,
}) => {
  await page.goto('/enquiries');
  await page.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add enquiry' });
  await form.getByLabel('Full name').fill('Cancelled CRM Resident');
  await form.getByLabel('Mobile number').fill('+91 98765 99997');
  await form.getByLabel('Property').selectOption('2');
  await form.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  await page.getByRole('button', { name: /Cancelled CRM Resident/ }).click();
  await page
    .getByRole('dialog', { name: 'Cancelled CRM Resident' })
    .getByRole('button', { name: 'Book a bed' })
    .click();
  const booking = page.getByRole('dialog', {
    name: 'Book a bed for Cancelled CRM Resident',
  });
  await booking.getByLabel('Available bed').selectOption({ index: 1 });
  const label = await booking
    .getByLabel('Available bed')
    .locator('option:checked')
    .innerText();
  const room = label.match(/Room (\d+)/)?.[1];
  const bed = label.match(/Bed ([A-Z])/)?.[1];
  await booking.getByRole('button', { name: 'Reserve bed' }).click();
  await expect(page.getByText('Bed reserved', { exact: true })).toBeVisible();
  await page.goto('/bookings');
  const row = page
    .getByRole('row')
    .filter({ hasText: 'Cancelled CRM Resident' });
  await row.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Cancel booking?' })
    .getByRole('button', { name: 'Cancel booking', exact: true })
    .click();
  await expect(row).toContainText('Cancelled');
  await row.getByRole('button', { name: 'Cancelled CRM Resident' }).click();
  const detail = page.getByRole('dialog', { name: 'Cancelled CRM Resident' });
  await expect(
    detail.locator('.lead-detail-top').getByText('Interested', { exact: true }),
  ).toBeVisible();
  await detail.getByRole('button', { name: 'Bookings', exact: true }).click();
  await expect(detail.getByText('Cancelled', { exact: true })).toBeVisible();
  await page.goto('/rooms');
  await page.getByLabel('Filter by property').selectOption('2');
  await page.getByPlaceholder('Search room number...').fill(room!);
  const roomCard = page.locator('article').filter({ hasText: `Room ${room}` });
  await expect(
    roomCard.getByRole('button', { name: new RegExp(`Bed ${bed}`) }),
  ).toContainText('Available');
});

test('CRM pipeline supports drag and drop without bypassing booking workflow', async ({
  page,
}) => {
  await page.goto('/enquiries');
  const card = page.getByRole('button', { name: /Neha Shah/ });
  const visited = page.locator('.crm-column').nth(3);
  await card.dragTo(visited);
  await expect(
    visited.getByRole('button', { name: /Neha Shah/ }),
  ).toBeVisible();
  await expect(page.getByText('Stage updated', { exact: true })).toBeVisible();
  await visited.getByRole('button', { name: /Neha Shah/ }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Neha Shah' })
      .getByLabel('Pipeline stage'),
  ).toHaveValue('Visited');
});

test('CRM rejects duplicate normalized phone numbers and preserves the existing enquiry', async ({
  page,
}) => {
  await page.goto('/enquiries');
  await page.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Add enquiry' });
  await form.getByLabel('Full name').fill('Duplicate Kunal');
  await form.getByLabel('Mobile number').fill('9822212345');
  await form.getByLabel('Property').selectOption('2');
  await form.getByRole('button', { name: 'Add enquiry', exact: true }).click();
  await expect(
    page.getByText(/An enquiry already exists for this mobile number/),
  ).toBeVisible();
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: /Kunal Verma/ })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Duplicate Kunal/ }),
  ).toHaveCount(0);
});
