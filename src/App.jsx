import React, { useState, useMemo, useCallback, useDeferredValue, useEffect, useRef } from 'react';
import { FileUpload } from './components/FileUpload';
import { DataTable } from './components/DataTable';
import { FilterGroup } from './components/FilterGroup';
import { ChartsView } from './components/ChartsView';
import { ThemeToggle } from './components/ThemeToggle';
import { TableManager } from './components/TableManager';
import { JoinConfig } from './components/JoinConfig';
import { ColumnStatistics } from './components/ColumnStatistics';
import { DataQualityPanel } from './components/DataQualityPanel';
import { DataCleaningPanel } from './components/DataCleaningPanel';
import { PivotTable } from './components/PivotTable';
import { AnonymizePanel } from './components/AnonymizePanel';
import { DecodePanel } from './components/DecodePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useFilter } from './hooks/useFilter';
import { useDarkMode } from './hooks/useDarkMode';
import { ToastProvider, useToast } from './hooks/useToast';
import { useDataWorker, WORKER_FILTER_THRESHOLD } from './hooks/useDataWorker';
import { detectColumnTypes, applyFilter, performJoin, detectSmartColumnTypes, cn } from './lib/utils';
import { getMaxHistoryDepth, shouldSkipHistory, MAX_JOIN_RESULT_ROWS } from './lib/memory';
import { Filter, Download, LayoutGrid, Table as TableIcon, Grid3X3, Shield, Sparkles, ShieldCheck, Undo2, Redo2, Unlock } from 'lucide-react';
import Papa from 'papaparse';

