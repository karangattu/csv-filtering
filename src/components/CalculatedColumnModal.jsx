import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { X, Calculator, Plus, HelpCircle, Check, AlertCircle, Sparkles } from 'lucide-react';
import { validateFormula, evaluateFormula } from '../lib/formulaEvaluator';
import { useFocusTrap } from '../hooks/useFocusTrap';

const FORMULA_PRESETS = [
    {
        label: 'Multiply Columns',
        category: 'math',
        desc: 'Calculate total from two columns',
        template: (cols) => {
            const numCols = cols.slice(0, 2);
            return numCols.length >= 2 ? `[${numCols[0]}] * [${numCols[1]}]` : '[ColA] * [ColB]';
        },
    },
    {
        label: 'Calculate Tax / Percent',
        category: 'math',
        desc: 'Multiply by percentage and round to 2 decimals',
        template: (cols) => `ROUND([${cols[0] || 'Amount'}] * 0.08, 2)`,
    },
    {
        label: 'Combine Full Name',
        category: 'text',
        desc: 'Concatenate first and last names',
        template: (cols) => {
            const first = cols.find(c => /first/i.test(c)) || cols[0] || 'First';
            const last = cols.find(c => /last/i.test(c)) || cols[1] || 'Last';
            return `CONCAT([${first}], ' ', [${last}])`;
        },
    },
    {
        label: 'Uppercase Column',
        category: 'text',
        desc: 'Convert text to uppercase',
        template: (cols) => `UPPER([${cols[0] || 'Status'}])`,
    },
    {
        label: 'Conditional Category (IF)',
        category: 'logic',
        desc: 'Assign category based on threshold',
        template: (cols) => `IF([${cols[0] || 'Age'}] >= 18, 'Adult', 'Minor')`,
    },
    {
        label: 'Pass / Fail Status',
        category: 'logic',
        desc: 'Assign status based on score',
        template: (cols) => `IF([${cols[0] || 'Score'}] >= 70, 'Pass', 'Fail')`,
    },
    {
        label: 'Extract Year',
        category: 'date',
        desc: 'Get year number from a date column',
        template: (cols) => {
            const dateCol = cols.find(c => /date|time|created/i.test(c)) || cols[0] || 'Date';
            return `YEAR([${dateCol}])`;
        },
    },
    {
        label: 'Date Difference (Days)',
        category: 'date',
        desc: 'Days between two dates',
        template: (cols) => {
            const dateCols = cols.filter(c => /date|time|created|end|start/i.test(c));
            const end = dateCols[1] || 'End_Date';
            const start = dateCols[0] || 'Start_Date';
            return `DATEDIFF([${end}], [${start}], 'days')`;
        },
    },
    {
        label: 'Fallback Nulls (COALESCE)',
        category: 'logic',
        desc: 'Use fallback value when empty',
        template: (cols) => `COALESCE([${cols[0] || 'Optional'}], 'N/A')`,
    },
];

