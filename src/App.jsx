import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { FileUpload } from './components/FileUpload';
import { DataTable } from './components/DataTable';
import { FilterPanel } from './components/FilterPanel';
import { ChartsView } from './components/ChartsView';
import { ThemeToggle } from './components/ThemeToggle';
import { TableManager } from './components/TableManager';
import { JoinConfig } from './components/JoinConfig';
import { OverviewPanel } from './components/OverviewPanel';
import { ToolsMenu } from './components/ToolsMenu';
import { GuideDialog } from './components/GuideDialog';
import { WelcomeScreen } from './components/WelcomeScreen';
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
import { buildInsights, profileDataset } from './lib/insights';
import { createSampleData, SAMPLE_TABLE_NAME } from './lib/sampleData';
import { LARGE_TABLE_ROWS } from './lib/memory';
import { cipherDecode, isCipherEncoded } from './lib/utils';
import {
    Filter,
    BarChart3,
    CircleHelp,
    Lightbulb,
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

const VIEWS = [
    { id: 'overview', label: 'Overview', icon: Lightbulb, hint: 'What is in this data' },
    { id: 'table', label: 'Table', icon: TableIcon, hint: 'Browse, search, and sort rows' },
    { id: 'charts', label: 'Charts', icon: BarChart3, hint: 'Compare groups and see trends' },
    { id: 'pivot', label: 'Pivot', icon: Grid3X3, hint: 'Summarize one column by another' },
];

function AppContent() {
    const [activeTab, setActiveTab] = useState('table');
    const [isJoinConfigOpen, setIsJoinConfigOpen] = useState(false);
    const [isCaseSensitive, setIsCaseSensitive] = useState(false);
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [sessionRestored, setSessionRestored] = useState(false);

    const [isGuideOpen, setIsGuideOpen] = useState(false);
    const [tableView, setTableView] = useState({ rows: [], source: null });
    const [isQualityPanelOpen, setIsQualityPanelOpen] = useState(false);
    const [isCleaningPanelOpen, setIsCleaningPanelOpen] = useState(false);
    const [isAnonymizePanelOpen, setIsAnonymizePanelOpen] = useState(false);
    const [isDecodePanelOpen, setIsDecodePanelOpen] = useState(false);
    const [isCalcColumnOpen, setIsCalcColumnOpen] = useState(false);

    const { filterTree, addCondition, addGroup, removeNode, updateNode, setFilterTree, setFieldFilter, clearFilters } =
        useFilter();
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
        (decodedRows, column, key) => {
            if (!activeTable || !tables[activeTable]) return;
            const currentData = tables[activeTable].data;
            // The panel only sees filtered rows; decode the whole table so hidden rows are kept.
            const decodedData =
                column in (currentData[0] || {})
                    ? currentData.map((row) =>
                          isCipherEncoded(row[column]) ? { ...row, [column]: cipherDecode(row[column], key) } : row
                      )
                    : decodedRows;
            saveToHistory(activeTable, currentData, decodedData, 'Decode Column');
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

    const handleLoadSample = useCallback(() => {
        handleDataLoaded(createSampleData(), SAMPLE_TABLE_NAME);
        setActiveTab('overview');
    }, [handleDataLoaded]);

    const handleFilterFromView = useCallback(
        (field, conditions) => {
            setFieldFilter(field, conditions);
            setActiveTab('table');
        },
        [setFieldFilter]
    );

    const handleInsightAction = useCallback(
        (action) => {
            if (action.type === 'clean') setIsCleaningPanelOpen(true);
            else if (action.type === 'quality') setIsQualityPanelOpen(true);
            else handleFilterFromView(action.field, action.conditions);
        },
        [handleFilterFromView]
    );

    const handleTableViewChange = useCallback((rows, source) => {
        setTableView({ rows, source });
    }, []);

    // On the table view, export what is on screen, including search, sort, and column filters.
    const exportData =
        activeTab === 'table' && tableView.source === filteredData ? tableView.rows : filteredData;

    // The headline is a nicety, so skip it when profiling would slow the table down.
    const headlineInsights = useMemo(() => {
        if (activeTab !== 'table' || filteredData.length > LARGE_TABLE_ROWS) return [];
        return buildInsights(filteredData, profileDataset(filteredData, displayTypes));
    }, [activeTab, filteredData, displayTypes]);

    const hasNoRows = filteredData.length === 0;
    const tools = [
        {
            id: 'clean',
            label: 'Clean Data',
            description: 'Remove duplicates, trim spaces, fix upper and lower case',
            icon: Sparkles,
            onSelect: () => setIsCleaningPanelOpen(true),
        },
        {
            id: 'add-column',
            label: 'Add Column',
            description: 'Calculate a new column from existing ones',
            icon: Calculator,
            onSelect: () => setIsCalcColumnOpen(true),
        },
        {
            id: 'quality',
            label: 'Data Quality',
            description: 'Check each column for blanks and unusual values',
            icon: Shield,
            onSelect: () => setIsQualityPanelOpen(true),
            disabled: hasNoRows,
        },
        {
            id: 'anonymize',
            label: 'Combine & Anonymize',
            description: 'Merge columns or hide personal details, then download',
            icon: ShieldCheck,
            onSelect: () => setIsAnonymizePanelOpen(true),
            disabled: hasNoRows,
        },
        {
            id: 'decode',
            label: 'Decode Column',
            description: 'Reverse cipher encoding with the original key',
            icon: Unlock,
            onSelect: () => setIsDecodePanelOpen(true),
            disabled: hasNoRows,
        },
    ];

    const guideTasks = [
        { goal: 'Understand a new file', how: 'Overview lists what stands out and describes every column.', onStart: () => setActiveTab('overview') },
        {
            goal: 'Find specific rows',
            how: 'Add filter conditions, or search across all columns in the table.',
            onStart: () => {
                setActiveTab('table');
                addCondition(filterTree.id);
            },
        },
        { goal: 'Compare groups or see a trend', how: 'Charts can count, total, or average. Select a bar to see its rows.', onStart: () => setActiveTab('charts') },
        { goal: 'Summarize by two columns at once', how: 'Pivot shows, for example, revenue by region and month.', onStart: () => setActiveTab('pivot') },
        { goal: 'Fix messy values or remove duplicates', how: 'Clean Data changes your table. You can undo it.', onStart: () => setIsCleaningPanelOpen(true) },
        { goal: 'Combine two files', how: 'Add a second table, then use Configure Joins to match them on a shared column.', onStart: () => setIsAddingTable(true) },
        { goal: 'Share without personal details', how: 'Combine & Anonymize masks or encodes columns before you download.', onStart: () => setIsAnonymizePanelOpen(true) },
    ];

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
                className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 sm:px-8 py-3 sticky top-0 z-30 transition-colors"
                role="banner"
            >
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-blue-600 p-2 rounded-lg" aria-hidden="true">
                            <Filter className="text-white" size={20} />
                        </div>
                        <h1 className="text-base sm:text-lg leading-tight font-bold text-gray-900 dark:text-gray-50">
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
                        <button
                            type="button"
                            onClick={() => setIsGuideOpen(true)}
                            aria-label="Guide"
                            className="flex items-center gap-1.5 px-2 sm:px-3 py-2 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                        >
                            <CircleHelp size={18} aria-hidden="true" />
                            <span className="hidden sm:inline">Guide</span>
                        </button>
                        <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
                    </div>
                </div>
            </header>

            <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6" role="main">
                {!hasData && <WelcomeScreen onDataLoaded={handleDataLoaded} onLoadSample={handleLoadSample} />}

                {hasData && isAddingTable && (
                    <div className="max-w-2xl mx-auto mt-10">
                        <button
                            onClick={() => setIsAddingTable(false)}
                            className="mb-4 text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 underline"
                        >
                            ← Cancel
                        </button>
                        <FileUpload onDataLoaded={handleDataLoaded} />
                    </div>
                )}

                {hasData && !isAddingTable && (
                    <div className="space-y-4">
                        <TableManager
                            tables={tables}
                            activeTable={activeTable}
                            onSelectTable={setActiveTable}
                            onRemoveTable={removeTable}
                            onRenameTable={handleRenameTable}
                            onAddTable={() => setIsAddingTable(true)}
                            onOpenJoinConfig={() => setIsJoinConfigOpen(true)}
                            onClearAll={() => setShowClearConfirm(true)}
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

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div
                                className="flex items-center p-1 bg-gray-200/70 dark:bg-gray-800 rounded-lg overflow-x-auto max-w-full"
                                role="group"
                                aria-label="View"
                            >
                                {VIEWS.map(({ id, label, icon: Icon, hint }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setActiveTab(id)}
                                        aria-pressed={activeTab === id}
                                        title={hint}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === id ? 'bg-white dark:bg-gray-700 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'}`}
                                    >
                                        <Icon size={16} aria-hidden="true" /> {label}
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                {joins.length > 0 && (
                                    <div className="text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 px-3 py-1.5 rounded-full font-medium">
                                        {joins.length} join{joins.length > 1 ? 's' : ''} active
                                    </div>
                                )}
                                <ToolsMenu tools={tools} />
                                <ExportDropdown
                                    data={exportData}
                                    activeTable={activeTable}
                                    tables={tables}
                                    onSuccess={(msg) => toast.success(msg)}
                                />
                            </div>
                        </div>

                        <FilterPanel
                            filterTree={filterTree}
                            matchCount={filteredData.length}
                            totalCount={joinedData.data.length}
                            status={isJoining ? 'Joining…' : isFiltering ? 'Filtering…' : null}
                            isCaseSensitive={isCaseSensitive}
                            onToggleCaseSensitive={() => setIsCaseSensitive(!isCaseSensitive)}
                            onClear={clearFilters}
                            columns={displayColumns}
                            types={displayTypes}
                            addCondition={addCondition}
                            addGroup={addGroup}
                            removeNode={removeNode}
                            updateNode={updateNode}
                            columnUniqueValues={columnUniqueValues}
                        />

                        {headlineInsights.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 text-sm text-gray-600 dark:text-gray-300">
                                <Lightbulb size={16} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
                                <span>{headlineInsights[0].title}.</span>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('overview')}
                                    className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                    {headlineInsights.length > 1
                                        ? `See ${headlineInsights.length - 1} more finding${headlineInsights.length > 2 ? 's' : ''}`
                                        : 'See the overview'}
                                </button>
                            </div>
                        )}

                        <section>
                            <ErrorBoundary
                                title={`${VIEWS.find((view) => view.id === activeTab)?.label} view crashed`}
                                resetKeys={[activeTab, activeTable, filteredData.length]}
                                message="Try switching views or adjusting filters. Your tables are still loaded."
                            >
                                {activeTab === 'overview' ? (
                                    <OverviewPanel
                                        data={filteredData}
                                        types={displayTypes}
                                        onFilter={handleFilterFromView}
                                        onAction={handleInsightAction}
                                    />
                                ) : activeTab === 'table' ? (
                                    <DataTable
                                        key={activeTable}
                                        sourceData={joinedData.data}
                                        onViewChange={handleTableViewChange}
                                        onClearFilters={clearFilters}
                                        data={filteredData}
                                        types={displayTypes}
                                        smartTypes={joinedData.smartTypes}
                                    />
                                ) : activeTab === 'charts' ? (
                                    <ChartsView
                                        theme={theme}
                                        onFilter={handleFilterFromView}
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

            <footer className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-4 text-xs text-gray-500 dark:text-gray-400">
                Your data stays in this browser. Version {__APP_VERSION__}
            </footer>

            {isGuideOpen && (
                <GuideDialog tasks={guideTasks} hasData={hasData} onClose={() => setIsGuideOpen(false)} />
            )}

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
