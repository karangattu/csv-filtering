import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(60000);

test.describe('Multi-Format Export Feature', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        const csvPath = path.resolve('guests.csv');
        if (!fs.existsSync(csvPath)) {
            fs.writeFileSync(
                csvPath,
                'id,name,email,category\n1,Tom,tom@example.com,VIP\n2,Jane,jane@example.com,Standard'
            );
        }
        await page.locator('input[type="file"]').setInputFiles(csvPath);
        await page.waitForSelector('table');
    });

    test('should download CSV using primary button', async ({ page }) => {
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: /^Download CSV$/i }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toContain('.csv');
    });

    test('should open export options menu and show all supported formats', async ({ page }) => {
        await page.getByRole('button', { name: /Export options/i }).click();

        await expect(page.getByText('CSV File (.csv)')).toBeVisible();
        await expect(page.getByText('Excel Workbook (.xlsx)')).toBeVisible();
        await expect(page.getByText('JSON Array (.json)')).toBeVisible();
        await expect(page.getByText('Markdown Table (.md)')).toBeVisible();
    });

    test('should export JSON format', async ({ page }) => {
        await page.getByRole('button', { name: /Export options/i }).click();

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('menuitem', { name: /JSON Array/i }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toContain('.json');
    });

    test('should export Markdown format', async ({ page }) => {
        await page.getByRole('button', { name: /Export options/i }).click();

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('menuitem', { name: /Markdown Table/i }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toContain('.md');
    });

    test('should export Excel (.xlsx) format', async ({ page }) => {
        await page.getByRole('button', { name: /Export options/i }).click();

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('menuitem', { name: /Excel Workbook/i }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toContain('.xlsx');
    });
});
