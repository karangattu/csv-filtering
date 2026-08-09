import { useState, useMemo, useCallback, useDeferredValue, useEffect, useRef } from 'react';
import { applyFilter, performJoin, detectSmartColumnTypes } from '../lib/utils';
import { MAX_JOIN_RESULT_ROWS } from '../lib/memory';
import { useDataWorker, WORKER_FILTER_THRESHOLD, WORKER_JOIN_THRESHOLD } from './useDataWorker';

const EMPTY_JOINED = {
    data: [],
    types: {},
    columns: [],
    smartTypes: {},
    truncated: false,
};

/**
 * Derives joined view, column metadata, unique values, and filtered rows.
 * Isolates expensive join/filter work from App shell rendering concerns.
 *
 * @param {Object} options
 * @param {Object} options.tables
 * @param {string[]} options.tableNames
 * @param {Array} options.joins
 * @param {string|null} options.activeTable
 * @param {Object} options.tableAliases
 * @param {Object} options.filterTree
 * @param {boolean} options.isCaseSensitive
 * @param {(msg: string) => void} [options.onError]
 * @param {(msg: string) => void} [options.onWarning]
 */
export function useJoinedData({
    tables,
    tableNames,
    joins,
    activeTable,
    tableAliases,
    filterTree,
    isCaseSensitive,
    onError,
    onWarning,
}) {
    const { run: runWorker } = useDataWorker();
    const joinTruncateToastRef = useRef(null);
    const filterRequestIdRef = useRef(0);
    const joinRequestIdRef = useRef(0);
    const [workerFilteredData, setWorkerFilteredData] = useState(null);
    const [isFiltering, setIsFiltering] = useState(false);
    const [filterError, setFilterError] = useState(null);
    const [workerJoinedData, setWorkerJoinedData] = useState(null);
    const [isJoining, setIsJoining] = useState(false);

    const joinsActive = joins.length > 0 && tableNames.length >= 2;

    // Combined input size across tables referenced by joins; drives the worker decision
    const joinInputRows = useMemo(() => {
        if (!joinsActive) return 0;
        const involved = new Set();
        joins.forEach((join) => {
            involved.add(join.leftTable);
            involved.add(join.rightTable);
        });
        let total = 0;
        involved.forEach((name) => {
            total += tables[name]?.data?.length || 0;
        });
        return total;
    }, [joinsActive, joins, tables]);

    const useWorkerJoin = joinsActive && joinInputRows >= WORKER_JOIN_THRESHOLD;

    // Sync path: no joins, small joins, or single-table view
    const syncJoinedData = useMemo(() => {
        if (!tableNames || tableNames.length === 0) {
            return { ...EMPTY_JOINED };
        }

        if (joinsActive) {
            if (useWorkerJoin) return null; // handled off the main thread
            try {
                const result = performJoin(tables, joins, tableAliases);
                return {
                    ...result,
                    smartTypes: detectSmartColumnTypes(result.data),
                };
            } catch (err) {
                console.error('Join failed:', err);
                return {
                    ...EMPTY_JOINED,
                    error: err?.message || 'Join failed',
                };
            }
        }

        if (activeTable && tables[activeTable]) {
            const table = tables[activeTable];
            return {
                data: table.data,
                types: table.types,
                columns: table.data.length > 0 ? Object.keys(table.data[0]) : [],
                smartTypes: table.smartTypes || {},
                truncated: false,
            };
        }

        return { ...EMPTY_JOINED };
    }, [tables, joins, activeTable, tableNames, tableAliases, joinsActive, useWorkerJoin]);

    // Worker path for large joins
    useEffect(() => {
        if (!useWorkerJoin) {
            setWorkerJoinedData(null);
            setIsJoining(false);
            return;
        }

        const requestId = ++joinRequestIdRef.current;
        setIsJoining(true);
        let cancelled = false;

        const run = async () => {
            try {
                const result = await runWorker('join', { tables, joins, tableAliases });
                if (!cancelled && joinRequestIdRef.current === requestId) {
                    setWorkerJoinedData(result);
                }
            } catch {
                if (!cancelled && joinRequestIdRef.current === requestId) {
                    try {
                        const result = performJoin(tables, joins, tableAliases);
                        setWorkerJoinedData({
                            ...result,
                            smartTypes: detectSmartColumnTypes(result.data),
                        });
                    } catch (err) {
                        console.error('Join failed:', err);
                        setWorkerJoinedData({
                            ...EMPTY_JOINED,
                            error: err?.message || 'Join failed',
                        });
                    }
                }
            } finally {
                if (!cancelled && joinRequestIdRef.current === requestId) {
                    setIsJoining(false);
                }
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [useWorkerJoin, tables, joins, tableAliases, runWorker]);

    const joinedData = useWorkerJoin
        ? (workerJoinedData ?? { ...EMPTY_JOINED })
        : syncJoinedData;

    // Surface join truncation / failures once per join config change
    useEffect(() => {
        if (joinedData.error) {
            onError?.(`Join failed: ${joinedData.error}`);
            return;
        }
        if (joinedData.truncated) {
            const key = `${joins.length}:${joinedData.data.length}:${joinedData.totalBeforeCap}`;
            if (joinTruncateToastRef.current !== key) {
                joinTruncateToastRef.current = key;
                onWarning?.(
                    `Join result truncated to ${MAX_JOIN_RESULT_ROWS.toLocaleString()} rows to protect browser memory. ` +
                        `Refine join keys or filter source tables first.`
                );
            }
        } else {
            joinTruncateToastRef.current = null;
        }
    }, [
        joinedData.truncated,
        joinedData.totalBeforeCap,
        joinedData.data.length,
        joinedData.error,
        joins.length,
        onError,
        onWarning,
    ]);

    const allColumnsWithTables = useMemo(() => {
        const cols = [];
        tableNames.forEach((tableName) => {
            const tableData = tables[tableName]?.data;
            const alias = tableAliases[tableName] || tableName;
            if (tableData && tableData.length > 0) {
                Object.keys(tableData[0]).forEach((col) => {
                    cols.push({ table: tableName, column: col, fullName: `${alias}.${col}` });
                });
            }
        });
        return cols;
    }, [tables, tableNames, tableAliases]);

    const allTypesWithTables = useMemo(() => {
        const types = {};
        tableNames.forEach((tableName) => {
            const tableTypes = tables[tableName]?.types || {};
            const alias = tableAliases[tableName] || tableName;
            Object.entries(tableTypes).forEach(([col, type]) => {
                types[`${alias}.${col}`] = type;
            });
        });
        return types;
    }, [tables, tableNames, tableAliases]);

    const deferredJoinedData = useDeferredValue(joinedData);

    const columnUniqueValues = useMemo(() => {
        try {
            const data = deferredJoinedData.data;
            if (!data || data.length === 0) return {};

            const uniqueVals = {};
            const columns = deferredJoinedData.columns || [];
            const MAX_SAMPLE_SIZE = 1000;
            const MAX_UNIQUE_VALUES = 100;
            const sampleData = data.length > MAX_SAMPLE_SIZE ? data.slice(0, MAX_SAMPLE_SIZE) : data;

            for (let i = 0; i < columns.length; i++) {
                const col = columns[i];
                const valuesSet = new Set();
                let reachedLimit = false;

                for (let j = 0; j < sampleData.length && !reachedLimit; j++) {
                    const val = sampleData[j][col];
                    if (val !== null && val !== undefined) {
                        valuesSet.add(String(val));
                        if (valuesSet.size >= MAX_UNIQUE_VALUES) {
                            reachedLimit = true;
                        }
                    }
                }

                uniqueVals[col] = Array.from(valuesSet).sort((a, b) => a.localeCompare(b));
            }

            return uniqueVals;
        } catch (err) {
            console.error('columnUniqueValues failed:', err);
            onError?.(`Failed to compute column values: ${err?.message || err}`);
            return {};
        }
    }, [deferredJoinedData.data, deferredJoinedData.columns, onError]);

    const deferredFilterTree = useDeferredValue(filterTree);
    const deferredCaseSensitive = useDeferredValue(isCaseSensitive);

    const filterRows = useCallback((data, tree, caseSensitive) => {
        return data.filter((row) => applyFilter(row, tree, caseSensitive));
    }, []);

    // Sync path for small tables — pure computation only (no setState in useMemo)
    const syncFilteredData = useMemo(() => {
        if (joinedData.data.length === 0) {
            return { rows: [], error: null };
        }
        if (joinedData.data.length >= WORKER_FILTER_THRESHOLD) {
            return { rows: null, error: null };
        }
        try {
            return {
                rows: filterRows(joinedData.data, deferredFilterTree, deferredCaseSensitive),
                error: null,
            };
        } catch (err) {
            console.error('Filter failed:', err);
            return {
                rows: joinedData.data,
                error: err?.message || 'Filter failed',
            };
        }
    }, [joinedData.data, deferredFilterTree, deferredCaseSensitive, filterRows]);

    useEffect(() => {
        if (syncFilteredData.error) {
            setFilterError(syncFilteredData.error);
            onError?.(`Filter failed: ${syncFilteredData.error}`);
        } else if (joinedData.data.length < WORKER_FILTER_THRESHOLD) {
            setFilterError(null);
        }
    }, [syncFilteredData.error, joinedData.data.length, onError]);

    // Worker path for large tables
    useEffect(() => {
        if (joinedData.data.length === 0) {
            setWorkerFilteredData([]);
            setIsFiltering(false);
            return;
        }

        if (joinedData.data.length < WORKER_FILTER_THRESHOLD) {
            setWorkerFilteredData(null);
            setIsFiltering(false);
            return;
        }

        const requestId = ++filterRequestIdRef.current;
        setIsFiltering(true);
        setFilterError(null);

        let cancelled = false;

        const run = async () => {
            try {
                const result = await runWorker('filter', {
                    data: joinedData.data,
                    filterTree: deferredFilterTree,
                    isCaseSensitive: deferredCaseSensitive,
                });
                if (!cancelled && filterRequestIdRef.current === requestId) {
                    setWorkerFilteredData(result);
                }
            } catch {
                if (!cancelled && filterRequestIdRef.current === requestId) {
                    try {
                        setWorkerFilteredData(
                            filterRows(joinedData.data, deferredFilterTree, deferredCaseSensitive)
                        );
                    } catch (err) {
                        console.error('Filter failed:', err);
                        setFilterError(err?.message || 'Filter failed');
                        onError?.(`Filter failed: ${err?.message || err}`);
                        setWorkerFilteredData(joinedData.data);
                    }
                }
            } finally {
                if (!cancelled && filterRequestIdRef.current === requestId) {
                    setIsFiltering(false);
                }
            }
        };

        run();
        return () => {
            cancelled = true;
        };
    }, [
        joinedData.data,
        deferredFilterTree,
        deferredCaseSensitive,
        runWorker,
        filterRows,
        onError,
    ]);

    const filteredData =
        joinedData.data.length >= WORKER_FILTER_THRESHOLD
            ? (workerFilteredData ?? joinedData.data)
            : (syncFilteredData.rows ?? []);

    const displayTypes = joins.length > 0 ? allTypesWithTables : joinedData.types;
    const displayColumns =
        joins.length > 0 ? allColumnsWithTables.map((c) => c.fullName) : joinedData.columns;

    return {
        joinedData,
        filteredData,
        isFiltering,
        isJoining,
        filterError,
        allColumnsWithTables,
        allTypesWithTables,
        columnUniqueValues,
        displayTypes,
        displayColumns,
    };
}
