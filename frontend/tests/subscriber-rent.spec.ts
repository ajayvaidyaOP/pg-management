import { test, expect } from '@playwright/test';

test('subscribers are directly visible in the platform sidebar and owner dashboard is separate', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Good morning/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Rent reminders', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Subscribers', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Super admin', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Subscribers', exact: true })).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('row').filter({ hasText: 'Urban Nest Living' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Filter by property')).toHaveCount(0);
});

test('owner can add and edit more than 20 beds with room and individual rents', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('staywise-demo-plans', JSON.stringify([{name:'Starter',monthlyPrice:999,annualPrice:9590,propertyLimit:1,bedLimit:50,staffLimit:2},{name:'Growth',monthlyPrice:2499,annualPrice:23990,propertyLimit:1,bedLimit:250,staffLimit:10},{name:'Business',monthlyPrice:4999,annualPrice:47990,propertyLimit:1,bedLimit:1000,staffLimit:30},{name:'Enterprise',monthlyPrice:9999,annualPrice:95990,propertyLimit:1,bedLimit:2147483647,staffLimit:2147483647}])));
  await page.goto('/rooms');
  await page.getByRole('button', { name: 'Add room', exact: true }).click();
  let dialog=page.getByRole('dialog', { name: 'Add room' });
  await dialog.getByLabel('Room number').fill('901');
  await dialog.getByLabel('Property').selectOption('1');
  await dialog.getByLabel('Floor').fill('4');
  await dialog.getByLabel('Bed capacity').fill('30');
  await dialog.getByLabel('Category').selectOption('Dormitory');
  await dialog.getByLabel('Monthly rent (INR)').fill('12345.67');
  await dialog.getByRole('button', { name: 'Add room', exact: true }).click();
  const room=page.locator('.room-card').filter({ hasText:'Room 901' });
  await expect(room).toContainText('30 beds');
  await expect(room.getByRole('button', { name: /Bed AD/ })).toBeVisible();
  await room.getByRole('button', { name: 'Edit room 901' }).click();
  dialog=page.getByRole('dialog', { name: 'Edit room 901' });
  await dialog.getByLabel('Bed capacity').fill('32');
  await dialog.getByLabel('Monthly rent (INR)').fill('13000');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(room).toContainText('32 beds');
  await expect(room.getByRole('button', { name: /Bed AF/ })).toBeVisible();
  await room.getByRole('button', { name: /Bed A Available/ }).click();
  dialog=page.getByRole('dialog', { name: 'Manage bed A' });
  await dialog.getByLabel('Individual monthly rent (INR)').fill('14000');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(room.getByRole('button', { name: /^Bed A / })).toContainText('₹14,000');
});

test('rent dues, automatic demo reminders and received-rent approval stay in sync', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.goto('/rent-reminders');
  await expect(page.getByRole('heading', { name: 'Rent reminders', exact: true })).toBeVisible();
  await expect(page.getByText('Demo mode · no real messages are sent')).toBeVisible();
  const rohan=page.getByRole('row').filter({ hasText:'Rohan Mehta' }).first();
  await expect(rohan).toContainText('₹7,500');
  await expect(rohan).toContainText('Demo simulated');
  await page.getByRole('button', { name: 'Run reminders now' }).click();
  await expect(page.getByRole('status').filter({ hasText:'0 simulated' })).toBeVisible();
  await expect(page.locator('.rent-history tbody tr').filter({hasText:'Rohan Mehta'})).toHaveCount(1);
  await rohan.getByRole('button', { name:'Approve rent' }).click();
  const dialog=page.getByRole('dialog', { name:'Approve rent · Rohan Mehta' });
  await dialog.getByLabel('Received amount (INR)').fill('3000');
  await dialog.getByLabel('Payment reference').fill('QA-RENT-ROHAN');
  await dialog.getByRole('button', { name:'Confirm received rent' }).click();
  await expect(page.getByRole('status').filter({hasText:'Rent approved'})).toBeVisible();
  await expect(page.locator('.rent-table').getByRole('row').filter({hasText:'Rohan Mehta'})).toContainText('₹4,500');
  await page.goto('/invoices');
  await expect(page.getByRole('row').filter({hasText:'INV-2026-003'})).toContainText('Partially Paid');
  await page.goto('/rent-reminders');
  await page.locator('.rent-table').getByRole('row').filter({hasText:'Rohan Mehta'}).getByRole('button',{name:'Approve rent'}).click();
  const rest=page.getByRole('dialog',{name:'Approve rent · Rohan Mehta'});
  await expect(rest.getByLabel('Received amount (INR)')).toHaveValue('4500');
  await rest.getByLabel('Payment reference').fill('QA-RENT-REST');
  await rest.getByRole('button',{name:'Confirm received rent'}).click();
  await expect(page.getByRole('status').filter({hasText:'Rent approved'})).toBeVisible();
  await page.getByRole('button',{name:'Paid',exact:true}).click();
  await expect(page.locator('.rent-table').getByRole('row').filter({hasText:'Rohan Mehta'}).first()).toContainText('Paid');
  await page.goto('/payments');
  await expect(page.getByRole('row').filter({hasText:'Rohan Mehta'}).filter({hasText:'Paid'}).first()).toBeVisible();
  await page.goto('/invoices');
  await expect(page.getByRole('row').filter({hasText:'INV-2026-003'})).toContainText('Paid');
});

