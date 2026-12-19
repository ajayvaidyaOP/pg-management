import { expect, test } from '@playwright/test';

const overview = { businesses:0,propertySubscriptions:0,active:0,paidSubscribers:0,activePaid:0,trials:0,expired:0,pastDue:0,suspended:0,cancelled:0,pendingInvoices:0,pendingAmount:0,collected:0,mrr:0,arr:0,trialsExpiring:0,requests:0,newBusinesses:0 };
const plan = { name:'Growth',monthlyPrice:2499,annualPrice:23990,propertyLimit:1,bedLimit:250,staffLimit:10 };

test('platform overview exposes creation and rejects reserved demo accounts', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('button',{name:'Add subscriber',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Add subscriber'});
  await form.getByLabel('Business name').fill('Reserved Account');
  await form.getByLabel('Owner name').fill('Reserved Owner');
  await form.getByLabel(/Login email/).fill('admin@kirayabook.example');
  await form.getByLabel(/Temporary password/).fill('Reserved123!');
  await form.getByRole('button',{name:'Create subscriber'}).click();
  await expect(form.getByRole('alert')).toContainText('already exists');
  await expect(form).toBeVisible();
});

test('connected creation remains successful if a later list refresh fails and credentials can log in', async ({ page }) => {
  const admin={id:9,name:'Platform Admin',email:'admin@kirayabook.example',role:'SUPER_ADMIN',businessId:null,businessName:'Platform',verified:true};
  const owner={id:10,name:'Connected Owner',email:'connected@example.com',role:'OWNER',businessId:42,businessName:'Connected PG',verified:true};
  let created=false; let payload: Record<string,unknown> | undefined; let login: Record<string,unknown> | undefined;
  await page.route('**/api/**',async route=>{
    const request=route.request(); const path=new URL(request.url()).pathname;
    if(path==='/api/auth/me') return route.fulfill({json:admin});
    if(path==='/api/auth/csrf') return route.fulfill({json:{token:'test-token'}});
    if(path==='/api/auth/login') { login=request.postDataJSON(); return route.fulfill({json:owner}); }
    if(path==='/api/auth/logout') return route.fulfill({json:{message:'Signed out'}});
    if(path==='/api/admin/overview') return route.fulfill({json:overview});
    if(path==='/api/admin/businesses') return created ? route.fulfill({status:500,json:{message:'Temporary list failure'}}) : route.fulfill({json:[]});
    if(path==='/api/admin/plans') return route.fulfill({json:[plan]});
    if(path==='/api/admin/subscribers' && request.method()==='POST') { created=true; payload=request.postDataJSON(); return route.fulfill({json:{id:42,businessId:42,ownerId:10,name:'Connected PG',ownerName:'Connected Owner',email:'connected@example.com',ownerEmail:'connected@example.com',plan:'Growth',cycle:'MONTHLY',propertySlots:1,status:'TRIAL',message:'Subscriber created.'}}); }
    if(path==='/api/dashboard') return route.fulfill({json:{properties:0,rooms:0,beds:0,occupied:0,available:0,occupancy:0,revenue:0,pending:0,expenses:0,income:0,collected:0,expected:0,revenueTrend:[],occupancyTrend:[],collection:[],expenseCategories:[],recentTenants:[],transactions:[],activities:[],complaints:0,renewals:0,checkIns:0,checkOuts:0}});
    return route.fulfill({json:[]});
  });
  await page.goto('/admin');
  await page.getByRole('button',{name:'Add subscriber',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Add subscriber'});
  await form.getByLabel('Business name').fill('Connected PG');
  await form.getByLabel('Owner name').fill('Connected Owner');
  await form.getByLabel(/Login email/).fill('connected@example.com');
  await form.getByLabel(/Temporary password/).fill('Connected123!');
  await form.getByRole('button',{name:'Create subscriber'}).click();
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('status').filter({hasText:'Subscriber created'}).first()).toBeVisible();
  await expect(page.getByRole('region',{name:'Subscriber credentials'})).toContainText('connected@example.com');
  await expect(page.getByRole('region',{name:'Subscriber credentials'}).getByLabel('Created subscriber password')).toHaveValue('Connected123!');
  expect(payload).toMatchObject({email:'connected@example.com',password:'Connected123!',propertySlots:1,trialDays:14});
  await page.locator('.profile-button').click(); await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByLabel('Email address').fill('connected@example.com'); await page.getByLabel('Password',{exact:true}).fill('Connected123!'); await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:/Good morning, Connected/})).toBeVisible();
  expect(login).toEqual({email:'connected@example.com',password:'Connected123!'});
});

test('owner preview switches to super admin, generated credentials survive reload and reject duplicates', async ({ page }) => {
  await page.goto('/admin');
  await page.evaluate(() => { Object.defineProperty(window.crypto,'subtle',{configurable:true,value:undefined}); Object.defineProperty(window.crypto,'randomUUID',{configurable:true,value:undefined}); });
  await expect(page.getByRole('heading',{name:'Super admin',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Add subscriber',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Add subscriber'});
  await expect(page.locator('.profile-button')).toContainText('Platform Demo');
  await form.getByLabel('Business name').fill('Reload PG');
  await form.getByLabel('Owner name').fill('Reload Owner');
  await form.getByLabel(/Login email/).fill('reload@example.com');
  await form.getByRole('button',{name:'Generate password'}).click();
  const password=await form.getByLabel(/Temporary password/).inputValue();
  expect(password).toHaveLength(16);
  await form.getByRole('button',{name:'Create subscriber'}).click();
  await expect(form).toHaveCount(0);
  const credentials=page.getByRole('region',{name:'Subscriber credentials'});
  await expect(credentials).toContainText('reload@example.com');
  await credentials.getByRole('button',{name:'Show password'}).click();
  await expect(credentials.getByLabel('Created subscriber password')).toHaveValue(password);
  await page.reload();
  await expect(page.getByRole('heading',{name:'Super admin',exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'Subscribers',exact:true}).click();
  await expect(page.getByRole('row').filter({hasText:'Reload PG'})).toBeVisible();
  await page.getByRole('button',{name:'Add subscriber',exact:true}).click();
  const duplicate=page.getByRole('dialog',{name:'Add subscriber'});
  await duplicate.getByLabel('Business name').fill('Duplicate PG');
  await duplicate.getByLabel('Owner name').fill('Duplicate Owner');
  await duplicate.getByLabel(/Login email/).fill('RELOAD@example.com');
  await duplicate.getByLabel(/Temporary password/).fill('Duplicate123!');
  await duplicate.getByRole('button',{name:'Create subscriber'}).click();
  await expect(duplicate.getByRole('alert')).toContainText('already exists');
  await duplicate.getByRole('button',{name:'Cancel'}).click();
  await page.locator('.profile-button').click(); await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByLabel('Email address').fill('reload@example.com'); await page.getByLabel('Password',{exact:true}).fill(password); await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:/Good morning, Reload/})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:/Good morning, Reload/})).toBeVisible();
  await expect(page.getByRole('row').filter({hasText:'Aarav Sharma'})).toHaveCount(0);
});
