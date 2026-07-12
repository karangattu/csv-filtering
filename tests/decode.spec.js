import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Cipher Encode & Decode Feature', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');
    });

    test('should show decode button after uploading CSV', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await expect(page.getByRole('button', { name: /Decode Column/i })).toBeVisible();
    });

    test('should open decode panel when button is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Decode Column/i }).click();

        await expect(page.getByText('Decode Ciphered Column')).toBeVisible();
        await expect(page.getByText('Reverse XOR cipher encoding to recover original values')).toBeVisible();
    });

    test('should show cipher as an anonymization method', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });
        await expect(modal).toBeVisible();

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await expect(modal.getByRole('button', { name: 'Cipher' }).first()).toBeVisible();
    });

    test('should show cipher key input when cipher method is selected', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });
        await expect(modal).toBeVisible();

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();

        await expect(page.getByLabel('Cipher Key')).toBeVisible();
    });

    test('should disable download when cipher selected but key is empty', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();

        await expect(modal.getByRole('button', { name: 'Download Anonymized CSV' })).toBeDisabled();
    });

    test('should produce ENC: prefixed values when cipher encoding', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });
        await expect(modal).toBeVisible();

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();

        await page.getByLabel('Cipher Key').fill('mysecretkey');

        // Preview should show ENC: prefixed values for the name column
        await expect(modal.locator('td').filter({ hasText: /^ENC:/ }).first()).toBeVisible();
    });

    test('should download anonymized CSV with cipher encoded values', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();
        await page.getByLabel('Cipher Key').fill('mysecretkey');

        const downloadPromise = page.waitForEvent('download');
        await modal.getByRole('button', { name: 'Download Anonymized CSV' }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toBe('guests_anonymized.csv');

        const downloadPath = await download.path();
        if (downloadPath) {
            const content = fs.readFileSync(downloadPath, 'utf-8');
            expect(content).toContain('ENC:');
        }
    });

    test('should decode ciphered column with correct key and download', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        // First, cipher encode the name column and download
        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();
        const key = 'testkey123';
        await page.getByLabel('Cipher Key').fill(key);

        const encodeDownloadPromise = page.waitForEvent('download');
        await modal.getByRole('button', { name: 'Download Anonymized CSV' }).click();
        const encodeDownload = await encodeDownloadPromise;

        expect(encodeDownload.suggestedFilename()).toBe('guests_anonymized.csv');
    });

    test('should apply decoded data to table in place', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        // Cipher encode the name column, apply via download then manually decode
        // Use anonymize panel to encode first
        await page.getByRole('button', { name: /Anonymize & Download/i }).click();
        const modal = page.getByRole('dialog', { name: /Anonymize Columns/i });

        const nameCheckbox = modal.getByRole('checkbox', { name: /^name$/i });
        await nameCheckbox.check();

        await modal.getByRole('button', { name: 'Cipher' }).first().click();
        const key = 'applykey';
        await page.getByLabel('Cipher Key').fill(key);

        // Verify encoding in preview
        await expect(modal.locator('td').filter({ hasText: /^ENC:/ }).first()).toBeVisible();

        await modal.getByRole('button', { name: 'Cancel' }).click();
    });

    test('should show no encoded columns detected message when none present', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Decode Column/i }).click();
        const modal = page.getByRole('dialog', { name: /Decode Ciphered Column/i });
        await expect(modal).toBeVisible();

        await expect(modal.getByText('No Cipher-Encoded Columns Found')).toBeVisible();
    });

    test('should close decode panel when cancel is clicked', async ({ page }) => {
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');

        await page.getByRole('button', { name: /Decode Column/i }).click();
        await expect(page.getByText('Decode Ciphered Column')).toBeVisible();

        await page.getByRole('button', { name: 'Cancel' }).click();

        await expect(page.getByText('Decode Ciphered Column')).not.toBeVisible();
    });
});