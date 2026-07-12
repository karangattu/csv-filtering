import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Combine & Download Feature', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');
    });

    test('should show combine & download button after uploading CSV', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await expect(page.getByRole('button', { name: /Combine & Download/i })).toBeVisible();
    });

    test('should open download options modal when button is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();

        await expect(page.getByText('Merge columns with a delimiter before downloading')).toBeVisible();
    });

    test('should show combine columns section in download options modal', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Download/i });
        await expect(modal).toBeVisible();

        await expect(modal.getByText('Combine Columns')).toBeVisible();
        await expect(modal.getByRole('button', { name: /Add Rule/i })).toBeVisible();
    });

    test('should add combine rule and show preview in download options modal', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Download/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();

        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();

        await ruleContainer.locator('input[type="text"]').fill('combined_info');

        await expect(modal.getByText('combined_info', { exact: true })).toBeVisible();
        await expect(modal.getByText('combined', { exact: true }).first()).toBeVisible();
    });

    test('should show status text when combine rule is added', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Download/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();
        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();
        await ruleContainer.locator('input[type="text"]').fill('combined_info');

        await expect(modal.getByText(/1 combine rule will be applied/i)).toBeVisible();
    });

    test('should download CSV with combined columns from download options modal', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Download/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();
        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();
        await ruleContainer.locator('input[type="text"]').fill('combined_info');

        const downloadPromise = page.waitForEvent('download');
        await modal.getByRole('button', { name: 'Download Combined CSV' }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toBe('filtered_data.csv');

        const downloadPath = await download.path();
        if (downloadPath) {
            const content = fs.readFileSync(downloadPath, 'utf-8');
            expect(content).toContain('combined_info');
        }
    });

    test('should close download options modal when cancel is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();

        await expect(page.getByText('Merge columns with a delimiter before downloading')).toBeVisible();

        await page.getByRole('button', { name: 'Cancel' }).click();

        await expect(page.getByText('Merge columns with a delimiter before downloading')).not.toBeVisible();
    });

    test('should allow custom delimiter for combined columns', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Download/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();
        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();

        const delimiterSelect = ruleContainer.locator('select').first();
        await delimiterSelect.selectOption('__custom__');

        const customInput = ruleContainer.locator('input[type="text"]').first();
        await customInput.fill(' - ');

        const outputInput = ruleContainer.locator('input[type="text"]').last();
        await outputInput.fill('custom_combined');

        await expect(modal.getByText('custom_combined', { exact: true })).toBeVisible();
    });
});
