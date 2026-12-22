import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';

test.setTimeout(120000);

const GUESTS = path.resolve('guests.csv');
const ATTENDANCE = path.resolve('attendance.csv');

async function upload(page, csvPath) {
    await page.locator('input[type="file"]').setInputFiles(csvPath);
    await page.waitForSelector('table');
}

test.describe('Table renaming', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
    });

    test('should rename a table via the rename button', async ({ page }) => {
        await upload(page, GUESTS);

        await page.getByRole('button', { name: 'Rename table guests' }).click();
        const input = page.getByRole('textbox', { name: 'Rename table guests' });
        await input.fill('vip_guests');
        await input.press('Enter');

        // Tab shows the new name
        await expect(page.getByRole('tab', { name: /vip_guests/ })).toBeVisible();
        await expect(page.getByText('Renamed "guests" to "vip_guests".')).toBeVisible();
    });

    test('should rename a table via double-click and sanitize the name', async ({ page }) => {
        await upload(page, GUESTS);

        await page.getByRole('button', { name: 'Select table guests' }).dblclick();
        const input = page.getByRole('textbox', { name: 'Rename table guests' });
        await input.fill('my guests');
        await input.press('Enter');

        await expect(page.getByRole('tab', { name: /my_guests/ })).toBeVisible();
    });

    test('should cancel rename with Escape', async ({ page }) => {
        await upload(page, GUESTS);

        await page.getByRole('button', { name: 'Rename table guests' }).click();
        const input = page.getByRole('textbox', { name: 'Rename table guests' });
        await input.fill('something_else');
        await input.press('Escape');

        await expect(page.getByRole('tab', { name: /guests/ })).toBeVisible();
    });

    test('should warn when renaming to an existing table name', async ({ page }) => {
        await upload(page, GUESTS);
        await page.getByRole('button', { name: 'Add another table' }).click();
        await upload(page, ATTENDANCE);

        await page.getByRole('button', { name: 'Rename table attendance' }).click();
        const input = page.getByRole('textbox', { name: 'Rename table attendance' });
        await input.fill('guests');
        await input.press('Enter');

        await expect(page.getByText('A table named "guests" already exists.')).toBeVisible();
        await expect(page.getByRole('tab', { name: /attendance/ })).toBeVisible();
    });

    test('should use the renamed table in download filenames', async ({ page }) => {
        await upload(page, GUESTS);

        await page.getByRole('button', { name: 'Rename table guests' }).click();
        const input = page.getByRole('textbox', { name: 'Rename table guests' });
        await input.fill('vip_guests');
        await input.press('Enter');

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: /^Download CSV$/i }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toBe('vip_guests_filtered.csv');
    });
});

test.describe('Duplicate table names', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
    });

    test('should suffix instead of overwriting when the same file is uploaded twice', async ({ page }) => {
        await upload(page, GUESTS);
        await expect(page.getByRole('tab', { name: /guests/ })).toBeVisible();

        await page.getByRole('button', { name: 'Add another table' }).click();
        await upload(page, GUESTS);

        await expect(page.getByRole('tab')).toHaveCount(2);
        await expect(page.getByRole('tab', { name: /guests_2/ })).toBeVisible();
        await expect(
            page.getByText('A table named "guests" already exists — uploaded as "guests_2".')
        ).toBeVisible();
    });
});

test.describe('Clear all confirmation', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
    });

    test('should ask for confirmation before clearing all tables', async ({ page }) => {
        await upload(page, GUESTS);

        await page.getByRole('button', { name: 'Clear all tables' }).click();
        const dialog = page.getByRole('dialog', { name: 'Clear all tables?' });
        await expect(dialog).toBeVisible();

        // Cancel keeps the data
        await dialog.getByRole('button', { name: 'Keep tables' }).click();
        await expect(page.locator('table')).toBeVisible();

        // Confirm clears everything
        await page.getByRole('button', { name: 'Clear all tables' }).click();
        await page.getByRole('dialog', { name: 'Clear all tables?' })
            .getByRole('button', { name: 'Clear all' })
            .click();
        await expect(page.getByText(/Drag and drop your file here/i)).toBeVisible();
    });
});

test.describe('Worker join path (large tables)', () => {
    // 6k + 5k rows exceeds WORKER_JOIN_THRESHOLD (10k combined input rows)
    const leftCsv = path.join(os.tmpdir(), 'worker_join_left.csv');
    const rightCsv = path.join(os.tmpdir(), 'worker_join_right.csv');

    test.beforeAll(() => {
        const leftRows = ['id,left_val'];
        for (let i = 1; i <= 6000; i++) leftRows.push(`${i},L${i}`);
        fs.writeFileSync(leftCsv, leftRows.join('\n'));

        const rightRows = ['id,right_val'];
        for (let i = 1; i <= 5000; i++) rightRows.push(`${i},R${i}`);
        fs.writeFileSync(rightCsv, rightRows.join('\n'));
    });

    test.afterAll(() => {
        fs.rmSync(leftCsv, { force: true });
        fs.rmSync(rightCsv, { force: true });
    });

    test('should join large tables off the main thread', async ({ page }) => {
        await page.goto('/');
        await upload(page, leftCsv);
        await page.getByRole('button', { name: 'Add another table' }).click();
        await upload(page, rightCsv);

        await page.getByRole('button', { name: /Configure joins/i }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();

        await dialog.locator('select[aria-labelledby="left-table-label"]').selectOption('worker_join_left');
        await dialog.getByRole('combobox', { name: 'Left column' }).selectOption('id');
        await dialog.locator('select[aria-labelledby="right-table-label"]').selectOption('worker_join_right');
        await dialog.getByRole('combobox', { name: 'Right column' }).selectOption('id');
        await dialog.getByRole('button', { name: /Add Join/i }).click();
        await dialog.getByRole('button', { name: 'Close join configuration' }).click();

        await expect(page.getByText(/1 join active/i)).toBeVisible();

        // Joined rows render (inner join on id 1..5000)
        await expect(page.getByText(/5,000 matches found/)).toBeVisible({ timeout: 30000 });
        await expect(page.locator('td').filter({ hasText: 'L42' }).first()).toBeVisible();
        await expect(page.locator('td').filter({ hasText: 'R42' }).first()).toBeVisible();
    });
});

test.describe('Session persistence', () => {
    test('should restore tables after a page reload', async ({ page }) => {
        await page.goto('/');
        await upload(page, GUESTS);
        await expect(page.getByRole('tab', { name: /guests/ })).toBeVisible();

        // Wait for the debounced session save
        await page.waitForTimeout(1500);

        await page.reload();

        // Table is restored without re-uploading
        await expect(page.getByRole('tab', { name: /guests/ })).toBeVisible();
        await expect(page.locator('td').filter({ hasText: 'Tom' }).first()).toBeVisible();
    });

    test('should not restore after clearing all tables', async ({ page }) => {
        await page.goto('/');
        await upload(page, GUESTS);
        await page.waitForTimeout(1500);

        await page.getByRole('button', { name: 'Clear all tables' }).click();
        await page.getByRole('dialog', { name: 'Clear all tables?' })
            .getByRole('button', { name: 'Clear all' })
            .click();
        await page.waitForTimeout(1500);

        await page.reload();

        // Fresh upload zone, no restored tables
        await expect(page.getByText(/Drag and drop your file here/i)).toBeVisible();
        await expect(page.getByRole('tab', { name: /guests/ })).toHaveCount(0);
    });
});
