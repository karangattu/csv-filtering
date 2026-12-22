import { describe, it, expect } from 'vitest';
import { buildChartData, suggestCharts } from '../../src/lib/chartData.js';
import { createSampleData } from '../../src/lib/sampleData.js';
import { applyFilter, detectColumnTypes } from '../../src/lib/utils.js';

const data = createSampleData();
const types = detectColumnTypes(data);

const countMatching = (rows, field, conditions) =>
    rows.filter((row) =>
        applyFilter(row, { type: 'group', logic: 'AND', children: conditions.map((c) => ({ type: 'condition', field, value: '', ...c })) })
    ).length;

describe('buildChartData', () => {
    it.each(['region', 'email', 'order_date', 'revenue', 'quantity'])('%s: every point counts exactly the rows its filter returns', (groupBy) => {
        const { points, skipped } = buildChartData(data, { groupBy, groupType: types[groupBy], agg: 'count' });
        expect(points.reduce((sum, point) => sum + point.rows, 0) + skipped).toBe(data.length);
        points.filter((point) => point.conditions).forEach((point) => {
            expect(countMatching(data, groupBy, point.conditions)).toBe(point.rows);
        });
    });

    it('keeps bin edges and filters consistent for fractional steps', () => {
        const rows = Array.from({ length: 101 }, (_, i) => ({ x: String(i / 100) }));
        const { points } = buildChartData(rows, { groupBy: 'x', groupType: 'number', agg: 'count' });
        points.forEach((point) => expect(countMatching(rows, 'x', point.conditions)).toBe(point.rows));
    });

    it('sums and averages, ignoring blanks', () => {
        const rows = [{ g: 'a', v: '10' }, { g: 'a', v: '' }, { g: 'a', v: '20' }, { g: 'b', v: '' }];
        const run = (agg) => buildChartData(rows, { groupBy: 'g', groupType: 'string', agg, measure: 'v' }).points.map((p) => p.value);
        expect(run('sum')).toEqual([30, 0]);
        expect(run('avg')).toEqual([15, null]);
    });

    it('folds the long tail into Other with a correct average', () => {
        const rows = Array.from({ length: 15 }, (_, i) => ({ g: `g${i}`, v: String(100 - i) }));
        const { points } = buildChartData(rows, { groupBy: 'g', groupType: 'string', agg: 'avg', measure: 'v' });
        expect(points).toHaveLength(13);
        expect(points[12]).toMatchObject({ label: 'Other (3 values)', value: 87, conditions: null });
    });

    it('fills empty days so gaps are visible, and reports unusable dates', () => {
        const rows = [{ d: '2025-01-01' }, { d: '2025-01-04' }, { d: 'n/a' }];
        const chart = buildChartData(rows, { groupBy: 'd', groupType: 'date', agg: 'count' });
        expect(chart).toMatchObject({ kind: 'line', unit: 'day', skipped: 1 });
        expect(chart.points.map((point) => point.value)).toEqual([1, 0, 0, 1]);
    });

    it('treats 1 and 1.0 as the same number', () => {
        const { points } = buildChartData([{ n: '1' }, { n: '1.0' }], { groupBy: 'n', groupType: 'number', agg: 'count' });
        expect(points).toHaveLength(1);
    });
});

describe('suggestCharts', () => {
    it('offers useful starting points and never measures an id', () => {
        const labels = suggestCharts(data, Object.keys(data[0]), types).map((s) => s.label);
        expect(labels).toContain('Total revenue over time');
        expect(labels.join()).not.toContain('order_id');
    });
});
