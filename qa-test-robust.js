import { chromium } from 'playwright';
import fs from 'fs';

async function runQATest() {
  // Set the browser path to the local installation
  process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.HOME + '/Library/Caches/ms-playwright';
  
  const browser = await chromium.launch({ 
    headless: false,
    executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1178/chrome-mac/Chromium.app/Contents/MacOS/Chromium'
  });
  
  const context = await browser.newContext();
  const page = await context.newPage();
  
  const screenshots = [];
  const results = [];
  
  try {
    console.log('Starting QA Test...');
    
    // Create screenshots directory
    if (!fs.existsSync('screenshots')) {
      fs.mkdirSync('screenshots');
    }
    
    // 1. Login
    console.log('1. Navigating to login page...');
    await page.goto('http://localhost:3000/login');
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'screenshots/01-login-page.png', fullPage: true });
    screenshots.push('01-login-page.png');
    
    // Fill login form
    await page.fill('input[type="email"]', 'daunte.dev@gmail.com');
    await page.fill('input[type="password"]', 'Qawsedrf1234!');
    await page.click('button[type="submit"]');
    
    // Wait for redirect to dashboard
    await page.waitForURL('**/dashboard**', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: 'screenshots/02-dashboard-after-login.png', fullPage: true });
    screenshots.push('02-dashboard-after-login.png');
    results.push('Login: SUCCESS - Redirected to dashboard');
    
    // 2. Dashboard - Launch Plaid Link
    console.log('2. Testing Plaid Link button...');
    const plaidButton = page.locator('button:has-text("Launch Plaid Link")');
    if (await plaidButton.isVisible()) {
      await plaidButton.click();
      await page.waitForTimeout(5000); // Wait 5 seconds for modal
      
      // Check if modal appeared
      const modal = page.locator('[data-testid="plaid-link-modal"], iframe[src*="plaid"], .plaid-link-modal');
      const modalVisible = await modal.isVisible().catch(() => false);
      
      if (modalVisible) {
        results.push('Plaid Link: SUCCESS - Modal appeared');
      } else {
        results.push('Plaid Link: FAILED - Modal did not appear within 5 seconds');
      }
    } else {
      results.push('Plaid Link: FAILED - Button not found');
    }
    
    await page.screenshot({ path: 'screenshots/03-dashboard-plaid-test.png', fullPage: true });
    screenshots.push('03-dashboard-plaid-test.png');
    
    // 3. Recommendations
    console.log('3. Testing Recommendations page...');
    await page.goto('http://localhost:3000/dashboard/recommendations');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(5000);
    
    const loadingText = page.locator('text=Loading recommendations');
    const hasLoading = await loadingText.isVisible().catch(() => false);
    const hasContent = await page.locator('[data-testid="recommendation"], .recommendation-item').count() > 0;
    
    if (hasLoading) {
      results.push('Recommendations: STUCK - Still showing loading state');
    } else if (hasContent) {
      results.push('Recommendations: SUCCESS - Content loaded');
    } else {
      results.push('Recommendations: EMPTY - No content or loading state');
    }
    
    await page.screenshot({ path: 'screenshots/04-recommendations.png', fullPage: true });
    screenshots.push('04-recommendations.png');
    
    // 4. Signals
    console.log('4. Testing Signals page...');
    await page.goto('http://localhost:3000/dashboard/signals');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    const signalsContent = await page.locator('[data-testid="signal"], .signal-item').count();
    const emptyState = await page.locator('text=No signals, text=Empty').isVisible().catch(() => false);
    
    if (signalsContent > 0) {
      results.push('Signals: SUCCESS - Signals displayed');
    } else if (emptyState) {
      results.push('Signals: EMPTY - Empty state shown');
    } else {
      results.push('Signals: UNKNOWN - No clear state detected');
    }
    
    await page.screenshot({ path: 'screenshots/05-signals.png', fullPage: true });
    screenshots.push('05-signals.png');
    
    // 5. Accounts
    console.log('5. Testing Accounts page...');
    await page.goto('http://localhost:3000/dashboard/accounts');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    // Check if form exists first
    const accountForm = page.locator('form, [data-testid="account-form"]');
    const formExists = await accountForm.isVisible().catch(() => false);
    
    if (formExists) {
      try {
        // Try to find form elements with multiple selectors
        const typeSelect = page.locator('select[name="type"], select[name="accountType"], select').first();
        const nameInput = page.locator('input[name="name"], input[name="accountName"], input[placeholder*="name" i]').first();
        const balanceInput = page.locator('input[name="balance"], input[name="amount"], input[placeholder*="balance" i], input[placeholder*="amount" i]').first();
        const currencySelect = page.locator('select[name="currency"], select[name="currencyCode"]').first();
        const submitButton = page.locator('button[type="submit"], button:has-text("Add"), button:has-text("Create")').first();
        
        // Check if elements exist
        const typeExists = await typeSelect.isVisible().catch(() => false);
        const nameExists = await nameInput.isVisible().catch(() => false);
        const balanceExists = await balanceInput.isVisible().catch(() => false);
        
        if (typeExists && nameExists && balanceExists) {
          // Add checking account
          await typeSelect.selectOption('checking');
          await nameInput.fill('Checking Account');
          await balanceInput.fill('8500');
          if (await currencySelect.isVisible().catch(() => false)) {
            await currencySelect.selectOption('USD');
          }
          await submitButton.click();
          await page.waitForTimeout(3000);
          
          // Add savings account
          await typeSelect.selectOption('savings');
          await nameInput.fill('Savings Account');
          await balanceInput.fill('12000');
          if (await currencySelect.isVisible().catch(() => false)) {
            await currencySelect.selectOption('USD');
          }
          await submitButton.click();
          await page.waitForTimeout(3000);
          
          results.push('Accounts: SUCCESS - Form submissions attempted');
        } else {
          results.push('Accounts: FAILED - Form elements not found');
        }
      } catch (error) {
        results.push(`Accounts: ERROR - ${error.message}`);
      }
    } else {
      results.push('Accounts: FAILED - No form found');
    }
    
    await page.screenshot({ path: 'screenshots/06-accounts.png', fullPage: true });
    screenshots.push('06-accounts.png');
    
    // 6. Transactions
    console.log('6. Testing Transactions page...');
    await page.goto('http://localhost:3000/dashboard/transactions');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    const is404 = await page.locator('text=404, text=Not Found').isVisible().catch(() => false);
    const hasTransactionContent = await page.locator('[data-testid="transaction"], .transaction-item, table').count() > 0;
    
    if (is404) {
      results.push('Transactions: 404 - Page not found');
    } else if (hasTransactionContent) {
      results.push('Transactions: SUCCESS - Content loaded');
    } else {
      results.push('Transactions: EMPTY - No content found');
    }
    
    await page.screenshot({ path: 'screenshots/07-transactions.png', fullPage: true });
    screenshots.push('07-transactions.png');
    
    // 7. Recurring
    console.log('7. Testing Recurring page...');
    await page.goto('http://localhost:3000/dashboard/recurring');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    const recurringForm = page.locator('form, [data-testid="recurring-form"]');
    const recurringFormExists = await recurringForm.isVisible().catch(() => false);
    
    if (recurringFormExists) {
      try {
        const typeSelect = page.locator('select[name="type"], select[name="itemType"], select').first();
        const nameInput = page.locator('input[name="name"], input[name="itemName"], input[placeholder*="name" i]').first();
        const amountInput = page.locator('input[name="amount"], input[name="value"], input[placeholder*="amount" i]').first();
        const cadenceSelect = page.locator('select[name="cadence"], select[name="frequency"]').first();
        const submitButton = page.locator('button[type="submit"], button:has-text("Add"), button:has-text("Create")').first();
        
        const typeExists = await typeSelect.isVisible().catch(() => false);
        const nameExists = await nameInput.isVisible().catch(() => false);
        const amountExists = await amountInput.isVisible().catch(() => false);
        
        if (typeExists && nameExists && amountExists) {
          // Add rent expense
          await typeSelect.selectOption('expense');
          await nameInput.fill('Rent');
          await amountInput.fill('2200');
          if (await cadenceSelect.isVisible().catch(() => false)) {
            await cadenceSelect.selectOption('monthly');
          }
          await submitButton.click();
          await page.waitForTimeout(3000);
          
          // Add salary income
          await typeSelect.selectOption('income');
          await nameInput.fill('Salary');
          await amountInput.fill('6000');
          if (await cadenceSelect.isVisible().catch(() => false)) {
            await cadenceSelect.selectOption('monthly');
          }
          await submitButton.click();
          await page.waitForTimeout(3000);
          
          results.push('Recurring: SUCCESS - Form submissions attempted');
        } else {
          results.push('Recurring: FAILED - Form elements not found');
        }
      } catch (error) {
        results.push(`Recurring: ERROR - ${error.message}`);
      }
    } else {
      results.push('Recurring: FAILED - No form found');
    }
    
    await page.screenshot({ path: 'screenshots/08-recurring.png', fullPage: true });
    screenshots.push('08-recurring.png');
    
    // 8. Assets
    console.log('8. Testing Assets page...');
    await page.goto('http://localhost:3000/dashboard/assets');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    const assetsForm = page.locator('form, [data-testid="asset-form"]');
    const assetsFormExists = await assetsForm.isVisible().catch(() => false);
    
    if (assetsFormExists) {
      try {
        const nameInput = page.locator('input[name="name"], input[name="assetName"], input[placeholder*="name" i]').first();
        const valueInput = page.locator('input[name="value"], input[name="amount"], input[placeholder*="value" i], input[placeholder*="amount" i]').first();
        const submitButton = page.locator('button[type="submit"], button:has-text("Add"), button:has-text("Create")').first();
        
        const nameExists = await nameInput.isVisible().catch(() => false);
        const valueExists = await valueInput.isVisible().catch(() => false);
        
        if (nameExists && valueExists) {
          // Add home asset
          await nameInput.fill('Home');
          await valueInput.fill('450000');
          await submitButton.click();
          await page.waitForTimeout(2000);
          
          // Add car asset
          await nameInput.fill('Car');
          await valueInput.fill('18000');
          await submitButton.click();
          await page.waitForTimeout(2000);
          
          results.push('Assets: SUCCESS - Form submissions attempted');
        } else {
          results.push('Assets: FAILED - Form elements not found');
        }
      } catch (error) {
        results.push(`Assets: ERROR - ${error.message}`);
      }
    } else {
      results.push('Assets: FAILED - No form found');
    }
    
    await page.screenshot({ path: 'screenshots/09-assets.png', fullPage: true });
    screenshots.push('09-assets.png');
    
    // 9. Debts
    console.log('9. Testing Debts page...');
    await page.goto('http://localhost:3000/dashboard/debts');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    const debtsForm = page.locator('form, [data-testid="debt-form"]');
    const debtsFormExists = await debtsForm.isVisible().catch(() => false);
    
    if (debtsFormExists) {
      try {
        const nameInput = page.locator('input[name="name"], input[name="debtName"], input[placeholder*="name" i]').first();
        const balanceInput = page.locator('input[name="balance"], input[name="amount"], input[placeholder*="balance" i]').first();
        const rateInput = page.locator('input[name="interestRate"], input[name="rate"], input[placeholder*="rate" i]').first();
        const submitButton = page.locator('button[type="submit"], button:has-text("Add"), button:has-text("Create")').first();
        
        const nameExists = await nameInput.isVisible().catch(() => false);
        const balanceExists = await balanceInput.isVisible().catch(() => false);
        const rateExists = await rateInput.isVisible().catch(() => false);
        
        if (nameExists && balanceExists && rateExists) {
          // Add mortgage
          await nameInput.fill('Mortgage');
          await balanceInput.fill('350000');
          await rateInput.fill('6.5');
          await submitButton.click();
          await page.waitForTimeout(2000);
          
          // Add credit card
          await nameInput.fill('Credit Card');
          await balanceInput.fill('6000');
          await rateInput.fill('20');
          await submitButton.click();
          await page.waitForTimeout(2000);
          
          results.push('Debts: SUCCESS - Form submissions attempted');
        } else {
          results.push('Debts: FAILED - Form elements not found');
        }
      } catch (error) {
        results.push(`Debts: ERROR - ${error.message}`);
      }
    } else {
      results.push('Debts: FAILED - No form found');
    }
    
    await page.screenshot({ path: 'screenshots/10-debts.png', fullPage: true });
    screenshots.push('10-debts.png');
    
    // 10. Strategy
    console.log('10. Testing Strategy page...');
    await page.goto('http://localhost:3000/dashboard/strategy');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(10000); // Wait up to 10 seconds
    
    const isTimeout = await page.locator('text=Loading, text=timeout').isVisible().catch(() => false);
    const hasStrategyContent = await page.locator('[data-testid="strategy"], .strategy-section, .accordion').count() > 0;
    
    if (isTimeout) {
      results.push('Strategy: TIMEOUT - Page failed to load within 10 seconds');
    } else if (hasStrategyContent) {
      // Try to expand accordions
      const accordions = page.locator('[data-testid="accordion"], .accordion, details');
      const accordionCount = await accordions.count();
      for (let i = 0; i < accordionCount; i++) {
        await accordions.nth(i).click();
        await page.waitForTimeout(500);
      }
      results.push('Strategy: SUCCESS - Content loaded and accordions expanded');
    } else {
      results.push('Strategy: EMPTY - No content found');
    }
    
    await page.screenshot({ path: 'screenshots/11-strategy.png', fullPage: true });
    screenshots.push('11-strategy.png');
    
  } catch (error) {
    console.error('Error during QA test:', error);
    results.push(`ERROR: ${error.message}`);
  } finally {
    await browser.close();
    
    // Create results summary
    const summary = {
      timestamp: new Date().toISOString(),
      screenshots: screenshots,
      results: results
    };
    
    fs.writeFileSync('qa-results.json', JSON.stringify(summary, null, 2));
    console.log('\n=== QA TEST SUMMARY ===');
    results.forEach(result => console.log(result));
    console.log(`\nScreenshots saved: ${screenshots.join(', ')}`);
    console.log('Full results saved to qa-results.json');
  }
}

runQATest().catch(console.error);
