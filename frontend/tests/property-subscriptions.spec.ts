import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
const signOut=async(page:Page)=>{await page.locator('.profile-button').click();await page.getByRole('button',{name:'Sign out'}).click();await expect(page.getByRole('heading',{name:'Welcome back.'})).toBeVisible();};
const login=async(page:Page,email:string,password:string)=>{await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();};
const add=async(page:Page,name:string,code:string)=>{await page.getByRole('button',{name:'Add property',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Add a new property'});await dialog.getByLabel('Property name').fill(name);await dialog.getByLabel('Unique property code').fill(code);await dialog.getByLabel('Address').fill('Pune Road');await dialog.getByLabel('PIN code').fill('411057');await dialog.getByRole('button',{name:'Add property',exact:true}).click();};

test('super admin provisions owner credentials and two properties require two slots',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/admin?tab=subscribers');
 await expect(page.getByRole('heading',{name:'Super admin',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add subscriber'}).click();
 const form=page.getByRole('dialog',{name:'Add subscriber'});
 await form.getByLabel('Business name').fill('QA Client PG');await form.getByLabel('Owner name').fill('QA Owner');await form.getByLabel(/Login email/).fill('client@example.com');await form.getByLabel(/Temporary password/).fill('Client@12345');await form.getByLabel(/Property subscriptions/).fill('2');await form.getByRole('button',{name:'Create subscriber'}).click();
 await expect(page.getByRole('status').filter({hasText:'Subscriber created'})).toBeVisible();
 await expect(page.getByRole('row').filter({hasText:'QA Client PG'})).toContainText('2 property subscriptions');await expect(page.getByText(/19 property subscriptions across 8 businesses/)).toBeVisible();
 await signOut(page);await login(page,'client@example.com','Client@12345');
 await expect(page.getByRole('heading',{name:/Good morning, QA/})).toBeVisible();await expect(page.getByText('Aarav Sharma',{exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:'Properties',exact:true}).click();await expect(page.getByText('No properties found')).toBeVisible();
 await add(page,'Client One','QA-01');await expect(page.getByRole('heading',{name:'Client One'})).toBeVisible();
 await add(page,'Client Two','QA-02');await expect(page.getByRole('heading',{name:'Client Two'})).toBeVisible();
 await add(page,'Client Three','QA-03');await expect(page.getByRole('dialog').getByText(/property subscription limit has been reached/i)).toBeVisible();
 await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('link',{name:'Subscription',exact:true}).click();await expect(page.getByText('2 property subscriptions · 2 in use')).toBeVisible();
 await page.getByRole('button',{name:'Add property subscriptions',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Continue to checkout'}).click();await expect(page.getByRole('dialog')).toContainText('₹7,497');await page.getByRole('button',{name:'Activate demo plan'}).click();await expect(page.getByText('3 property subscriptions · 2 in use')).toBeVisible();
 await page.goto('/properties');await add(page,'Client Three','QA-03');await expect(page.getByRole('heading',{name:'Client Three'})).toBeVisible();
 await signOut(page);await page.getByRole('button',{name:'Explore platform demo'}).click();await page.getByRole('tab',{name:'Subscribers',exact:true}).click();const row=page.getByRole('row').filter({hasText:'QA Client PG'});await expect(row).toContainText('3 property subscriptions');await row.getByRole('button',{name:'Manage',exact:true}).click();const manage=page.getByRole('dialog',{name:'Manage QA Client PG'});await manage.getByLabel(/New owner password/).fill('Changed@12345');await manage.getByRole('button',{name:'Reset owner password'}).click();await expect(page.getByRole('status').filter({hasText:'Owner password reset'})).toBeVisible();await manage.getByRole('button',{name:'Close',exact:true}).last().click();await signOut(page);await login(page,'client@example.com','Client@12345');await expect(page.getByText(/Invalid email or password/)).toBeVisible();await login(page,'client@example.com','Changed@12345');await expect(page.getByRole('heading',{name:/Good morning, QA/})).toBeVisible();await page.getByRole('link',{name:'Properties',exact:true}).click();await expect(page.getByRole('heading',{name:'Client Three'})).toBeVisible();await expect(page.getByRole('heading',{name:'Urban Nest – Hinjewadi'})).toHaveCount(0);
});

test('Ajay sample has four subscriptions for four properties and 240 beds',async({page})=>{
 await page.goto('/subscription');await expect(page.getByText('4 property subscriptions · 4 in use')).toBeVisible();await expect(page.getByText('Beds (total): 240 / 1000')).toBeVisible();await expect(page.getByText('Trial active',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Manage plan',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('₹9,996');await expect(page.getByRole('dialog')).toContainText('4');
});

test('public registration is disabled and directs clients to the platform administrator',async({page})=>{
 await page.goto('/register');await expect(page.getByText('Accounts are created by KirayaBook.')).toBeVisible();await expect(page.getByRole('button',{name:'Create account'})).toHaveCount(0);await expect(page.getByText(/Public registration is disabled/)).toBeVisible();await page.getByRole('button',{name:'Back to sign in'}).click();await expect(page.getByRole('heading',{name:'Welcome back.'})).toBeVisible();
});

test('paid add-ons preserve expiry and display exact proration',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
 await page.goto('/admin?tab=subscribers');
 await page.getByRole('button',{name:'Add subscriber'}).click();const form=page.getByRole('dialog',{name:'Add subscriber'});
 await form.getByLabel('Business name').fill('Paid Client PG');await form.getByLabel('Owner name').fill('Paid Owner');await form.getByLabel(/Login email/).fill('paid@example.com');await form.getByLabel(/Temporary password/).fill('Paid@12345');await form.getByLabel(/Property subscriptions/).fill('2');await form.getByRole('button',{name:'Create subscriber'}).click();await expect(form).not.toBeVisible();
 await signOut(page);await login(page,'paid@example.com','Paid@12345');await page.getByRole('link',{name:'Subscription',exact:true}).click();
 await page.getByRole('button',{name:'Manage plan',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('₹4,998');await page.getByRole('button',{name:'Activate demo plan'}).click();await expect(page.getByText('Demo plan activated',{exact:true})).toBeVisible();await expect(page.getByText('2 property subscriptions · 0 in use')).toBeVisible();
 await page.clock.setFixedTime(new Date('2026-12-30T10:00:00Z'));await page.getByRole('button',{name:'Add property subscriptions',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('₹1,249.50');await page.getByRole('dialog').getByRole('button',{name:'Continue to checkout'}).click();await expect(page.getByRole('dialog')).toContainText('₹1,249.50');await page.getByRole('button',{name:'Activate demo plan'}).click();await expect(page.getByText('3 property subscriptions · 0 in use')).toBeVisible();await expect(page.getByText(/Active until 14 Jan 2027/)).toBeVisible();await expect(page.getByRole('row').filter({hasText:'₹1,249.50'})).toContainText('1 add-on');
});

test('archiving frees a property slot but preserves historical property access',async({page})=>{
 await page.goto('/properties');await page.getByRole('button',{name:'Actions for Urban Nest – Hinjewadi'}).click();await page.getByRole('button',{name:'Archive property',exact:true}).click();await page.getByRole('dialog',{name:'Archive property?'}).getByRole('button',{name:'Archive property',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Property archived'})).toBeVisible();await page.getByRole('button',{name:/^Archived/}).click();await expect(page.getByRole('heading',{name:'Urban Nest – Hinjewadi'})).toBeVisible();await page.getByRole('link',{name:'Subscription',exact:true}).click();await expect(page.getByText('4 property subscriptions · 3 in use')).toBeVisible();await page.goto('/properties');await add(page,'Replacement Property','QA-REPLACE');await expect(page.getByRole('heading',{name:'Replacement Property'})).toBeVisible();await expect(page.getByRole('heading',{name:'Urban Nest – Hinjewadi'})).toBeVisible();
});

test('legacy invoices cannot renew multiple property slots for a single price',async({page})=>{
 await page.goto('/admin?tab=subscribers');const row=page.getByRole('row').filter({hasText:'BlueSky Residences'});await row.getByRole('button',{name:'Manage',exact:true}).click();const manage=page.getByRole('dialog',{name:'Manage BlueSky Residences'});await manage.getByLabel(/Property subscriptions/).fill('2');await manage.getByRole('button',{name:'Activate plan'}).click();await expect(page.getByRole('status').filter({hasText:'Access granted'})).toBeVisible();await manage.getByRole('button',{name:'Billing',exact:true}).click();await manage.getByRole('button',{name:'Mark paid'}).click();const paid=page.getByRole('dialog',{name:'Mark PG-1004 paid'});await paid.getByLabel('Payment reference').fill('LEGACY-QA');await paid.getByRole('button',{name:'Confirm payment'}).click();await expect(page.getByRole('status').filter({hasText:'historical invoice predates per-property billing'})).toBeVisible();await expect(paid).toBeVisible();await paid.getByRole('button',{name:'Close',exact:true}).last().click();await expect(manage.getByText('Pending',{exact:true})).toBeVisible();
});
