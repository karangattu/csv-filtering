/** Opens the Tools menu and picks a tool by its label. */
export async function openTool(page, name) {
    await page.getByRole('button', { name: 'Tools' }).click();
    await page.getByRole('menuitem', { name }).click();
}
