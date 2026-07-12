import React, { useState, useMemo, useCallback } from 'react';
import { X, Download, Merge, Check } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { CombineColumnsSection, resolveCombineRules } from './CombineColumnsSection';
import { applyCombineRules } from '../lib/utils';

export function DownloadOptionsModal({ data, columns, isOpen, onClose, onDownload }) {
    const [combineRules, setCombineRules] = useState([]);
    const [showPreview, setShowPreview] = useState(true);

    const handleEscape = useCallback(() => onClose(), [onClose]);
    const modalRef = useFocusTrap(isOpen, { onEscape: handleEscape });

    const validRules = useMemo(() => resolveCombineRules(combineRules), [combineRules]);
    const hasCombineRules = validRules.length > 0;

    const previewData = useMemo(() => {
        if (!data || data.length === 0) return [];
        const preview = data.slice(0, 5);
        return applyCombineRules(preview, validRules);
    }, [data, validRules]);

    const previewColumns = useMemo(() => {
        let cols = [...columns];
        validRules.forEach(rule => {
            if (rule.removeSources) {
                cols = cols.filter(c => !rule.sourceColumns.includes(c));
            }
        });
        validRules.forEach(rule => {
            cols.push(rule.outputName);
        });
        return cols;
    }, [columns, validRules]);

    const handleDownload = () => {
        const finalData = applyCombineRules(data, validRules);
        onDownload(finalData);
        setCombineRules([]);
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-options-title"
        >
            <div
                ref={modalRef}
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
            >
                {/* Header */}
                <div className="bg-gradient-to-r from-green-500 to-emerald-500 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-white/20 p-2 rounded-lg" aria-hidden="true">
                            <Merge className="text-white" size={24} />
                        </div>
                        <div>
                            <h2 id="download-options-title" className="text-xl font-bold text-white">Combine & Download</h2>
                            <p className="text-white/80 text-sm">Merge columns with a delimiter before downloading</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white hover:bg-white/20 p-2 rounded-lg transition-colors"
                        aria-label="Close download options"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Combine Columns Section */}
                    <CombineColumnsSection
                        columns={columns}
                        rules={combineRules}
                        onRulesChange={setCombineRules}
                        accentColor="blue"
                    />

                    {/* Preview Section */}
                    {hasCombineRules && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                                    Preview (First 5 rows)
                                </h3>
                                <button
                                    onClick={() => setShowPreview(!showPreview)}
                                    className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                                >
                                    {showPreview ? 'Hide' : 'Show'} Preview
                                </button>
                            </div>

                            {showPreview && previewData.length > 0 && (
                                <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                                <tr>
                                                    {previewColumns.map(col => {
                                                        const isCombined = validRules.some(r => r.outputName === col);
                                                        return (
                                                            <th
                                                                key={col}
                                                                className={`px-4 py-2 text-left font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap ${isCombined ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                                                            >
                                                                <div className="flex items-center gap-2">
                                                                    {col}
                                                                    {isCombined && (
                                                                        <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded-full font-medium">
                                                                            combined
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </th>
                                                        );
                                                    })}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                                {previewData.map((row, i) => (
                                                    <tr key={i} className="bg-white dark:bg-gray-800">
                                                        {previewColumns.map(col => {
                                                            const isCombined = validRules.some(r => r.outputName === col);
                                                            return (
                                                                <td
                                                                    key={`${i}-${col}`}
                                                                    className={`px-4 py-2 text-gray-600 dark:text-gray-300 whitespace-nowrap ${isCombined ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
                                                                >
                                                                    {row[col] ?? '-'}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="border-t border-gray-200 dark:border-gray-700 px-6 py-4 flex items-center justify-between gap-4 bg-gray-50 dark:bg-gray-900/50">
                    <div className="text-sm text-gray-500 dark:text-gray-400">
                        {hasCombineRules ? (
                            <span className="flex items-center gap-2">
                                <Check size={16} className="text-green-500" />
                                {validRules.length} combine rule{validRules.length > 1 ? 's' : ''} will be applied
                            </span>
                        ) : (
                            <span>No combine rules — will download as-is</span>
                        )}
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={onClose}
                            className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleDownload}
                            className="flex items-center gap-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white px-5 py-2 rounded-lg font-medium shadow-lg shadow-green-500/30 transition-all"
                        >
                            <Download size={18} />
                            {hasCombineRules ? 'Download Combined CSV' : 'Download CSV'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
