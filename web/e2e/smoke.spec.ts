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
  await expect(page.getByRole('heading',{name:'Privacy notice'})).toBeVisible();
  await page.getByRole('link',{name:'Return to the application'}).click();
  await expect(page.getByText('Your contract portfolio')).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading',{name:'Terms of service'})).toBeVisible();
});

test('unknown routes render the custom not-found page', async ({ page }) => {
  await page.goto('/route-that-does-not-exist');
  await expect(page.getByText('This page is not available.')).toBeVisible();
});
