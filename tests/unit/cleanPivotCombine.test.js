import { describe, it, expect } from 'vitest';
import {
    cleanColumn,
    removeDuplicateRows,
    fillEmpty,
    createPivotData,
    applyCombineRules,
} from '../../src/lib/utils.js';

describe('cleanColumn', () => {
    const data = [{ name: '  alice  smith  ', code: 'A-1!' }];

    it('trims whitespace', () => {
        expect(cleanColumn(data, 'name', 'trim')[0].name).toBe('alice  smith');
    });

    it('uppercases / lowercases / titlecases', () => {
        expect(cleanColumn(data, 'name', 'uppercase')[0].name).toBe('  ALICE  SMITH  ');
        expect(cleanColumn([{ name: 'ALICE' }], 'name', 'lowercase')[0].name).toBe('alice');
        expect(cleanColumn([{ name: 'alice smith' }], 'name', 'titlecase')[0].name).toBe('Alice Smith');
    });

    it('removes special chars and numbers', () => {
        expect(cleanColumn(data, 'code', 'removeSpecialChars')[0].code).toBe('A1');
        expect(cleanColumn([{ v: 'ab12' }], 'v', 'removeNumbers')[0].v).toBe('ab');
        expect(cleanColumn([{ v: '$12.5' }], 'v', 'numbersOnly')[0].v).toBe('12.5');
    });
});

describe('removeDuplicateRows / fillEmpty', () => {
    it('dedupes by full row JSON', () => {
        const data = [
            { a: 1, b: 2 },
            { a: 1, b: 2 },
            { a: 1, b: 3 },
        ];
        expect(removeDuplicateRows(data)).toHaveLength(2);
    });

    it('fills empty cells', () => {
        const data = [{ x: '', y: 'ok' }, { x: null, y: 'ok' }];
        const filled = fillEmpty(data, 'x', 'N/A');
        expect(filled.every((r) => r.x === 'N/A')).toBe(true);
        expect(filled[0].y).toBe('ok');
    });
});

describe('createPivotData', () => {
    const data = [
        { region: 'East', product: 'A', sales: '10' },
        { region: 'East', product: 'B', sales: '20' },
        { region: 'West', product: 'A', sales: '5' },
        { region: 'West', product: 'A', sales: '15' },
    ];

    it('returns empty structure when missing config', () => {
        expect(createPivotData([], { rowField: 'region' }).rows).toEqual([]);
        expect(createPivotData(data, {}).rows).toEqual([]);
    });

    it('aggregates sum by row and column', () => {
        const pivot = createPivotData(data, {
            rowField: 'region',
            columnField: 'product',
            valueField: 'sales',
            aggFunc: 'sum',
        });
        expect(pivot.rows).toEqual(['East', 'West']);
        expect(pivot.columns).toEqual(['A', 'B']);
        expect(pivot.pivotData.East.A).toBe(10);
        expect(pivot.pivotData.East.B).toBe(20);
        expect(pivot.pivotData.West.A).toBe(20);
        expect(pivot.totals.grand).toBe(50);
    });

    it('supports count aggregation', () => {
        const pivot = createPivotData(data, {
            rowField: 'region',
            columnField: 'product',
            valueField: 'sales',
            aggFunc: 'count',
        });
        expect(pivot.pivotData.West.A).toBe(2);
    });
});

describe('applyCombineRules', () => {
    const data = [
        { first: 'Ada', last: 'Lovelace', city: 'London' },
        { first: 'Alan', last: 'Turing', city: '' },
    ];

    it('returns original data when no valid rules', () => {
        expect(applyCombineRules(data, [])).toBe(data);
        expect(applyCombineRules(data, [{ sourceColumns: ['first'], outputName: 'x' }])).toBe(data);
    });

    it('combines columns with delimiter', () => {
        const out = applyCombineRules(data, [
            {
                sourceColumns: ['first', 'last'],
                delimiter: ' ',
                outputName: 'full',
                removeSources: false,
            },
        ]);
        expect(out[0].full).toBe('Ada Lovelace');
        expect(out[0].first).toBe('Ada');
    });

    it('can remove source columns', () => {
        const out = applyCombineRules(data, [
            {
                sourceColumns: ['first', 'last'],
                delimiter: '-',
                outputName: 'full',
                removeSources: true,
            },
        ]);
        expect(out[0].full).toBe('Ada-Lovelace');
        expect(out[0].first).toBeUndefined();
        expect(out[0].city).toBe('London');
    });

    it('skips blank parts when joining', () => {
        const out = applyCombineRules(data, [
            {
                sourceColumns: ['first', 'city'],
                delimiter: ', ',
                outputName: 'label',
                removeSources: false,
            },
        ]);
        expect(out[1].label).toBe('Alan');
    });
});