function AppContent() {
    // Multi-table state: { tableName: { data: [], types: {}, smartTypes: {} } }
    const [tables, setTables] = useState({});
    const [activeTable, setActiveTable] = useState(null);
    const [activeTab, setActiveTab] = useState('table'); // 'table' | 'charts' | 'pivot'

    // Join configuration state
    const [joins, setJoins] = useState([]);
    const [isJoinConfigOpen, setIsJoinConfigOpen] = useState(false);
    const [isAddingTable, setIsAddingTable] = useState(false);
    const [isCaseSensitive, setIsCaseSensitive] = useState(false);
    const [tableAliases, setTableAliases] = useState({});
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

    // Premium features state
    const [isStatsOpen, setIsStatsOpen] = useState(false);
    const [isQualityPanelOpen, setIsQualityPanelOpen] = useState(false);
    const [isCleaningPanelOpen, setIsCleaningPanelOpen] = useState(false);
    const [isAnonymizePanelOpen, setIsAnonymizePanelOpen] = useState(false);
    const [isDecodePanelOpen, setIsDecodePanelOpen] = useState(false);

    // Undo/Redo history state (depth adapts to table size — full snapshots are expensive)
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    const { filterTree, addCondition, addGroup, removeNode, updateNode, setFilterTree } = useFilter();
    const { theme, toggleTheme } = useDarkMode();
    const { toast } = useToast();
    const { run: runWorker } = useDataWorker();
    const shouldConfirmLeaveRef = useRef(false);
    const popstateHandlerRef = useRef(null);
    const joinTruncateToastRef = useRef(null);

    const tableNames = useMemo(() => Object.keys(tables), [tables]);
    const hasData = tableNames.length > 0;
    const shouldConfirmLeave = hasData || isAddingTable;

    const canUndo = historyIndex >= 0;
    const canRedo = historyIndex < history.length - 1;

    // Save state to history with adaptive depth / skip for huge tables
    const saveToHistory = useCallback((tableName, oldData, newData, operation) => {
        const rowCount = Math.max(oldData?.length || 0, newData?.length || 0);

        if (shouldSkipHistory(rowCount)) {
            toast.warning(
                'Undo history skipped for this change (table too large). Export before making more edits if you need a backup.'
            );
            return;
        }

        const maxDepth = getMaxHistoryDepth(rowCount);
        const historyEntry = {
            tableName,
            oldData,
            newData,
            operation,
            timestamp: Date.now(),
        };

        setHistory((prev) => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(historyEntry);
            if (newHistory.length > maxDepth) {
                return newHistory.slice(-maxDepth);
            }
            return newHistory;
        });
        setHistoryIndex((prev) => Math.min(prev + 1, maxDepth - 1));
    }, [historyIndex, toast]);

    // Undo function
    const handleUndo = useCallback(() => {
        if (!canUndo) return;

        const entry = history[historyIndex];
        const { tableName, oldData } = entry;

        if (tables[tableName]) {
            const types = detectColumnTypes(oldData);
            const smartTypes = detectSmartColumnTypes(oldData);
            setTables(prev => ({
                ...prev,
                [tableName]: { data: oldData, types, smartTypes }
            }));
        }

        setHistoryIndex(prev => prev - 1);
        toast.info('Undo: Reverted changes');
    }, [canUndo, history, historyIndex, tables, toast]);

    // Redo function
    const handleRedo = useCallback(() => {
        if (!canRedo) return;

        const entry = history[historyIndex + 1];
        const { tableName, newData } = entry;

        if (tables[tableName]) {
            const types = detectColumnTypes(newData);
            const smartTypes = detectSmartColumnTypes(newData);
            setTables(prev => ({
                ...prev,
                [tableName]: { data: newData, types, smartTypes }
            }));
        }

        setHistoryIndex(prev => prev + 1);
        toast.info('Redo: Reapplied changes');
    }, [canRedo, history, historyIndex, tables, toast]);

    const handleConfirmLeave = useCallback(() => {
        setShowLeaveConfirm(false);
        const handler = popstateHandlerRef.current;
        if (handler) {
            window.removeEventListener('popstate', handler);
        }
        window.history.go(-2);
    }, []);

    const handleStayOnPage = useCallback(() => {
        setShowLeaveConfirm(false);
    }, []);

    // Keyboard shortcuts for undo/redo
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Don't trigger if user is typing in an input/textarea
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
                return;
            }

            // Ctrl+Z or Cmd+Z for undo
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            }
            // Ctrl+Y or Cmd+Shift+Z for redo
            if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
                e.preventDefault();
                handleRedo();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleUndo, handleRedo]);

    useEffect(() => {
        shouldConfirmLeaveRef.current = shouldConfirmLeave;
    }, [shouldConfirmLeave]);

    useEffect(() => {
        const pushGuardState = () => {
            window.history.pushState({ csvFilteringGuard: true }, '', window.location.href);
        };

        const handlePopState = () => {
            if (!shouldConfirmLeaveRef.current) {
                window.removeEventListener('popstate', handlePopState);
                window.history.back();
                return;
            }
            setShowLeaveConfirm(true);
            pushGuardState();
        };

        popstateHandlerRef.current = handlePopState;
        pushGuardState();
        window.addEventListener('popstate', handlePopState);

        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    useEffect(() => {
        if (!showLeaveConfirm) return;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setShowLeaveConfirm(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showLeaveConfirm]);

    // Compute joined data when joins are configured (capped to protect memory)
    const joinedData = useMemo(() => {
        if (tableNames.length === 0) {
            return { data: [], types: {}, columns: [], smartTypes: {}, truncated: false };
        }

        if (joins.length > 0 && tableNames.length >= 2) {
            try {
                const result = performJoin(tables, joins, tableAliases);
                return {
                    ...result,
                    smartTypes: detectSmartColumnTypes(result.data),
                };
            } catch (err) {
                console.error('Join failed:', err);
                return {
                    data: [],
                    types: {},
                    columns: [],
                    smartTypes: {},
                    truncated: false,
                    error: err?.message || 'Join failed',
                };
            }
        }

        // No joins configured - use active table data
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

        return { data: [], types: {}, columns: [], smartTypes: {}, truncated: false };
    }, [tables, joins, activeTable, tableNames, tableAliases]);

    // Surface join truncation / failures once per join config change
    useEffect(() => {
        if (joinedData.error) {
            toast.error(`Join failed: ${joinedData.error}`);
            return;
        }
        if (joinedData.truncated) {
            const key = `${joins.length}:${joinedData.data.length}:${joinedData.totalBeforeCap}`;
            if (joinTruncateToastRef.current !== key) {
                joinTruncateToastRef.current = key;
                toast.warning(
                    `Join result truncated to ${MAX_JOIN_RESULT_ROWS.toLocaleString()} rows to protect browser memory. ` +
                        `Refine join keys or filter source tables first.`
                );
            }
        } else {
            joinTruncateToastRef.current = null;
        }
    }, [joinedData.truncated, joinedData.totalBeforeCap, joinedData.data.length, joinedData.error, joins.length, toast]);

    const allColumnsWithTables = useMemo(() => {
        const cols = [];
        tableNames.forEach(tableName => {
            const tableData = tables[tableName]?.data;
            const alias = tableAliases[tableName] || tableName;
            if (tableData && tableData.length > 0) {
                Object.keys(tableData[0]).forEach(col => {
                    cols.push({ table: tableName, column: col, fullName: `${alias}.${col}` });
                });
            }
        });
        return cols;
    }, [tables, tableNames, tableAliases]);

    const allTypesWithTables = useMemo(() => {
        const types = {};
        tableNames.forEach(tableName => {
            const tableTypes = tables[tableName]?.types || {};
            const alias = tableAliases[tableName] || tableName;
            Object.entries(tableTypes).forEach(([col, type]) => {
                types[`${alias}.${col}`] = type;
            });
        });
        return types;
    }, [tables, tableNames, tableAliases]);

    const deferredJoinedData = useDeferredValue(joinedData, { timeoutMs: 200 });

    const columnUniqueValues = useMemo(() => {
        const data = deferredJoinedData.data;
        if (!data || data.length === 0) return {};

        const uniqueVals = {};
        const columns = deferredJoinedData.columns;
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
    }, [deferredJoinedData.data, deferredJoinedData.columns]);

    const handleDataLoaded = useCallback((newData, tableName) => {
        const types = detectColumnTypes(newData);
        const smartTypes = detectSmartColumnTypes(newData);
        setTables(prev => ({
            ...prev,
            [tableName]: { data: newData, types, smartTypes }
        }));
        setTableAliases(prev => {
            if (prev[tableName]) return prev;
            const tableCount = Object.keys(prev).length;
            const baseName = tableName.replace(/\.(csv|xlsx?|json)$/i, '').replace(/[^a-zA-Z0-9]/g, '_');
            const alias = baseName.length <= 6 ? baseName : `t${tableCount + 1}`;
            return { ...prev, [tableName]: alias };
        });
        setActiveTable(prev => prev || tableName);
        setIsAddingTable(false);
    }, []);

    const handleRemoveTable = useCallback((tableName) => {
        setTables(prev => {
            const newTables = { ...prev };
            delete newTables[tableName];
            return newTables;
        });
        setTableAliases(prev => {
            const newAliases = { ...prev };
            delete newAliases[tableName];
            return newAliases;
        });
        setActiveTable(prev => {
            if (prev === tableName) {
                const remaining = Object.keys(tables).filter(t => t !== tableName);
                return remaining[0] || null;
            }
            return prev;
        });
        setJoins(prev => prev.filter(j => j.leftTable !== tableName && j.rightTable !== tableName));
    }, [tables]);

    const handleClearAll = useCallback(() => {
        setTables({});
        setActiveTable(null);
        setJoins([]);
        setTableAliases({});
        setHistory([]);
        setHistoryIndex(-1);
        setFilterTree({ id: 'root', type: 'group', logic: 'AND', children: [] });
    }, [setFilterTree]);

    // Global error handlers → toast (render crashes still need ErrorBoundary)
    useEffect(() => {
        const onError = (event) => {
            const message = event?.error?.message || event?.message || 'Unexpected error';
            // Ignore noisy browser extensions / ResizeObserver loops
            if (typeof message === 'string' && message.includes('ResizeObserver')) return;
            toast.error(`Error: ${message}`);
        };
        const onRejection = (event) => {
            const reason = event?.reason;
            const message =
                reason?.message || (typeof reason === 'string' ? reason : 'Unhandled promise rejection');
            toast.error(`Error: ${message}`);
        };
        window.addEventListener('error', onError);
        window.addEventListener('unhandledrejection', onRejection);
        return () => {
            window.removeEventListener('error', onError);
            window.removeEventListener('unhandledrejection', onRejection);
        };
    }, [toast]);

    const deferredFilterTree = useDeferredValue(filterTree);
    const deferredCaseSensitive = useDeferredValue(isCaseSensitive);

    // Sync path for small tables; worker path for large ones (keeps UI responsive)
    const syncFilteredData = useMemo(() => {
        if (joinedData.data.length === 0) return [];
        if (joinedData.data.length >= WORKER_FILTER_THRESHOLD) return null; // handled async
        try {
            return joinedData.data.filter((row) =>
                applyFilter(row, deferredFilterTree, deferredCaseSensitive)
            );
        } catch (err) {
            console.error('Filter failed:', err);
            return joinedData.data;
        }
    }, [joinedData.data, deferredFilterTree, deferredCaseSensitive]);

    const [workerFilteredData, setWorkerFilteredData] = useState(null);
    const [isFiltering, setIsFiltering] = useState(false);
    const filterRequestIdRef = useRef(0);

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
                // Fallback to main thread if worker unavailable / failed
                if (!cancelled && filterRequestIdRef.current === requestId) {
                    try {
                        setWorkerFilteredData(
                            joinedData.data.filter((row) =>
                                applyFilter(row, deferredFilterTree, deferredCaseSensitive)
                            )
                        );
                    } catch (err) {
                        console.error('Filter failed:', err);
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
    }, [joinedData.data, deferredFilterTree, deferredCaseSensitive, runWorker]);

    const filteredData =
        joinedData.data.length >= WORKER_FILTER_THRESHOLD
            ? (workerFilteredData ?? joinedData.data)
            : (syncFilteredData ?? []);

    // Handle data cleaning updates with history tracking
    const handleCleaningApply = useCallback((cleanedData) => {
        if (!activeTable || !tables[activeTable]) return;

        // Save to history before applying changes
        saveToHistory(activeTable, tables[activeTable].data, cleanedData, 'Data Cleaning');

        const types = detectColumnTypes(cleanedData);
        const smartTypes = detectSmartColumnTypes(cleanedData);
        setTables(prev => ({
            ...prev,
            [activeTable]: { data: cleanedData, types, smartTypes }
        }));
        setIsCleaningPanelOpen(false);
    }, [activeTable, tables, saveToHistory]);

    const handleDownload = useCallback((dataToDownload = filteredData, filename = 'filtered_data.csv') => {
        if (dataToDownload.length === 0) {
            toast.warning('No data to download');
            return;
        }

        const csv = Papa.unparse(dataToDownload);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        toast.success(`Downloaded ${dataToDownload.length} rows to ${filename}`);
    }, [filteredData, toast]);

    const handleAnonymizedDownload = useCallback((anonymizedData) => {
        const baseName = activeTable ? activeTable.replace(/\.csv$/i, '') : 'data';
        handleDownload(anonymizedData, `${baseName}_anonymized.csv`);
    }, [handleDownload, activeTable]);

    const handleDecodeApply = useCallback((decodedData) => {
        if (!activeTable || !tables[activeTable]) return;

        saveToHistory(activeTable, tables[activeTable].data, decodedData, 'Decode Column');

        const types = detectColumnTypes(decodedData);
        const smartTypes = detectSmartColumnTypes(decodedData);
        setTables(prev => ({
            ...prev,
            [activeTable]: { data: decodedData, types, smartTypes }
        }));
        toast.success('Column decoded successfully');
    }, [activeTable, tables, saveToHistory, toast]);

    const handleDecodeDownload = useCallback((decodedData) => {
        const baseName = activeTable ? activeTable.replace(/\.csv$/i, '') : 'data';
        handleDownload(decodedData, `${baseName}_decoded.csv`);
    }, [handleDownload, activeTable]);

    return (
        <div className={`min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-300`}>

            {/* Skip to content link for accessibility */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
                Skip to main content
            </a>

            {/* Header */}
            <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-8 py-4 sticky top-0 z-10 transition-colors" role="banner">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-500/30" aria-hidden="true">
                            <Filter className="text-white" size={24} />
                        </div>
                        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                            Advanced CSV Filtering
                        </h1>
                    </div>
                    <div className="flex items-center gap-2">
                        {/* Undo/Redo Buttons */}
                        {hasData && (
                            <div className="flex items-center gap-1 mr-2 border-r border-gray-200 dark:border-gray-700 pr-3">
                                <button
                                    onClick={handleUndo}
                                    disabled={!canUndo}
                                    className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition-colors"
                                    aria-label="Undo (Ctrl+Z)"
                                    title="Undo (Ctrl+Z)"
                                >
                                    <Undo2 size={18} />
                                </button>
                                <button
                                    onClick={handleRedo}
                                    disabled={!canRedo}
                                    className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition-colors"
                                    aria-label="Redo (Ctrl+Y)"
                                    title="Redo (Ctrl+Y)"
                                >
                                    <Redo2 size={18} />
                                </button>
                            </div>
                        )}
                        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
                    </div>
                </div>
            </header>

            <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto p-8 space-y-8" role="main">

                {/* Upload Section - Show when no tables or adding new */}
                {(!hasData || isAddingTable) && (
                    <div className="max-w-2xl mx-auto mt-20 animate-in fade-in slide-in-from-bottom-5 duration-500">
                        {isAddingTable && (
                            <button
                                onClick={() => setIsAddingTable(false)}
                                className="mb-4 text-sm text-gray-500 hover:text-blue-600 underline"
                            >
                                ← Cancel
                            </button>
                        )}
                        <FileUpload onDataLoaded={handleDataLoaded} />
                    </div>
                )}

                {hasData && !isAddingTable && (
                    <div className="space-y-6 animate-in fade-in duration-500">

                        {/* Table Manager */}
                        <TableManager
                            tables={tables}
                            activeTable={activeTable}
                            onSelectTable={setActiveTable}
                            onRemoveTable={handleRemoveTable}
                            onAddTable={() => setIsAddingTable(true)}
                            onOpenJoinConfig={() => setIsJoinConfigOpen(true)}
                        />

                        {/* Join Configuration Modal */}
                        {isJoinConfigOpen && (
                            <JoinConfig
                                tables={tables}
                                joins={joins}
                                onUpdateJoins={setJoins}
                                tableAliases={tableAliases}
                                onUpdateAliases={setTableAliases}
                                onClose={() => setIsJoinConfigOpen(false)}
                            />
                        )}

                        {/* Premium Feature Modals — each isolated so one crash doesn't take down the app */}
                        <ErrorBoundary compact title="Data Quality panel crashed" resetKeys={[isQualityPanelOpen]}>
                            <DataQualityPanel
                                data={filteredData}
                                types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                isOpen={isQualityPanelOpen}
                                onClose={() => setIsQualityPanelOpen(false)}
                            />
                        </ErrorBoundary>

                        <ErrorBoundary compact title="Data Cleaning panel crashed" resetKeys={[isCleaningPanelOpen]}>
                            <DataCleaningPanel
                                data={joinedData.data}
                                columns={joinedData.columns}
                                isOpen={isCleaningPanelOpen}
                                onClose={() => setIsCleaningPanelOpen(false)}
                                onApply={handleCleaningApply}
                            />
                        </ErrorBoundary>

                        <ErrorBoundary compact title="Anonymize panel crashed" resetKeys={[isAnonymizePanelOpen]}>
                            <AnonymizePanel
                                data={filteredData}
                                columns={joinedData.columns}
                                smartTypes={joinedData.smartTypes}
                                isOpen={isAnonymizePanelOpen}
                                onClose={() => setIsAnonymizePanelOpen(false)}
                                onDownload={handleAnonymizedDownload}
                            />
                        </ErrorBoundary>

                        <ErrorBoundary compact title="Decode panel crashed" resetKeys={[isDecodePanelOpen]}>
                            <DecodePanel
                                data={filteredData}
                                columns={joinedData.columns}
                                smartTypes={joinedData.smartTypes}
                                isOpen={isDecodePanelOpen}
                                onClose={() => setIsDecodePanelOpen(false)}
                                onApply={handleDecodeApply}
                                onDownload={handleDecodeDownload}
                            />
                        </ErrorBoundary>

                        {/* Action Bar */}
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                            <button
                                onClick={handleClearAll}
                                className="text-sm text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 underline transition-colors"
                            >
                                ← Clear all tables
                            </button>

                            <div className="flex items-center gap-3 flex-wrap justify-center">
                                {/* Join Status */}
                                {joins.length > 0 && (
                                    <div className="text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 px-3 py-1.5 rounded-full font-medium">
                                        {joins.length} join{joins.length > 1 ? 's' : ''} active
                                    </div>
                                )}

                                {/* Premium Feature Buttons */}
                                <button
                                    onClick={() => setIsQualityPanelOpen(true)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-medium hover:bg-emerald-200 dark:hover:bg-emerald-900/50 transition-colors"
                                >
                                    <Shield size={14} />
                                    Data Quality
                                </button>

                                <button
                                    onClick={() => setIsCleaningPanelOpen(true)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-lg text-xs font-medium hover:bg-violet-200 dark:hover:bg-violet-900/50 transition-colors"
                                >
                                    <Sparkles size={14} />
                                    Clean Data
                                </button>

                                {/* View Toggles */}
                                <div className="bg-white dark:bg-gray-800 p-1 rounded-lg border border-gray-200 dark:border-gray-700 flex items-center">
                                    <button
                                        onClick={() => setActiveTab('table')}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'table' ? 'bg-gray-100 dark:bg-gray-700 text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
                                    >
                                        <TableIcon size={16} /> Table
                                    </button>
                                    <button
                                        onClick={() => setActiveTab('charts')}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'charts' ? 'bg-gray-100 dark:bg-gray-700 text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
                                    >
                                        <LayoutGrid size={16} /> Charts
                                    </button>
                                    <button
                                        onClick={() => setActiveTab('pivot')}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'pivot' ? 'bg-gray-100 dark:bg-gray-700 text-blue-600 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
                                    >
                                        <Grid3X3 size={16} /> Pivot
                                    </button>
                                </div>

                                <button
                                    onClick={() => handleDownload()}
                                    disabled={filteredData.length === 0}
                                    className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Download size={18} />
                                    Download CSV
                                </button>

                                <button
                                    onClick={() => setIsAnonymizePanelOpen(true)}
                                    disabled={filteredData.length === 0}
                                    className="flex items-center gap-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white px-4 py-2 rounded-lg font-medium shadow-lg shadow-orange-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <ShieldCheck size={18} />
                                    Combine & Anonymize
                                </button>

                                <button
                                    onClick={() => setIsDecodePanelOpen(true)}
                                    disabled={filteredData.length === 0}
                                    className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-4 py-2 rounded-lg font-medium shadow-lg shadow-violet-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Unlock size={18} />
                                    Decode Column
                                </button>
                            </div>
                        </div>

                        {/* Column Statistics Panel */}
                        {activeTab === 'table' && (
                            <ErrorBoundary compact title="Statistics crashed" resetKeys={[activeTable, filteredData.length]}>
                                <ColumnStatistics
                                    data={filteredData}
                                    types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                    isOpen={isStatsOpen}
                                    onToggle={() => setIsStatsOpen(!isStatsOpen)}
                                />
                            </ErrorBoundary>
                        )}

                        {/* Filter Builder */}
                        <section className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden transition-colors">
                            <div className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex items-center justify-between">
                                <h2 className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                                    <Filter size={18} />
                                    Filter Records
                                </h2>
                                <div className="flex items-center gap-4">
                                    <button
                                        type="button"
                                        onClick={() => setIsCaseSensitive(!isCaseSensitive)}
                                        className={cn(
                                            "text-xs px-2 py-1 rounded border transition-colors flex items-center gap-1.5 font-medium",
                                            isCaseSensitive
                                                ? "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/40 dark:border-blue-800 dark:text-blue-300"
                                                : "bg-white border-gray-200 text-gray-500 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700"
                                        )}
                                        title="Match Case Sensitivity"
                                    >
                                        <div className={cn("w-2 h-2 rounded-full", isCaseSensitive ? "bg-blue-500" : "bg-gray-300 dark:bg-gray-600")} />
                                        Match Case
                                    </button>
                                    <div className="text-sm text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 px-3 py-1 rounded border border-gray-200 dark:border-gray-700">
                                        {isFiltering ? (
                                            <span className="text-blue-600 dark:text-blue-400">Filtering…</span>
                                        ) : (
                                            <>
                                                <span className="font-semibold text-gray-800 dark:text-gray-100">
                                                    {filteredData.length.toLocaleString()}
                                                </span>{' '}
                                                matches found
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="p-6">
                                <FilterGroup
                                    node={filterTree}
                                    columns={joins.length > 0 ? allColumnsWithTables.map(c => c.fullName) : joinedData.columns}
                                    types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                    addCondition={addCondition}
                                    addGroup={addGroup}
                                    removeNode={removeNode}
                                    updateNode={updateNode}
                                    columnUniqueValues={columnUniqueValues}
                                />
                            </div>
                        </section>

                        {/* Content Area — isolated per view */}
                        <section className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <ErrorBoundary
                                title={
                                    activeTab === 'table'
                                        ? 'Table view crashed'
                                        : activeTab === 'charts'
                                          ? 'Charts view crashed'
                                          : 'Pivot view crashed'
                                }
                                resetKeys={[activeTab, activeTable, filteredData.length]}
                                message="Try switching views or adjusting filters. Your tables are still loaded."
                            >
                                {activeTab === 'table' ? (
                                    <DataTable
                                        data={filteredData}
                                        types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                        smartTypes={joinedData.smartTypes}
                                    />
                                ) : activeTab === 'charts' ? (
                                    <ChartsView
                                        data={filteredData}
                                        columns={joinedData.columns}
                                        types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                    />
                                ) : (
                                    <PivotTable
                                        data={filteredData}
                                        columns={joinedData.columns}
                                        types={joins.length > 0 ? allTypesWithTables : joinedData.types}
                                    />
                                )}
                            </ErrorBoundary>
                        </section>
                    </div>
                )}
            </main>
            {showLeaveConfirm && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-in fade-in duration-200"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="leave-confirm-title"
                >
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md mx-4 overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                            <h2 id="leave-confirm-title" className="text-lg font-semibold text-gray-800 dark:text-gray-100">
                                Leave this page?
                            </h2>
                        </div>
                        <div className="px-6 py-4 text-sm text-gray-600 dark:text-gray-300 space-y-2">
                            <p>Going back will clear your current tables, joins, and filters.</p>
                            <p>Do you want to stay and keep your progress?</p>
                        </div>
                        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={handleStayOnPage}
                                className="px-4 py-2 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                            >
                                Stay
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmLeave}
                                className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                            >
                                Leave
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function App() {
    return (
        <ToastProvider>
            <ErrorBoundary
                title="Application error"
                message="The app hit an unexpected error. Try reloading the page. Unsaved in-browser data may be lost."
            >
                <AppContent />
            </ErrorBoundary>
        </ToastProvider>
    );
}

export default App;
