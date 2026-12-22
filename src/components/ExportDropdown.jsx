import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Download, FileSpreadsheet, FileJson, FileText, ChevronDown, Table as TableIcon } from 'lucide-react';
import { exportToCsv, exportToExcel, exportToJson, exportToMarkdown } from '../lib/exportUtils';

export function ExportDropdown({
    data = [],
    activeTable = '',
    tables = {},
    disabled = false,
    onSuccess,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, []);

    const baseName = (activeTable || 'filtered_data').replace(/\.csv$/i, '');

    const handleExport = useCallback((format, option) => {
        setIsOpen(false);
        if (!data || data.length === 0) return;

        let success = false;
        let filename = '';

        if (format === 'csv') {
            filename = `${baseName}_filtered.csv`;
            success = exportToCsv(data, filename);
        } else if (format === 'json') {
            filename = `${baseName}_export.json`;
            success = exportToJson(data, filename);
        } else if (format === 'markdown') {
            filename = `${baseName}_table.md`;
            success = exportToMarkdown(data, filename);
        } else if (format === 'xlsx') {
            if (option === 'all' && tables && Object.keys(tables).length > 1) {
                filename = `${baseName}_workbook.xlsx`;
                const sheets = Object.entries(tables).map(([name, tbl]) => ({
                    name: name.replace(/\.csv$/i, ''),
                    data: tbl.data || [],
                }));
                success = exportToExcel(sheets, filename);
            } else {
                filename = `${baseName}_export.xlsx`;
                success = exportToExcel([{ name: baseName.substring(0, 30), data }], filename);
            }
        }

        if (success && onSuccess) {
            onSuccess(`Exported ${data.length} rows to ${filename}`);
        }
    }, [data, baseName, tables, onSuccess]);

    const hasMultipleTables = tables && Object.keys(tables).length > 1;

    return (
        <div ref={dropdownRef} className="relative inline-block text-left">
            <div className="flex items-center rounded-lg shadow-sm">
                <button
                    type="button"
                    onClick={() => handleExport('csv')}
                    disabled={disabled || data.length === 0}
                    className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-3.5 py-2 rounded-l-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                    <Download size={16} />
                    Download CSV
                </button>
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    disabled={disabled || data.length === 0}
                    aria-expanded={isOpen}
                    aria-label="Export options"
                    className="bg-green-700 hover:bg-green-800 text-white px-2 py-2 rounded-r-lg border-l border-green-800/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <ChevronDown size={16} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
            </div>

            {isOpen && (
                <div
                    className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-50 p-1.5 animate-in fade-in zoom-in-95 duration-150 text-sm"
                    role="menu"
                    aria-orientation="vertical"
                >
                    <div className="px-3 py-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                        Export Formats
                    </div>
                    <p className="px-3 pb-1.5 text-xs text-gray-500 dark:text-gray-400">
                        Saves the {data.length.toLocaleString()} rows you are viewing.
                    </p>

                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport('csv')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                    >
                        <FileText size={16} className="text-green-600" />
                        <div>
                            <div className="font-medium">CSV File (.csv)</div>
                            <div className="text-[11px] text-gray-400">Standard comma-separated text</div>
                        </div>
                    </button>

                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport('xlsx', 'current')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                    >
                        <FileSpreadsheet size={16} className="text-emerald-600" />
                        <div>
                            <div className="font-medium">Excel Workbook (.xlsx)</div>
                            <div className="text-[11px] text-gray-400">Formatted spreadsheet for Excel</div>
                        </div>
                    </button>

                    {hasMultipleTables && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleExport('xlsx', 'all')}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                        >
                            <TableIcon size={16} className="text-indigo-600" />
                            <div>
                                <div className="font-medium">Excel (All Tables Multi-Sheet)</div>
                                <div className="text-[11px] text-gray-400">Each table as a separate sheet</div>
                            </div>
                        </button>
                    )}

                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport('json')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                    >
                        <FileJson size={16} className="text-amber-500" />
                        <div>
                            <div className="font-medium">JSON Array (.json)</div>
                            <div className="text-[11px] text-gray-400">Structured data objects</div>
                        </div>
                    </button>

                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleExport('markdown')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60 rounded-lg transition-colors"
                    >
                        <FileText size={16} className="text-blue-500" />
                        <div>
                            <div className="font-medium">Markdown Table (.md)</div>
                            <div className="text-[11px] text-gray-400">Formatted for GitHub & docs</div>
                        </div>
                    </button>
                </div>
            )}
        </div>
    );
}
