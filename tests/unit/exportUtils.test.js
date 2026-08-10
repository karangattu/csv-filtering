// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import {
    generateMarkdownTable,
    exportToCsv,
    exportToJson,
    exportToMarkdown,
    exportToExcel,
} from '../../src/lib/exportUtils.js';

describe('Export Utilities', () => {
    const sampleData = [
        { Name: 'Alice', Age: 30, City: 'New York' },
        { Name: 'Bob', Age: 25, City: 'San Francisco' },
    ];

    it('generates correct Markdown table format', () => {
        const md = generateMarkdownTable(sampleData);
        expect(md).toContain('| Name | Age | City |');
        expect(md).toContain('| --- | --- | --- |');
        expect(md).toContain('| Alice | 30 | New York |');
        expect(md).toContain('| Bob | 25 | San Francisco |');
    });

    it('handles empty or null datasets gracefully', () => {
        expect(generateMarkdownTable([])).toBe('');
        expect(exportToCsv([])).toBe(false);
        expect(exportToJson([])).toBe(false);
        expect(exportToMarkdown([])).toBe(false);
        expect(exportToExcel([])).toBe(false);
    });

    describe('Browser trigger mock', () => {
        it('creates Blob and triggers download link for CSV, JSON, MD, Excel', () => {
            const createObjectURLMock = vi.fn(() => 'blob:mock-url');
            const revokeObjectURLMock = vi.fn();
            global.URL.createObjectURL = createObjectURLMock;
            global.URL.revokeObjectURL = revokeObjectURLMock;

            const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
            const appendChildSpy = vi.spyOn(document.body, 'appendChild');
            const removeChildSpy = vi.spyOn(document.body, 'removeChild');

            expect(exportToCsv(sampleData, 'test.csv')).toBe(true);
            expect(exportToJson(sampleData, 'test.json')).toBe(true);
            expect(exportToMarkdown(sampleData, 'test.md')).toBe(true);
            expect(exportToExcel([{ name: 'Test', data: sampleData }], 'test.xlsx')).toBe(true);

            expect(createObjectURLMock).toHaveBeenCalled();
            expect(revokeObjectURLMock).toHaveBeenCalled();
            expect(appendChildSpy).toHaveBeenCalled();
            expect(removeChildSpy).toHaveBeenCalled();
            expect(clickSpy).toHaveBeenCalled();
            clickSpy.mockRestore();
        });
    });
});
