import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTables } from '../../../src/hooks/useTables.js';

describe('useTables', () => {
    it('adds a table with types and short alias', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable(
                [
                    { name: 'Ada', age: '36' },
                    { name: 'Alan', age: '41' },
                ],
                'people'
            );
        });

        expect(result.current.hasData).toBe(true);
        expect(result.current.activeTable).toBe('people');
        expect(result.current.tableAliases.people).toBe('people');
        expect(result.current.tables.people.types.age).toBe('number');
        expect(result.current.isAddingTable).toBe(false);
    });

    it('uses tN alias for long table names', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ x: '1' }], 'very_long_table_name');
        });

        expect(result.current.tableAliases.very_long_table_name).toBe('t1');
    });

    it('removes table and switches active table', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ a: '1' }], 'one');
            result.current.addTable([{ b: '2' }], 'two');
        });

        expect(result.current.tableNames).toHaveLength(2);

        act(() => {
            result.current.removeTable('one');
        });

        expect(result.current.tables.one).toBeUndefined();
        expect(result.current.activeTable).toBe('two');
    });

    it('clears joins when a joined table is removed', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ id: '1' }], 'a');
            result.current.addTable([{ id: '1' }], 'b');
            result.current.setJoins([
                { leftTable: 'a', leftColumn: 'id', rightTable: 'b', rightColumn: 'id' },
            ]);
        });

        act(() => {
            result.current.removeTable('b');
        });

        expect(result.current.joins).toHaveLength(0);
    });

    it('clearAllTables resets everything', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ x: '1' }], 't');
            result.current.clearAllTables();
        });

        expect(result.current.hasData).toBe(false);
        expect(result.current.activeTable).toBeNull();
        expect(result.current.joins).toEqual([]);
    });

    it('auto-suffixes duplicate table names instead of overwriting', () => {
        const { result } = renderHook(() => useTables());

        let secondName;
        act(() => {
            result.current.addTable([{ v: 'original' }], 'sales');
            secondName = result.current.addTable([{ v: 'duplicate' }], 'sales');
        });

        expect(secondName).toBe('sales_2');
        expect(result.current.tableNames).toEqual(['sales', 'sales_2']);
        expect(result.current.tables.sales.data[0].v).toBe('original');
        expect(result.current.tables.sales_2.data[0].v).toBe('duplicate');
        expect(result.current.tableAliases.sales_2).toBeTruthy();
    });

    it('renames a table and cascades to activeTable, aliases, and joins', () => {
        const { result } = renderHook(() => useTables());

        let renameResult;
        act(() => {
            result.current.addTable([{ id: '1' }], 'a');
            result.current.addTable([{ id: '1' }], 'b');
            result.current.setJoins([
                { leftTable: 'a', leftColumn: 'id', rightTable: 'b', rightColumn: 'id' },
            ]);
        });

        act(() => {
            renameResult = result.current.renameTable('a', 'customers');
        });

        expect(renameResult).toEqual({ ok: true, name: 'customers' });
        expect(result.current.tableNames).toEqual(['customers', 'b']);
        expect(result.current.tables.customers.data[0].id).toBe('1');
        expect(result.current.tableAliases.customers).toBe('a');
        expect(result.current.tableAliases.a).toBeUndefined();
        expect(result.current.joins[0].leftTable).toBe('customers');
        expect(result.current.activeTable).toBe('customers');
    });

    it('sanitizes renamed table names', () => {
        const { result } = renderHook(() => useTables());

        let renameResult;
        act(() => {
            result.current.addTable([{ id: '1' }], 'a');
        });
        act(() => {
            renameResult = result.current.renameTable('a', 'my table.csv');
        });

        expect(renameResult.ok).toBe(true);
        expect(renameResult.name).toBe('my_table');
        expect(result.current.tables.my_table).toBeDefined();
    });

    it('rejects rename when the name is taken, invalid, or unchanged', () => {
        const { result } = renderHook(() => useTables());

        act(() => {
            result.current.addTable([{ id: '1' }], 'a');
            result.current.addTable([{ id: '2' }], 'b');
        });

        expect(result.current.renameTable('a', 'b').reason).toBe('exists');
        expect(result.current.renameTable('a', '!!!').reason).toBe('invalid');
        expect(result.current.renameTable('a', 'a').reason).toBe('unchanged');
        expect(result.current.renameTable('nope', 'x').reason).toBe('missing');
        expect(result.current.tableNames).toEqual(['a', 'b']);
    });

    it('hydrates tables from a session snapshot and drops dangling joins', () => {
        const { result } = renderHook(() => useTables());

        let hydrated;
        act(() => {
            hydrated = result.current.hydrateTables({
                tables: {
                    kept: { data: [{ id: '1', name: 'Ada' }] },
                    withMeta: {
                        data: [{ id: '2' }],
                        types: { id: 'number' },
                        smartTypes: { id: { smartType: null } },
                    },
                },
                activeTable: 'withMeta',
                joins: [
                    { leftTable: 'kept', leftColumn: 'id', rightTable: 'gone', rightColumn: 'id' },
                ],
                tableAliases: { kept: 'kept' },
            });
        });

        expect(hydrated).toBe(true);
        expect(result.current.activeTable).toBe('withMeta');
        expect(result.current.tables.kept.types.id).toBe('number'); // recomputed
        expect(result.current.tables.withMeta.types.id).toBe('number'); // preserved
        expect(result.current.joins).toEqual([]); // dangling join dropped
        expect(result.current.tableAliases.kept).toBe('kept');
    });

    it('returns false when hydrating an empty snapshot', () => {
        const { result } = renderHook(() => useTables());

        let hydrated;
        act(() => {
            hydrated = result.current.hydrateTables({ tables: {} });
        });

        expect(hydrated).toBe(false);
        expect(result.current.hasData).toBe(false);
    });
});