export function CalculatedColumnModal({
    isOpen,
    onClose,
    columns = [],
    data = [],
    onApply,
}) {
    const [columnName, setColumnName] = useState('');
    const [formula, setFormula] = useState('');
    const [activeCategory, setActiveCategory] = useState('all');
    const inputRef = useRef(null);
    const formulaRef = useRef(null);
    const modalRef = useFocusTrap(isOpen);

    useEffect(() => {
        if (isOpen) {
            let baseName = 'calculated_col';
            let counter = 1;
            while (columns.includes(baseName)) {
                baseName = `calculated_col_${counter++}`;
            }
            setColumnName(baseName);
            setFormula('');
            setTimeout(() => inputRef.current?.focus(), 50);
        }
    }, [isOpen, columns]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const validation = useMemo(() => {
        if (!formula.trim()) return { valid: false, error: 'Enter a formula expression.' };
        return validateFormula(formula, columns);
    }, [formula, columns]);

    const isNameValid = useMemo(() => {
        const trimmed = columnName.trim();
        if (!trimmed) return { valid: false, error: 'Column name cannot be empty.' };
        if (columns.includes(trimmed)) return { valid: false, error: 'A column with this name already exists.' };
        return { valid: true };
    }, [columnName, columns]);

    const previewRows = useMemo(() => {
        if (!data || data.length === 0 || !validation.valid) return [];
        return data.slice(0, 5).map((row, idx) => {
            let result;
            try {
                result = evaluateFormula(formula, row);
            } catch {
                result = null;
            }
            return {
                original: row,
                result,
                rowIndex: idx,
            };
        });
    }, [data, formula, validation.valid]);

    const detectedResultType = useMemo(() => {
        if (previewRows.length === 0) return null;
        for (const p of previewRows) {
            if (p.result !== null && p.result !== undefined) {
                if (typeof p.result === 'number') return 'number';
                if (typeof p.result === 'boolean') return 'boolean';
                return 'string';
            }
        }
        return 'string';
    }, [previewRows]);

    const insertColumn = useCallback((col) => {
        const snippet = `[${col}]`;
        setFormula(prev => {
            if (!prev) return snippet;
            return `${prev} ${snippet}`;
        });
        formulaRef.current?.focus();
    }, []);

    const insertFunction = useCallback((fnSnippet) => {
        setFormula(prev => {
            if (!prev) return fnSnippet;
            return `${prev} ${fnSnippet}`;
        });
        formulaRef.current?.focus();
    }, []);

    const handleApply = useCallback(() => {
        if (!isNameValid.valid || !validation.valid) return;
        onApply(columnName.trim(), formula.trim());
        onClose();
    }, [isNameValid.valid, validation.valid, onApply, columnName, formula, onClose]);

    if (!isOpen) return null;

    const filteredPresets = FORMULA_PRESETS.filter(
        p => activeCategory === 'all' || p.category === activeCategory
    );

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calc-column-title"
        >
            <div
                ref={modalRef}
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-lg">
                            <Calculator size={20} />
                        </div>
                        <div>
                            <h2 id="calc-column-title" className="text-lg font-bold text-gray-900 dark:text-gray-100">
                                Add Calculated Column
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                Create a new column using spreadsheet formulas, math, or logic
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                        aria-label="Close modal"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 space-y-5 overflow-y-auto flex-1 text-sm">
                    {/* Column Name Input */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase mb-1.5">
                            New Column Name
                        </label>
                        <input
                            ref={inputRef}
                            type="text"
                            value={columnName}
                            onChange={(e) => setColumnName(e.target.value)}
                            placeholder="e.g. Total_Amount, Full_Name, Status_Flag"
                            className={`w-full px-3.5 py-2 rounded-lg border text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 outline-none transition-all ${
                                !isNameValid.valid && columnName
                                    ? 'border-red-400 focus:ring-2 focus:ring-red-400'
                                    : 'border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500'
                            }`}
                        />
                        {!isNameValid.valid && columnName && (
                            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                                <AlertCircle size={12} /> {isNameValid.error}
                            </p>
                        )}
                    </div>

                    {/* Formula Input */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase">
                                Formula Expression
                            </label>
                            <span className="text-[11px] text-gray-400">
                                Use <code className="bg-gray-100 dark:bg-gray-700 px-1 py-0.5 rounded">[Column]</code> to reference columns
                            </span>
                        </div>
                        <textarea
                            ref={formulaRef}
                            value={formula}
                            onChange={(e) => setFormula(e.target.value)}
                            rows={3}
                            placeholder="e.g. [Price] * [Quantity]  or  IF([Age] >= 18, 'Adult', 'Minor')"
                            className={`w-full font-mono text-sm px-3.5 py-2.5 rounded-lg border bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 outline-none transition-all ${
                                formula && !validation.valid
                                    ? 'border-red-400 focus:ring-2 focus:ring-red-400'
                                    : 'border-gray-300 dark:border-gray-600 focus:ring-2 focus:ring-blue-500'
                            }`}
                        />
                        {formula && (
                            <div className="mt-1 flex items-center justify-between">
                                {validation.valid ? (
                                    <span className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                        <Check size={14} /> Valid formula expression
                                    </span>
                                ) : (
                                    <span className="text-xs text-red-500 flex items-center gap-1">
                                        <AlertCircle size={14} /> {validation.error}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Available Columns Chips */}
                    <div>
                        <span className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
                            Insert Column Reference:
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-gray-50 dark:bg-gray-900/40 rounded-lg border border-gray-200 dark:border-gray-700">
                            {columns.map(col => (
                                <button
                                    key={col}
                                    type="button"
                                    onClick={() => insertColumn(col)}
                                    className="px-2 py-1 bg-white dark:bg-gray-800 hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:text-blue-600 dark:hover:text-blue-300 text-xs text-gray-700 dark:text-gray-300 rounded border border-gray-200 dark:border-gray-700 transition-colors flex items-center gap-1"
                                >
                                    <Plus size={11} />
                                    {col}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Common Functions Chips */}
                    <div>
                        <span className="block text-xs font-semibold text-gray-600 dark:text-gray-400 mb-1.5">
                            Quick Functions:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                            {['IF()', 'CONCAT()', 'ROUND()', 'UPPER()', 'TRIM()', 'YEAR()', 'DATEDIFF()', 'COALESCE()'].map(fn => (
                                <button
                                    key={fn}
                                    type="button"
                                    onClick={() => insertFunction(fn.replace(')', ''))}
                                    className="px-2 py-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-xs font-mono text-gray-700 dark:text-gray-200 rounded transition-colors"
                                >
                                    {fn}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Preset Templates */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 flex items-center gap-1">
                                <Sparkles size={13} className="text-amber-500" />
                                Preset Templates
                            </span>
                            <div className="flex gap-1 text-[11px]">
                                {['all', 'math', 'text', 'logic', 'date'].map(cat => (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => setActiveCategory(cat)}
                                        className={`px-2 py-0.5 rounded capitalize transition-colors ${
                                            activeCategory === cat
                                                ? 'bg-blue-600 text-white'
                                                : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                                        }`}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                            {filteredPresets.map(preset => (
                                <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => setFormula(preset.template(columns))}
                                    className="p-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-700/50 hover:bg-blue-50/50 dark:hover:bg-blue-900/20 hover:border-blue-300 text-left transition-all group"
                                >
                                    <div className="font-semibold text-xs text-gray-800 dark:text-gray-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                        {preset.label}
                                    </div>
                                    <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                        {preset.desc}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Real-time Preview Table */}
                    {validation.valid && previewRows.length > 0 && (
                        <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                    Sample Preview (First 5 rows)
                                </span>
                                {detectedResultType && (
                                    <span className="text-[10px] px-2 py-0.5 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded font-medium">
                                        Detected type: {detectedResultType}
                                    </span>
                                )}
                            </div>
                            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-gray-50 dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700">
                                        <tr>
                                            <th className="px-3 py-2">Row</th>
                                            {validation.referencedColumns?.slice(0, 3).map(c => (
                                                <th key={c} className="px-3 py-2">{c}</th>
                                            ))}
                                            <th className="px-3 py-2 font-bold text-blue-600 dark:text-blue-400 bg-blue-50/60 dark:bg-blue-900/30">
                                                {columnName || 'Result'}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                        {previewRows.map((p, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                                <td className="px-3 py-1.5 text-gray-400">#{idx + 1}</td>
                                                {validation.referencedColumns?.slice(0, 3).map(c => (
                                                    <td key={c} className="px-3 py-1.5 text-gray-600 dark:text-gray-300">
                                                        {String(p.original[c] ?? '-')}
                                                    </td>
                                                ))}
                                                <td className="px-3 py-1.5 font-semibold text-blue-600 dark:text-blue-300 bg-blue-50/40 dark:bg-blue-900/20">
                                                    {p.result !== null && p.result !== undefined ? String(p.result) : (
                                                        <span className="text-gray-400 italic">null</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleApply}
                        disabled={!isNameValid.valid || !validation.valid}
                        className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                    >
                        <Plus size={16} />
                        Create Column
                    </button>
                </div>
            </div>
        </div>
    );
}
