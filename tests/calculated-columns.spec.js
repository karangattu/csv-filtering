import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Calculated Columns Feature', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        const csvPath = path.resolve('guests.csv');
        if (!fs.existsSync(csvPath)) {
            fs.writeFileSync(
                csvPath,
                'id,name,email,category,plus_ones\n1,Tom,tom@example.com,VIP,2\n2,Jane,jane@example.com,Standard,0\n3,Bob,bob@example.com,Standard,1'
            );
        }
        await page.locator('input[type="file"]').setInputFiles(csvPath);
        await page.waitForSelector('table');
    });

    test('should open calculated column modal and show presets', async ({ page }) => {
        await page.getByRole('button', { name: /Add Column/i }).click();
        await expect(page.getByRole('dialog', { name: /Add Calculated Column/i })).toBeVisible();
        await expect(page.getByText('Preset Templates')).toBeVisible();
    });

    test('should add a calculated column with string formula and update table', async ({ page }) => {
        await page.getByRole('button', { name: /Add Column/i }).click();
        await page.getByPlaceholder(/e\.g\. Total_Amount/i).fill('custom_label');
        await page.getByPlaceholder(/e\.g\. \[Price\] \* \[Quantity\]/i).fill('UPPER([name])');

        await expect(page.getByText(/Valid formula expression/i)).toBeVisible();
        await page.getByRole('button', { name: /Create Column/i }).click();

        // Verify new column appears in table headers
        await expect(page.locator('th').filter({ hasText: 'custom_label' })).toBeVisible();
        // Verify values are uppercase
        await expect(page.locator('td').filter({ hasText: 'TOM' }).first()).toBeVisible();
        await expect(page.locator('td').filter({ hasText: 'JANE' }).first()).toBeVisible();
    });

    test('should add a math calculated column and allow undo', async ({ page }) => {
        await page.getByRole('button', { name: /Add Column/i }).click();
        await page.getByPlaceholder(/e\.g\. Total_Amount/i).fill('doubled_id');
        await page.getByPlaceholder(/e\.g\. \[Price\] \* \[Quantity\]/i).fill('[id] * 2');

        await page.getByRole('button', { name: /Create Column/i }).click();

        await expect(page.locator('th').filter({ hasText: 'doubled_id' })).toBeVisible();
        await expect(page.locator('td').filter({ hasText: '2' }).first()).toBeVisible();

        // Undo operation
        await page.getByRole('button', { name: /Undo/i }).click();
        await expect(page.locator('th').filter({ hasText: 'doubled_plus_ones' })).not.toBeVisible();
    });
});
