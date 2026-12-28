import { test, expect } from '@playwright/test';

test('sign in, create a contract and navigate to legal pages', async ({ page }) => {
  let records: Array<{id:string;title:string;counterparty:string;status:string;updatedAt:string}> = [];
  await page.route('**/api/v1/auth/login', route => route.fulfill({json:{accessToken:'test-access',refreshToken:'test-refresh',user:{id:'user-1',fullName:'Test Reviewer',email:'reviewer@example.test'}}}));
  await page.route('**/api/v1/contracts', async route => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      records = [{id:'contract-1',title:body.title,counterparty:body.counterparty,status:'DRAFT',updatedAt:new Date().toISOString()}];
      return route.fulfill({json:records[0]});
    }
    return route.fulfill({json:records});
  });
  await page.goto('/');
  await page.getByLabel('Email address').fill('reviewer@example.test');
  await page.getByLabel('Password').fill('correct-test-password');
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page.getByText('Your contract portfolio')).toBeVisible();
  await page.getByLabel('Contract title').fill('Supplier Services Agreement');
  await page.getByLabel('Counterparty').fill('Northwind Supplies');
  await page.getByRole('button',{name:'Create contract'}).click();
  await expect(page.getByText('Supplier Services Agreement')).toBeVisible();
  await page.getByRole('link',{name:'Privacy'}).click();
  await expect(page.getByRole('heading',{name:'Privacy policy'})).toBeVisible();
  await page.getByRole('link',{name:'Return to the application'}).click();
  await expect(page.getByText('Your contract portfolio')).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading',{name:'Terms of service'})).toBeVisible();
});

test('unknown routes render the custom not-found page', async ({ page }) => {
  await page.goto('/route-that-does-not-exist');
  await expect(page.getByText('This page is not available.')).toBeVisible();
});

test('contract review workspace loads real API-shaped version data', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('clausely-session', JSON.stringify({accessToken:'test-access',refreshToken:'test-refresh',user:{fullName:'Test Reviewer',email:'reviewer@example.test'}})));
  await page.route('**/api/v1/contracts/audit-logs?*', route => route.fulfill({json:[{id:'audit-1',actorUserId:'user-1',action:'CONTRACT_CREATED',entityType:'CONTRACT',entityId:'contract-1',createdAt:'2026-12-28T10:00:00.000Z'}]}));
  await page.route('**/api/v1/contracts/contract-1', route => route.fulfill({json:{id:'contract-1',title:'Supplier Services Agreement',counterparty:'Northwind',status:'READY_FOR_REVIEW',versions:[{id:'version-1',version:1,fileName:'agreement.pdf',processingStatus:'COMPLETED',createdAt:'2026-12-28T10:00:00.000Z'}]}}));
  await page.route('**/api/v1/contracts/contract-1/versions/version-1/clauses?*', route => route.fulfill({json:{clauses:[{id:'clause-1',sequence:1,text:'Payment is due within thirty days.',category:'PAYMENT',reviewStatus:'PENDING'}],processingStatus:'COMPLETED',total:1}}));
  await page.route('**/api/v1/contracts/contract-1/versions/version-1/suggestions', route => route.fulfill({json:[{id:'suggestion-1',sequence:1,category:'PAYMENT',matchedEvidence:'Payment is due',status:'PENDING'}]}));
  await page.route('**/api/v1/contracts/contract-1/versions/version-1/text?*', route => route.fulfill({json:{text:'Payment is due within thirty days.',version:{processingStatus:'COMPLETED'}}}));
  await page.goto('/contracts/contract-1');
  await expect(page.getByRole('heading',{name:'Supplier Services Agreement'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Organization activity'})).toBeVisible();
  await expect(page.getByText('CONTRACT CREATED')).toBeVisible();
  await expect(page.locator('.clause-copy').filter({hasText:'Payment is due within thirty days.'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Accept suggestion'})).toBeVisible();
  await page.route('**/api/v1/contracts/contract-1/versions/upload', route => route.fulfill({json:{id:'version-2',version:2,fileName:'updated.pdf',processingStatus:'PENDING'}}));
  await page.getByLabel('Upload a new PDF version').setInputFiles({name:'updated.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 test')});
  await page.getByRole('button',{name:'Upload document version'}).click();
  await expect(page.getByRole('status')).toContainText('PDF uploaded');
});
