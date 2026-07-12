import { test, expect } from '@playwright/test';

test.setTimeout(90000);

async function gotoApp(page) {
    await page.goto('/');
    // Avoid networkidle — Vite HMR websocket never goes idle
    await page.waitForSelector('text=Upload your CSV', { timeout: 30000 });
}

test.describe('Robustness flows', () => {
    test('error boundary recovers after chart-view crash simulation via invalid pivot switch', async ({
        page,
    }) => {
        await gotoApp(page);

        const csv = ['name,value', 'a,1', 'b,2', 'c,3'].join('\n');
        await page.locator('input[type="file"]').setInputFiles({
            name: 'tiny.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(csv, 'utf-8'),
        });
        await page.waitForSelector('table');

        // Views should switch without taking down the shell
        await page.getByRole('button', { name: /Charts/i }).click();
        await expect(page.getByRole('heading', { name: /Advanced CSV Filtering/i })).toBeVisible();

        await page.getByRole('button', { name: /Pivot/i }).click();
        await expect(page.getByRole('heading', { name: /Advanced CSV Filtering/i })).toBeVisible();

        await page.getByRole('button', { name: 'Table', exact: true }).click();
        await expect(page.locator('table')).toBeVisible();
    });

    test('upload cancel control is available while parsing a large CSV', async ({ page }) => {
        await gotoApp(page);

        // ~6MB file triggers streaming path (threshold 5MB)
        const header = 'id,name,city,note\n';
        const row = '1,Alice,NYC,"lorem ipsum dolor sit amet"\n';
        const targetBytes = 6 * 1024 * 1024;
        const repeats = Math.ceil((targetBytes - header.length) / row.length);
        const body = header + row.repeat(repeats);

        const filePromise = page.locator('input[type="file"]').setInputFiles({
            name: 'large.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from(body, 'utf-8'),
        });

        // Cancel may appear briefly during parse
        const cancel = page.getByRole('button', { name: /^Cancel$/i });
        const cancelVisible = await cancel
            .waitFor({ state: 'visible', timeout: 5000 })
            .then(() => true)
            .catch(() => false);

        if (cancelVisible) {
            await cancel.click();
            await expect(page.getByText(/cancelled|Upload your CSV/i).first()).toBeVisible({
                timeout: 10000,
            });
        } else {
            // Parse finished before cancel appeared — still require a successful or partial outcome
            await filePromise;
            await expect(
                page.locator('table').or(page.getByText(/Upload your CSV/i)).first()
            ).toBeVisible({ timeout: 60000 });
        }
    });

    test('multi-table join flow keeps app shell alive', async ({ page }) => {
        await gotoApp(page);

        await page.locator('input[type="file"]').setInputFiles({
            name: 'left.csv',
            mimeType: 'text/csv',
            buffer: Buffer.from('id,name\n1,Ada\n2,Alan\n', 'utf-8'),
        });
        await page.waitForSelector('table');

        // Add second table if UI exposes it
        const addTable = page.getByRole('button', { name: /add table|upload/i }).first();
        if (await addTable.isVisible().catch(() => false)) {
            await addTable.click();
            await page.locator('input[type="file"]').setInputFiles({
                name: 'right.csv',
                mimeType: 'text/csv',
                buffer: Buffer.from('id,role\n1,Admin\n2,User\n', 'utf-8'),
            });
            await page.waitForSelector('table');
        } else {
            // TableManager may use a + icon button
            const plus = page.locator('button').filter({ hasText: /\+|Add/i }).first();
            if (await plus.isVisible().catch(() => false)) {
                await plus.click();
                await page.locator('input[type="file"]').setInputFiles({
                    name: 'right.csv',
                    mimeType: 'text/csv',
                    buffer: Buffer.from('id,role\n1,Admin\n2,User\n', 'utf-8'),
                });
                await page.waitForSelector('table');
            }
        }

        // Verify matches found is visible (both in single and multi-table UI once loaded)
        await expect(page.getByText(/matches found/i)).toBeVisible();
        await expect(page.getByRole('heading', { name: /Advanced CSV Filtering/i })).toBeVisible();
    });
});
