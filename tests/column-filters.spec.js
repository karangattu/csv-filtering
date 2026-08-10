import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Column Header Filter Feature', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        const csvPath = path.resolve('guests.csv');
        if (!fs.existsSync(csvPath)) {
            fs.writeFileSync(
                csvPath,
                'id,name,email,category\n1,Tom,tom@example.com,VIP\n2,Jane,jane@example.com,Standard\n3,Bob,bob@example.com,Standard'
            );
        }
        await page.locator('input[type="file"]').setInputFiles(csvPath);
        await page.waitForSelector('table');
    });

    test('should open column filter dropdown and filter distinct values', async ({ page }) => {
        // Find filter button for category
        const filterBtn = page.getByTestId('column-filter-category');
        await filterBtn.click({ force: true });

        // Verify dropdown opens
        const dialog = page.getByRole('dialog', { name: /Filter column category/i });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText('VIP')).toBeVisible();
        await expect(dialog.getByText('Regular')).toBeVisible();
        await expect(dialog.getByText('Member')).toBeVisible();

        // Uncheck Regular and Member to only leave VIP
        await dialog.locator('label').filter({ hasText: 'Regular' }).locator('input[type="checkbox"]').uncheck();
        await dialog.locator('label').filter({ hasText: 'Member' }).locator('input[type="checkbox"]').uncheck();

        // Click Apply
        await dialog.getByRole('button', { name: /^Apply$/i }).click();

        // Table should only show VIP rows (Tom, Charlie)
        await expect(page.locator('td').filter({ hasText: 'Tom' }).first()).toBeVisible();
        await expect(page.locator('td').filter({ hasText: 'Jane' })).not.toBeVisible();
        await expect(page.locator('td').filter({ hasText: 'Bob' })).not.toBeVisible();

        // Verify filter active indicator banner
        await expect(page.getByText(/1 column filter\(s\) active/i)).toBeVisible();

        // Clear filter
        await page.getByRole('button', { name: /Clear all column filters/i }).click();
        await expect(page.locator('td').filter({ hasText: 'Jane' }).first()).toBeVisible();
    });

    test('should sort ascending and descending from column filter dropdown', async ({ page }) => {
        const filterBtn = page.getByTestId('column-filter-name');
        await filterBtn.click({ force: true });

        // Sort descending Z to A
        await page.getByRole('button', { name: /Sort Descending/i }).click();

        // Verify Tom is first row
        const firstCell = page.locator('tbody tr').first().locator('td').nth(1);
        await expect(firstCell).toHaveText('Tom');
    });
});
