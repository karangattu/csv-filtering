import { useState, useMemo, useCallback } from 'react';
import { detectColumnTypes, detectSmartColumnTypes } from '../lib/utils';

function makeAlias(tableName, existingAliases) {
    if (existingAliases[tableName]) return existingAliases[tableName];
    const tableCount = Object.keys(existingAliases).length;
    const baseName = tableName.replace(/\.(csv|xlsx?|json)$/i, '').replace(/[^a-zA-Z0-9]/g, '_');
    return baseName.length <= 6 ? baseName : `t${tableCount + 1}`;
}

function withTypes(data) {
    return {
        data,
        types: detectColumnTypes(data),
        smartTypes: detectSmartColumnTypes(data),
    };
}

/**
 * Owns multi-table state: tables, active table, aliases, joins, and add-table mode.
 */
export function useTables() {
    const [tables, setTables] = useState({});
    const [activeTable, setActiveTable] = useState(null);
    const [joins, setJoins] = useState([]);
    const [tableAliases, setTableAliases] = useState({});
    const [isAddingTable, setIsAddingTable] = useState(false);

    const tableNames = useMemo(() => Object.keys(tables), [tables]);
    const hasData = tableNames.length > 0;

    const addTable = useCallback((newData, tableName) => {
        setTables((prev) => ({
            ...prev,
            [tableName]: withTypes(newData),
        }));
        setTableAliases((prev) => {
            if (prev[tableName]) return prev;
            return { ...prev, [tableName]: makeAlias(tableName, prev) };
        });
        setActiveTable((prev) => prev || tableName);
        setIsAddingTable(false);
    }, []);

    const removeTable = useCallback((tableName) => {
        setTables((prev) => {
            const next = { ...prev };
            delete next[tableName];

            setActiveTable((active) => {
                if (active !== tableName) return active;
                const remaining = Object.keys(next);
                return remaining[0] || null;
            });

            return next;
        });
        setTableAliases((prev) => {
            const next = { ...prev };
            delete next[tableName];
            return next;
        });
        setJoins((prev) => prev.filter((j) => j.leftTable !== tableName && j.rightTable !== tableName));
    }, []);

    const updateTableData = useCallback((tableName, data) => {
        setTables((prev) => {
            if (!prev[tableName]) return prev;
            return {
                ...prev,
                [tableName]: withTypes(data),
            };
        });
    }, []);

    const clearAllTables = useCallback(() => {
        setTables({});
        setActiveTable(null);
        setJoins([]);
        setTableAliases({});
        setIsAddingTable(false);
    }, []);

    return {
        tables,
        setTables,
        activeTable,
        setActiveTable,
        joins,
        setJoins,
        tableAliases,
        setTableAliases,
        isAddingTable,
        setIsAddingTable,
        tableNames,
        hasData,
        addTable,
        removeTable,
        updateTableData,
        clearAllTables,
    };
}