test('rent automation settings and property scope are enforced', async ({ page }) => {
  await page.goto('/rent-reminders');
  await page.getByLabel('Filter by property').selectOption('1');
  await expect(page.getByRole('row').filter({hasText:'Priya Singh'}).first()).toBeVisible();
  await expect(page.getByRole('row').filter({hasText:'Rohan Mehta'})).toHaveCount(0);
  await page.getByRole('button',{name:'Reminder settings'}).click();
  await page.getByLabel('Monthly billing day').fill('15');
  await page.getByLabel('Send days before due').fill('2');
  await page.getByLabel('Enable automatic tenant email reminders').uncheck();
  await page.getByRole('button',{name:'Save settings'}).click();
  await expect(page.getByRole('button',{name:'Run reminders now'})).toBeDisabled();
  await expect(page.getByText('Off',{exact:true})).toBeVisible();
});

test('tenant profile opens explicit received-rent approval', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.goto('/tenants?tenant=3');
  const profile=page.getByRole('dialog',{name:'Tenant profile'});
  await expect(profile).toContainText('Rohan Mehta');
  await profile.getByRole('button',{name:'Approve rent',exact:true}).click();
  const approval=page.getByRole('dialog',{name:'Approve rent · Rohan Mehta'});
  await expect(approval).toBeVisible();
  await expect(approval).toContainText('Confirm only money received');
  await expect(approval.getByLabel('Received amount (INR)')).toHaveValue('7500');
});

test('new subscriber has an empty owner workspace and appears in platform subscribers', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button',{name:'Explore platform demo'}).click();
  await page.getByRole('tab',{name:'Subscribers',exact:true}).click();
  await page.getByRole('button',{name:'Add subscriber',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Add subscriber'});
  await dialog.getByLabel('Business name').fill('New Subscriber PG');
  await dialog.getByLabel('Owner name').fill('New Owner');
  await dialog.getByLabel('Login email (User ID)').fill('new-owner@example.com');
  await dialog.getByLabel('Temporary password').fill('Subscriber123!');
  await dialog.getByRole('button',{name:'Create subscriber'}).click();
  await expect(dialog).not.toBeVisible();
  await page.locator('.profile-button').click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByLabel('Email address').fill('new-owner@example.com');
  await page.getByLabel('Password',{exact:true}).fill('Subscriber123!');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:/Good morning, New/})).toBeVisible();
  await page.goto('/onboarding');
  await expect(page.getByRole('heading',{name:'Tell us about your business'})).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading',{name:/Good morning, New/})).toBeVisible();
  await expect(page.getByRole('row').filter({hasText:'Aarav Sharma'})).toHaveCount(0);
  await page.getByRole('link',{name:'Subscribers',exact:true}).click();
  await expect(page.getByRole('row').filter({hasText:'New Subscriber PG'})).toContainText('New Owner');
  await expect(page.getByRole('button',{name:/Paid subscribers/})).toContainText('3');
});


test('payment detail opens approval for its linked tenant and cycle', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await page.goto('/payments');
  await page.locator('.module-table').getByRole('row').filter({hasText:'Rohan Mehta'}).click();
  await page.getByRole('dialog',{name:'Rohan Mehta'}).getByRole('button',{name:'Approve rent'}).click();
  const approval=page.getByRole('dialog',{name:'Approve rent · Rohan Mehta'});
  await expect(approval).toBeVisible();
  await expect(approval.getByLabel('Received amount (INR)')).toHaveValue('7500');
  await approval.getByRole('button',{name:'Confirm received rent'}).click();
  await expect(page.getByRole('status').filter({hasText:'Rent approved'})).toBeVisible();
  await page.goto('/payments');
  await expect(page.locator('.module-table').getByRole('row').filter({hasText:'Rohan Mehta'})).toContainText('Paid');
});
