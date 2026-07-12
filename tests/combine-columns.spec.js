import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Combine & Anonymize Feature - Combine Columns', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');
    });

    test('should show combine & anonymize button after uploading CSV', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await expect(page.getByRole('button', { name: /Combine & Anonymize/i })).toBeVisible();
    });

    test('should open combine & anonymize panel when button is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();

        await expect(page.getByText('Merge columns and protect sensitive data before downloading')).toBeVisible();
    });

    test('should show combine columns section in combine & anonymize panel', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
        await expect(modal).toBeVisible();

        await expect(modal.getByText('Combine Columns')).toBeVisible();
        await expect(modal.getByRole('button', { name: /Add Rule/i })).toBeVisible();
    });

    test('should add combine rule and show preview in combine & anonymize panel', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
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

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();
        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();
        await ruleContainer.locator('input[type="text"]').fill('combined_info');

        await expect(modal.getByText(/1 combine rule.*applied/i)).toBeVisible();
    });

    test('should download CSV with combined columns from combine & anonymize panel', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
        await expect(modal).toBeVisible();

        await modal.getByRole('button', { name: /Add Rule/i }).click();

        const ruleContainer = modal.locator('.border.rounded-xl.p-3.space-y-3').first();
        await ruleContainer.getByRole('button', { name: 'name', exact: true }).click();
        await ruleContainer.getByRole('button', { name: 'category', exact: true }).click();
        await ruleContainer.locator('input[type="text"]').fill('combined_info');

        const downloadPromise = page.waitForEvent('download');
        await modal.getByRole('button', { name: 'Download CSV' }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toBe('guests_anonymized.csv');

        const downloadPath = await download.path();
        if (downloadPath) {
            const content = fs.readFileSync(downloadPath, 'utf-8');
            expect(content).toContain('combined_info');
        }
    });

    test('should close combine & anonymize panel when cancel is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();

        await expect(page.getByText('Merge columns and protect sensitive data before downloading')).toBeVisible();

        await page.getByRole('button', { name: 'Cancel' }).click();

        await expect(page.getByText('Merge columns and protect sensitive data before downloading')).not.toBeVisible();
    });

    test('should allow custom delimiter for combined columns', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Combine & Anonymize/i }).click();
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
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
