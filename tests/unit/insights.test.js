import { describe, it, expect } from 'vitest';
import { buildInsights, formatPercent, isIdentifierColumn, profileDataset } from '../../src/lib/insights.js';
import { createSampleData } from '../../src/lib/sampleData.js';
import { applyFilter, calculateColumnStats, detectColumnTypes, detectSmartType } from '../../src/lib/utils.js';
import { withFieldFilter } from '../../src/hooks/useFilter.js';

const matching = (data, field, conditions) =>
    data.filter((row) => applyFilter(row, withFieldFilter({ id: 'root', type: 'group', logic: 'AND', children: [] }, field, conditions)));

describe('insights', () => {
    it('recognizes identifier columns by name', () => {
        ['id', 'ID', 'order_id', 'guestId', 'g.id', 'Order ID'].forEach((name) => expect(isIdentifierColumn(name)).toBe(true));
        ['paid', 'humid', 'width', 'valid'].forEach((name) => expect(isIdentifierColumn(name)).toBe(false));
    });

    it('never rounds a partial share to 0% or 100%', () => {
        expect(formatPercent(0.2)).toBe('<1%');
        expect(formatPercent(99.8)).toBe('>99%');
        expect(formatPercent(100)).toBe('100%');
        expect(formatPercent(0)).toBe('0%');
    });

    it('finds the problems planted in the sample data', () => {
        const data = createSampleData();
        const types = detectColumnTypes(data);
        const insights = buildInsights(data, profileDataset(data, types));
        const ids = insights.map((insight) => insight.id);
        expect(ids).toEqual(expect.arrayContaining(['duplicates', 'missing-email', 'outliers-quantity']));
        expect(insights[0].title).toBe('2 duplicate rows found');

        const missing = insights.find((insight) => insight.id === 'missing-email');
        const rows = matching(data, missing.action.field, missing.action.conditions);
        expect(rows.length).toBe(data.filter((row) => row.email === '').length);
    });

    it('handles empty data and fully blank columns', () => {
        expect(buildInsights([], profileDataset([], {}))).toEqual([]);
        const profile = profileDataset([{ a: '', b: '1' }], { a: 'string', b: 'number' });
        expect(profile.columns[0]).toMatchObject({ missing: 1, distinct: 0, topValues: [] });
        expect(profile.completeness).toBe(50);
    });
});

describe('withFieldFilter', () => {
    const root = (logic, children) => ({ id: 'root', type: 'group', logic, children });
    const cond = (field, value) => ({ id: field, type: 'condition', field, operator: 'is', value });

    it('replaces an earlier condition on the same field', () => {
        const tree = withFieldFilter(root('AND', [cond('city', 'Rome')]), 'city', [{ operator: 'is', value: 'Oslo' }]);
        expect(tree.children).toHaveLength(1);
        expect(tree.children[0].value).toBe('Oslo');
    });

    it('narrows rather than widens an OR filter', () => {
        const tree = withFieldFilter(root('OR', [cond('a', '1'), cond('b', '1')]), 'city', [{ operator: 'is', value: 'Oslo' }]);
        expect(applyFilter({ a: '1', b: '0', city: 'Oslo' }, tree)).toBe(true);
        expect(applyFilter({ a: '1', b: '0', city: 'Rome' }, tree)).toBe(false);
        expect(applyFilter({ a: '0', b: '0', city: 'Oslo' }, tree)).toBe(false);
    });
});

describe('utils fixes', () => {
    it('ignores half-finished conditions', () => {
        const incomplete = { type: 'condition', field: 'a', operator: 'is', value: '' };
        const wrong = { type: 'condition', field: 'a', operator: 'is', value: 'x' };
        const between = { type: 'condition', field: 'd', operator: 'is between', value: '2025-01-01|' };
        const emptyGroup = { type: 'group', logic: 'AND', children: [] };
        const row = { a: '1', d: '2024-01-01' };
        expect(applyFilter(row, { type: 'group', logic: 'AND', children: [incomplete, between] })).toBe(true);
        expect(applyFilter(row, { type: 'group', logic: 'OR', children: [incomplete, emptyGroup, wrong] })).toBe(false);
    });

    it('does not label bare numbers or dates as currency, zip, or phone', () => {
        ['1', '1500', '12345', '1234.56'].forEach((value) => expect(detectSmartType(value)).toBe(null));
        expect(detectSmartType('2026-01-10')).toBe('datetime');
        expect(detectSmartType('5551234567')).toBe('phone');
        expect(detectSmartType('(555) 123-4567')).toBe('phone');
        expect(detectSmartType('12345-6789')).toBe('zipcode');
        expect(detectSmartType('$1,200.50')).toBe('currency');
    });

    it('computes stats for columns too large to spread', () => {
        const data = Array.from({ length: 200_000 }, (_, i) => ({ n: i }));
        expect(calculateColumnStats(data, 'n')).toMatchObject({ min: 0, max: 199_999 });
    });
});
