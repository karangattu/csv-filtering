import React, { useState, useCallback, useEffect, useRef } from 'react';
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
import { CalculatedColumnModal } from './components/CalculatedColumnModal';
import { ExportDropdown } from './components/ExportDropdown';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ConfirmDialog } from './components/ConfirmDialog';
import { useFilter } from './hooks/useFilter';
import { useDarkMode } from './hooks/useDarkMode';
import { ToastProvider, useToast } from './hooks/useToast';
import { useTables } from './hooks/useTables';
import { useHistory } from './hooks/useHistory';
import { useJoinedData } from './hooks/useJoinedData';
import { saveSession, loadSession, clearSession, estimateSessionBytes, SESSION_SAVE_MAX_BYTES } from './lib/session';
import { evaluateFormulaOnDataset } from './lib/formulaEvaluator';
import { cn } from './lib/utils';
import {
    Filter,
    Download,
    LayoutGrid,
    Table as TableIcon,
    Grid3X3,
    Shield,
    Sparkles,
    ShieldCheck,
    Undo2,
    Redo2,
    Unlock,
    Calculator,
} from 'lucide-react';
import Papa from 'papaparse';

function AppContent() {
    const [activeTab, setActiveTab] = useState('table');
    const [isJoinConfigOpen, setIsJoinConfigOpen] = useState(false);
    const [isCaseSensitive, setIsCaseSensitive] = useState(false);
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [sessionRestored, setSessionRestored] = useState(false);

    const [isStatsOpen, setIsStatsOpen] = useState(false);
    const [isQualityPanelOpen, setIsQualityPanelOpen] = useState(false);
    const [isCleaningPanelOpen, setIsCleaningPanelOpen] = useState(false);
    const [isAnonymizePanelOpen, setIsAnonymizePanelOpen] = useState(false);
    const [isDecodePanelOpen, setIsDecodePanelOpen] = useState(false);
    const [isCalcColumnOpen, setIsCalcColumnOpen] = useState(false);

    const { filterTree, addCondition, addGroup, removeNode, updateNode, setFilterTree } = useFilter();
    const { theme, toggleTheme } = useDarkMode();
    const { toast } = useToast();

    const {
        tables,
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
    } = useTables();

    const onRestore = useCallback(
        (tableName, data) => {
            updateTableData(tableName, data);
        },
        [updateTableData]
    );

    const onSkipHistory = useCallback(
        (message) => {
            toast.warning(message);
        },
        [toast]
    );

    const onHistoryInfo = useCallback(
        (message) => {
            toast.info(message);
        },
        [toast]
    );

    const { canUndo, canRedo, saveToHistory, undo, redo, clearHistory, remapTableName } = useHistory({
        onRestore,
        onSkip: onSkipHistory,
        onInfo: onHistoryInfo,
    });

    const onJoinError = useCallback(
        (message) => {
            toast.error(message);
        },
        [toast]
    );

    const onJoinWarning = useCallback(
        (message) => {
            toast.warning(message);
        },
        [toast]
    );

    const {
        joinedData,
        filteredData,
        isFiltering,
        isJoining,
        allColumnsWithTables,
        allTypesWithTables,
        columnUniqueValues,
        displayTypes,
        displayColumns,
    } = useJoinedData({
        tables,
        tableNames,
        joins,
        activeTable,
        tableAliases,
        filterTree,
        isCaseSensitive,
        onError: onJoinError,
        onWarning: onJoinWarning,
    });

    const shouldConfirmLeave = hasData || isAddingTable;
    const shouldConfirmLeaveRef = useRef(false);
    const popstateHandlerRef = useRef(null);

    const handleConfirmLeave = useCallback(() => {
        setShowLeaveConfirm(false);
        clearSession().catch(() => {});
        const handler = popstateHandlerRef.current;
        if (handler) {
            window.removeEventListener('popstate', handler);
        }
        window.history.go(-2);
    }, []);

    const handleStayOnPage = useCallback(() => {
        setShowLeaveConfirm(false);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                undo();
            }
            if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
                e.preventDefault();
                redo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo]);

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

    // Restore the previous session once on mount
    useEffect(() => {
        let cancelled = false;
        loadSession()
            .then((snapshot) => {
                if (cancelled || !snapshot) return;
                if (hydrateTables(snapshot)) {
                    if (snapshot.filterTree) setFilterTree(snapshot.filterTree);
                    if (typeof snapshot.isCaseSensitive === 'boolean') {
                        setIsCaseSensitive(snapshot.isCaseSensitive);
                    }
                    toast.info('Restored your previous session.');
                }
            })
            .catch((err) => {
                console.warn('Session restore failed:', err);
            })
            .finally(() => {
                if (!cancelled) setSessionRestored(true);
            });
        return () => {
            cancelled = true;
        };
    }, [hydrateTables, setFilterTree, toast]);

    // Persist the session (debounced) whenever the workspace changes
    useEffect(() => {
        if (!sessionRestored) return undefined;
        const timer = setTimeout(() => {
            if (!hasData) {
                clearSession().catch(() => {});
                return;
            }
            if (estimateSessionBytes(tables) > SESSION_SAVE_MAX_BYTES) {
                console.warn('Session too large to persist; skipping save.');
                return;
            }
            saveSession({
                tables,
                activeTable,
                joins,
                tableAliases,
                filterTree,
                isCaseSensitive,
                savedAt: Date.now(),
            }).catch((err) => console.warn('Session save failed:', err));
        }, 800);
        return () => clearTimeout(timer);
    }, [
        sessionRestored,
        hasData,
        tables,
        activeTable,
        joins,
        tableAliases,
        filterTree,
        isCaseSensitive,
    ]);

    useEffect(() => {
        const onError = (event) => {
            const message = event?.error?.message || event?.message || 'Unexpected error';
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

    const handleDataLoaded = useCallback(
        (newData, tableName) => {
            const finalName = addTable(newData, tableName);
            if (finalName !== tableName) {
                toast.info(`A table named "${tableName}" already exists — uploaded as "${finalName}".`);
            }
        },
        [addTable, toast]
    );

    const handleClearAll = useCallback(() => {
        clearAllTables();
        clearHistory();
        clearSession().catch(() => {});
        setFilterTree({ id: 'root', type: 'group', logic: 'AND', children: [] });
        setShowClearConfirm(false);
    }, [clearAllTables, clearHistory, setFilterTree]);

    const handleRenameTable = useCallback(
        (oldName, newName) => {
            const result = renameTable(oldName, newName);
            if (!result.ok) {
                if (result.reason === 'exists') {
                    toast.warning(`A table named "${result.name}" already exists.`);
                } else if (result.reason === 'invalid') {
                    toast.warning('Table names must contain at least one letter or number.');
                }
                return;
            }
            remapTableName(oldName, result.name);
            toast.success(`Renamed "${oldName}" to "${result.name}".`);
        },
        [renameTable, remapTableName, toast]
    );

    const handleCleaningApply = useCallback(
        (cleanedData) => {
            if (!activeTable || !tables[activeTable]) return;
            saveToHistory(activeTable, tables[activeTable].data, cleanedData, 'Data Cleaning');
            updateTableData(activeTable, cleanedData);
            setIsCleaningPanelOpen(false);
        },
        [activeTable, tables, saveToHistory, updateTableData]
    );

    const handleDownload = useCallback(
        (dataToDownload = filteredData, filename) => {
            if (dataToDownload.length === 0) {
                toast.warning('No data to download');
                return;
            }

            const finalName =
                filename || (activeTable ? `${activeTable}_filtered.csv` : 'filtered_data.csv');
            const csv = Papa.unparse(dataToDownload);
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', finalName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            toast.success(`Downloaded ${dataToDownload.length} rows to ${finalName}`);
        },
        [filteredData, toast, activeTable]
    );

    const handleAnonymizedDownload = useCallback(
        (anonymizedData) => {
            const baseName = activeTable ? activeTable.replace(/\.csv$/i, '') : 'data';
            handleDownload(anonymizedData, `${baseName}_anonymized.csv`);
        },
        [handleDownload, activeTable]
    );

    const handleDecodeApply = useCallback(
        (decodedData) => {
            if (!activeTable || !tables[activeTable]) return;
            saveToHistory(activeTable, tables[activeTable].data, decodedData, 'Decode Column');
            updateTableData(activeTable, decodedData);
            toast.success('Column decoded successfully');
        },
        [activeTable, tables, saveToHistory, updateTableData, toast]
    );

    const handleDecodeDownload = useCallback(
        (decodedData) => {
            const baseName = activeTable ? activeTable.replace(/\.csv$/i, '') : 'data';
            handleDownload(decodedData, `${baseName}_decoded.csv`);
        },
        [handleDownload, activeTable]
    );

    const handleCalculatedColumnApply = useCallback(
        (newColName, formula) => {
            if (!activeTable || !tables[activeTable]) return;
            const currentData = tables[activeTable].data;
            const updatedData = evaluateFormulaOnDataset(formula, currentData, newColName);
            saveToHistory(activeTable, currentData, updatedData, 'Calculated Column');
            updateTableData(activeTable, updatedData);
            setIsCalcColumnOpen(false);
            toast.success(`Added calculated column "${newColName}"`);
        },
        [activeTable, tables, saveToHistory, updateTableData, toast]
    );

    return (
        <div
            className={`min-h-screen bg-gray-50 dark:bg-gray-900 flex flex-col font-sans text-gray-900 dark:text-gray-100 transition-colors duration-300`}
        >
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-blue-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
                Skip to main content
            </a>

            <header
                className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-8 py-4 sticky top-0 z-10 transition-colors"
                role="banner"
            >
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
                        {hasData && (
                            <div className="flex items-center gap-1 mr-2 border-r border-gray-200 dark:border-gray-700 pr-3">
                                <button
                                    onClick={undo}
                                    disabled={!canUndo}
                                    className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent transition-colors"
                                    aria-label="Undo (Ctrl+Z)"
                                    title="Undo (Ctrl+Z)"
                                >
                                    <Undo2 size={18} />
                                </button>
                                <button
                                    onClick={redo}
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
                        <TableManager
                            tables={tables}
                            activeTable={activeTable}
                            onSelectTable={setActiveTable}
                            onRemoveTable={removeTable}
                            onRenameTable={handleRenameTable}
                            onAddTable={() => setIsAddingTable(true)}
                            onOpenJoinConfig={() => setIsJoinConfigOpen(true)}
                        />

                        {isJoinConfigOpen && (
                            <ErrorBoundary compact title="Join config crashed" resetKeys={[isJoinConfigOpen]}>
                                <JoinConfig
                                    tables={tables}
                                    joins={joins}
                                    onUpdateJoins={setJoins}
                                    tableAliases={tableAliases}
                                    onUpdateAliases={setTableAliases}
                                    onClose={() => setIsJoinConfigOpen(false)}
                                />
                            </ErrorBoundary>
                        )}

                        <ErrorBoundary compact title="Data Quality panel crashed" resetKeys={[isQualityPanelOpen]}>
                            <DataQualityPanel
                                data={filteredData}
                                types={displayTypes}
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

                        <ErrorBoundary compact title="Calculated column modal crashed" resetKeys={[isCalcColumnOpen]}>
                            <CalculatedColumnModal
                                isOpen={isCalcColumnOpen}
                                onClose={() => setIsCalcColumnOpen(false)}
                                columns={joinedData.columns}
                                data={joinedData.data}
                                onApply={handleCalculatedColumnApply}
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

                        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                            <button
                                onClick={() => setShowClearConfirm(true)}
                                className="text-sm text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 underline transition-colors"
                            >
                                ← Clear all tables
                            </button>

                            <div className="flex items-center gap-3 flex-wrap justify-center">
                                {joins.length > 0 && (
                                    <div className="text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 px-3 py-1.5 rounded-full font-medium">
                                        {joins.length} join{joins.length > 1 ? 's' : ''} active
                                    </div>
                                )}

                                <button
                                    onClick={() => setIsCalcColumnOpen(true)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-medium hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors"
                                >
                                    <Calculator size={14} />
                                    Add Column
                                </button>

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

                                <ExportDropdown
                                    data={filteredData}
                                    activeTable={activeTable}
                                    tables={tables}
                                    onSuccess={(msg) => toast.success(msg)}
                                />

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

                        {activeTab === 'table' && (
                            <ErrorBoundary
                                compact
                                title="Statistics crashed"
                                resetKeys={[activeTable, filteredData.length]}
                            >
                                <ColumnStatistics
                                    data={filteredData}
                                    types={displayTypes}
                                    isOpen={isStatsOpen}
                                    onToggle={() => setIsStatsOpen(!isStatsOpen)}
                                />
                            </ErrorBoundary>
                        )}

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
                                            'text-xs px-2 py-1 rounded border transition-colors flex items-center gap-1.5 font-medium',
                                            isCaseSensitive
                                                ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/40 dark:border-blue-800 dark:text-blue-300'
                                                : 'bg-white border-gray-200 text-gray-500 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                                        )}
                                        title="Match Case Sensitivity"
                                    >
                                        <div
                                            className={cn(
                                                'w-2 h-2 rounded-full',
                                                isCaseSensitive ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'
                                            )}
                                        />
                                        Match Case
                                    </button>
                                    <div className="text-sm text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 px-3 py-1 rounded border border-gray-200 dark:border-gray-700">
                                        {isJoining ? (
                                            <span className="text-blue-600 dark:text-blue-400">Joining…</span>
                                        ) : isFiltering ? (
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
                                    columns={displayColumns}
                                    types={displayTypes}
                                    addCondition={addCondition}
                                    addGroup={addGroup}
                                    removeNode={removeNode}
                                    updateNode={updateNode}
                                    columnUniqueValues={columnUniqueValues}
                                />
                            </div>
                        </section>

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
                                        types={displayTypes}
                                        smartTypes={joinedData.smartTypes}
                                    />
                                ) : activeTab === 'charts' ? (
                                    <ChartsView
                                        data={filteredData}
                                        columns={joinedData.columns}
                                        types={displayTypes}
                                    />
                                ) : (
                                    <PivotTable
                                        data={filteredData}
                                        columns={joinedData.columns}
                                        types={displayTypes}
                                    />
                                )}
                            </ErrorBoundary>
                        </section>
                    </div>
                )}
            </main>

            {showLeaveConfirm && (
                <ConfirmDialog
                    title="Leave this page?"
                    confirmLabel="Leave"
                    cancelLabel="Stay"
                    onConfirm={handleConfirmLeave}
                    onCancel={handleStayOnPage}
                >
                    <p>Going back will clear your current tables, joins, and filters.</p>
                    <p>Do you want to stay and keep your progress?</p>
                </ConfirmDialog>
            )}

            {showClearConfirm && (
                <ConfirmDialog
                    title="Clear all tables?"
                    confirmLabel="Clear all"
                    cancelLabel="Keep tables"
                    onConfirm={handleClearAll}
                    onCancel={() => setShowClearConfirm(false)}
                >
                    <p>This removes every loaded table, all joins, filters, and undo history.</p>
                    <p>Download anything you need first — this cannot be undone.</p>
                </ConfirmDialog>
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
