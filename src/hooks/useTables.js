import { useState, useMemo, useCallback, useRef } from 'react';
import { detectColumnTypes, detectSmartColumnTypes } from '../lib/utils';

function makeAlias(tableName, existingAliases) {
    if (existingAliases[tableName]) return existingAliases[tableName];
    const tableCount = Object.keys(existingAliases).length;
    const baseName = tableName.replace(/\.(csv|xlsx?|json)$/i, '').replace(/[^a-zA-Z0-9]/g, '_');
    return baseName.length <= 6 ? baseName : `t${tableCount + 1}`;
}

/** Normalizes a user/file-provided table name to the safe character set used everywhere. */
export function sanitizeTableNameInput(name) {
    return (name || '')
        .trim()
        .replace(/\.(csv|tsv|txt|xlsx?|json)$/i, '')
        .replace(/[^a-zA-Z0-9_]/g, '_');
}

/** Returns baseName, or baseName_2 / _3 ... when already taken. */
function makeUniqueTableName(baseName, existingNames) {
    if (!existingNames.includes(baseName)) return baseName;
    let i = 2;
    while (existingNames.includes(`${baseName}_${i}`)) i += 1;
    return `${baseName}_${i}`;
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

    // Mirror of table keys so addTable stays correct even for back-to-back
    // calls within the same render batch (state closure would be stale).
    const tableNamesRef = useRef([]);
    tableNamesRef.current = Object.keys(tables);

    const tableNames = useMemo(() => Object.keys(tables), [tables]);
    const hasData = tableNames.length > 0;

    /**
     * Adds a table. If the name is already taken, a numeric suffix is appended
     * instead of silently overwriting. Returns the final table name.
     */
    const addTable = useCallback((newData, tableName) => {
        const uniqueName = makeUniqueTableName(tableName, tableNamesRef.current);
        tableNamesRef.current = [...tableNamesRef.current, uniqueName];
        setTables((prev) => ({
            ...prev,
            [uniqueName]: withTypes(newData),
        }));
        setTableAliases((prev) => {
            if (prev[uniqueName]) return prev;
            return { ...prev, [uniqueName]: makeAlias(uniqueName, prev) };
        });
        setActiveTable((prev) => prev || uniqueName);
        setIsAddingTable(false);
        return uniqueName;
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

    /**
     * Renames a table, cascading the new key through activeTable, aliases, and joins.
     * Returns { ok, name, reason } — reason is 'missing' | 'invalid' | 'unchanged' | 'exists'.
     */
    const renameTable = useCallback(
        (oldName, rawNewName) => {
            const newName = sanitizeTableNameInput(rawNewName);
            if (!tables[oldName]) return { ok: false, name: newName, reason: 'missing' };
            if (!newName || !/[a-zA-Z0-9]/.test(newName)) {
                return { ok: false, name: newName, reason: 'invalid' };
            }
            if (newName === oldName) return { ok: false, name: newName, reason: 'unchanged' };
            if (tables[newName]) return { ok: false, name: newName, reason: 'exists' };

            setTables((prev) => {
                const next = {};
                for (const [key, value] of Object.entries(prev)) {
                    next[key === oldName ? newName : key] = value;
                }
                return next;
            });
            setActiveTable((prev) => (prev === oldName ? newName : prev));
            setTableAliases((prev) => {
                if (!(oldName in prev)) return prev;
                const next = { ...prev };
                next[newName] = next[oldName];
                delete next[oldName];
                return next;
            });
            setJoins((prev) =>
                prev.map((join) => ({
                    ...join,
                    leftTable: join.leftTable === oldName ? newName : join.leftTable,
                    rightTable: join.rightTable === oldName ? newName : join.rightTable,
                }))
            );
            return { ok: true, name: newName };
        },
        [tables]
    );

    /**
     * Restores a persisted session snapshot. Recomputes missing type metadata and
     * drops joins that reference tables absent from the snapshot. Returns false
     * when the snapshot contains no usable tables.
     */
    const hydrateTables = useCallback((snapshot) => {
        const restored = {};
        for (const [name, entry] of Object.entries(snapshot?.tables || {})) {
            if (!entry || !Array.isArray(entry.data) || entry.data.length === 0) continue;
            restored[name] = entry.types && entry.smartTypes ? entry : withTypes(entry.data);
        }
        const names = Object.keys(restored);
        if (names.length === 0) return false;

        setTables(restored);
        setActiveTable(
            snapshot.activeTable && restored[snapshot.activeTable] ? snapshot.activeTable : names[0]
        );
        setJoins(
            (Array.isArray(snapshot.joins) ? snapshot.joins : []).filter(
                (join) => restored[join.leftTable] && restored[join.rightTable]
            )
        );
        setTableAliases(snapshot.tableAliases || {});
        setIsAddingTable(false);
        return true;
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
        renameTable,
        updateTableData,
        hydrateTables,
        clearAllTables,
    };
}
