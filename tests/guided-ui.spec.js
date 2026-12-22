import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { openTool } from './helpers';

test.setTimeout(30000);

async function loadSample(page) {
    await page.goto('/csv-filtering/');
    await page.getByRole('button', { name: /sample orders/i }).click();
    await expect(page.getByText('What stands out')).toBeVisible();
}

async function downloadCsv(page) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download CSV' }).click();
    const file = await (await downloadPromise).path();
    return fs.readFileSync(file, 'utf-8').trim().split(/\r?\n/);
}

test.describe('Guided UI', () => {
    test('sample data opens on an overview whose findings lead to rows', async ({ page }) => {
        await loadSample(page);
        await expect(page.getByText('2 duplicate rows found')).toBeVisible();

        await page.getByRole('listitem').filter({ hasText: 'email is blank' }).getByRole('button', { name: 'Show these rows' }).click();
        await expect(page.locator('table')).toBeVisible();
        await expect(page.getByText(/out of 122 rows/)).toBeVisible();

        await page.getByRole('button', { name: 'Clear filters' }).click();
        await expect(page.getByText('122 matches found')).toBeVisible();
    });

    test('clicking a chart bar filters the table', async ({ page }) => {
        await loadSample(page);
        await page.getByRole('button', { name: 'Charts' }).click();
        await page.getByLabel('For each').selectOption('region');
        await page.getByLabel('Show', { exact: true }).selectOption('count');
        await expect(page.getByRole('heading', { name: 'Rows by region' })).toBeVisible();
        await page.locator('.recharts-bar-rectangle').first().click();
        await expect(page.locator('table')).toBeVisible();
        await expect(page.getByLabel('Column to filter')).toHaveValue('region');
        await expect(page.getByText(/out of 122 rows/)).toBeVisible();
    });

    test('download matches the search and survives filter edits', async ({ page }) => {
        await page.goto('/csv-filtering/');
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');
        await page.getByPlaceholder('Search all columns...').fill('Jane');
        await expect(page.locator('tbody tr')).toHaveCount(1);
        const lines = await downloadCsv(page);
        expect(lines).toHaveLength(2);
        expect(lines[1]).toContain('Jane');

        await page.getByRole('button', { name: 'Add condition' }).click();
        await page.getByLabel('Column to filter').selectOption('name');
        // Unfinished condition must not hide everything or drop the search
        await expect(page.getByText('7 matches found')).toBeVisible();
        await expect(page.getByPlaceholder('Search all columns...')).toHaveValue('Jane');
    });

    test('decoding while filtered keeps the hidden rows', async ({ page }) => {
        await page.goto('/csv-filtering/');
        await page.locator('input[type="file"]').setInputFiles(path.resolve('guests.csv'));
        await page.waitForSelector('table');
        await openTool(page, /Combine & Anonymize/i);
        const modal = page.getByRole('dialog', { name: /Combine & Anonymize/i });
        await modal.getByRole('checkbox', { name: /^name$/i }).click();
        await modal.getByRole('button', { name: 'Cipher' }).first().click();
        await page.getByLabel('Cipher Key').fill('k1');
        const downloadPromise = page.waitForEvent('download');
        await modal.getByRole('button', { name: 'Download CSV' }).click();
        const encoded = fs.readFileSync(await (await downloadPromise).path());

        if (await modal.isVisible()) await page.keyboard.press('Escape');
        await expect(modal).toHaveCount(0);
        await page.getByRole('button', { name: 'Add another table' }).click();
        await page.locator('input[type="file"]').setInputFiles({ name: 'enc.csv', mimeType: 'text/csv', buffer: encoded });
        await page.getByRole('button', { name: 'Select table enc' }).click();
        await page.getByRole('button', { name: 'Add condition' }).click();
        await page.getByLabel('Column to filter').selectOption('category');
        await page.locator('select').nth(2).selectOption('VIP');
        await expect(page.getByText(/out of 7 rows/)).toBeVisible();

        await openTool(page, /Decode Column/i);
        const decode = page.getByRole('dialog');
        const columnSelect = decode.locator('select');
        if (await columnSelect.count()) await columnSelect.first().selectOption('name');
        else await decode.getByRole('button', { name: /name/ }).first().click();
        await decode.locator('input').last().fill('k1');
        await decode.getByRole('button', { name: /Apply to Table/i }).click();
        await page.getByRole('button', { name: 'Clear filters' }).click();
        await expect(page.getByText('7 matches found')).toBeVisible();
        await expect(page.locator('td').filter({ hasText: /^Jane$/ })).toBeVisible();
    });

    test('guide takes you to the task', async ({ page }) => {
        await loadSample(page);
        await page.getByRole('button', { name: 'Guide' }).click();
        await page.getByRole('button', { name: /Find specific rows/ }).click();
        await expect(page.getByLabel('Column to filter')).toBeVisible();
    });

    test('tools menu works from the keyboard', async ({ page }) => {
        await loadSample(page);
        await page.getByRole('button', { name: 'Tools' }).press('Enter');
        await expect(page.getByRole('menuitem', { name: /Clean Data/ })).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.getByRole('menuitem', { name: /Add Column/ })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('menu')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Tools' })).toBeFocused();
    });
});
