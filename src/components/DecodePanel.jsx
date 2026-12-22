import React, { useState, useMemo, useCallback } from 'react';
import { X, Unlock, Download, Eye, EyeOff, AlertTriangle, KeyRound, RefreshCw, Check } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { cipherDecode, isCipherEncoded } from '../lib/utils';

export function DecodePanel({ data, columns, smartTypes, isOpen, onClose, onApply, onDownload }) {
    const [selectedColumn, setSelectedColumn] = useState('');
    const [decodeKey, setDecodeKey] = useState('');
    const [showPreview, setShowPreview] = useState(true);

    const handleEscape = useCallback(() => onClose(), [onClose]);
    const modalRef = useFocusTrap(isOpen, { onEscape: handleEscape });

    // Detect columns that appear to contain cipher-encoded values
    const encodedColumns = useMemo(() => {
        if (!data || data.length === 0) return [];
        return columns.filter(col => {
            const sample = data.slice(0, 20);
            return sample.some(row => {
                const val = row[col];
                return val !== null && val !== undefined && val !== '' && isCipherEncoded(val);
            });
        });
    }, [data, columns]);

    const hasEncodedColumns = encodedColumns.length > 0;

    const previewData = useMemo(() => {
        if (!data || data.length === 0 || !selectedColumn || !decodeKey) return [];

        const preview = data.slice(0, 10).map(row => {
            const newRow = { ...row };
            if (isCipherEncoded(row[selectedColumn])) {
                newRow[selectedColumn] = cipherDecode(row[selectedColumn], decodeKey);
            }
            return newRow;
        });

        return preview;
    }, [data, selectedColumn, decodeKey]);

    const handleDecodeDownload = () => {
        if (!data || !selectedColumn || !decodeKey) return;

        const decodedData = data.map(row => {
            const newRow = { ...row };
            if (isCipherEncoded(row[selectedColumn])) {
                newRow[selectedColumn] = cipherDecode(row[selectedColumn], decodeKey);
            }
            return newRow;
        });

        onDownload(decodedData);
        onClose();
    };

    const handleApplyInPlace = () => {
        if (!data || !selectedColumn || !decodeKey) return;

        const decodedData = data.map(row => {
            const newRow = { ...row };
            if (isCipherEncoded(row[selectedColumn])) {
                newRow[selectedColumn] = cipherDecode(row[selectedColumn], decodeKey);
            }
            return newRow;
        });

        onApply(decodedData, selectedColumn, decodeKey);
        onClose();
    };

    if (!isOpen) return null;

    const canDecode = selectedColumn && decodeKey;

    return (
        <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="decode-panel-title"
        >
            <div
                ref={modalRef}
                className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
            >
                {/* Header */}
                <div className="bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="bg-white/20 p-2 rounded-lg" aria-hidden="true">
                            <Unlock className="text-white" size={24} />
                        </div>
                        <div>
                            <h2 id="decode-panel-title" className="text-xl font-bold text-white">Decode Ciphered Column</h2>
                            <p className="text-white/80 text-sm">Reverse XOR cipher encoding to recover original values</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white hover:bg-white/20 p-2 rounded-lg transition-colors"
                        aria-label="Close decode panel"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Auto-detected encoded columns alert */}
                    {hasEncodedColumns ? (
                        <div className="bg-violet-50 dark:bg-violet-900/20 border border-violet-200 dark:border-violet-800 rounded-xl p-4 flex items-start gap-3">
                            <KeyRound className="text-violet-600 dark:text-violet-400 flex-shrink-0 mt-0.5" size={20} />
                            <div>
                                <h3 className="font-semibold text-violet-800 dark:text-violet-200">
                                    Cipher-Encoded Columns Detected
                                </h3>
                                <p className="text-sm text-violet-700 dark:text-violet-300 mt-1">
                                    We detected <span className="font-medium">{encodedColumns.join(', ')}</span> with the <code className="bg-violet-100 dark:bg-violet-900/40 px-1 py-0.5 rounded text-xs">ENC:</code> prefix.
                                </p>
                                <button
                                    onClick={() => setSelectedColumn(encodedColumns[0])}
                                    className="mt-2 text-sm font-medium text-violet-700 dark:text-violet-300 hover:text-violet-900 dark:hover:text-violet-100 underline"
                                >
                                    Select {encodedColumns[0]}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
                            <AlertTriangle className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" size={20} />
                            <div>
                                <h3 className="font-semibold text-amber-800 dark:text-amber-200">
                                    No Cipher-Encoded Columns Found
                                </h3>
                                <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                                    No columns with the <code className="bg-amber-100 dark:bg-amber-900/40 px-1 py-0.5 rounded text-xs">ENC:</code> prefix were detected in the current data.
                                    You can still decode a column manually by selecting it below if values are enclosed.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Column Selection */}
                    <div className="space-y-2">
                        <label htmlFor="decode-column-select" className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                            <KeyRound size={16} />
                            Select column to decode
                        </label>
                        <select
                            id="decode-column-select"
                            value={selectedColumn}
                            onChange={(e) => setSelectedColumn(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none transition-colors"
                        >
                            <option value="">— Choose a column —</option>
                            {columns.map(col => (
                                <option key={col} value={col}>{col}</option>
                            ))}
                        </select>
                        {selectedColumn && encodedColumns.includes(selectedColumn) && (
                            <span className="text-xs px-2 py-0.5 inline-flex items-center gap-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-full font-medium">
                                <Check size={10} /> Auto-detected
                            </span>
                        )}
                    </div>

                    {/* Key Input */}
                    <div className="space-y-2">
                        <label htmlFor="decode-key-input" className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                            <KeyRound size={16} />
                            Cipher key
                        </label>
                        <div className="relative">
                            <input
                                id="decode-key-input"
                                type="password"
                                value={decodeKey}
                                onChange={(e) => setDecodeKey(e.target.value)}
                                placeholder="Enter the secret key used during encoding"
                                className="w-full px-3 py-2 pr-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-violet-500 focus:border-violet-500 outline-none transition-colors"
                            />
                            <KeyRound size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            The key must match what was used when the column was cipher-encoded.
                        </p>
                    </div>

                    {/* Preview */}
                    {canDecode && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
                                    <Eye size={16} />
                                    Preview (First 10 rows)
                                </h3>
                                <button
                                    onClick={() => setShowPreview(!showPreview)}
                                    className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 flex items-center gap-1"
                                >
                                    {showPreview ? <EyeOff size={14} /> : <Eye size={14} />}
                                    {showPreview ? 'Hide' : 'Show'} Preview
                                </button>
                            </div>

                            {showPreview && previewData.length > 0 && (
                                <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                                <tr>
                                                    {selectedColumn && (
                                                        <th className="px-4 py-2 text-left font-semibold text-violet-700 dark:text-violet-300 whitespace-nowrap bg-violet-50 dark:bg-violet-900/20">
                                                            <div className="flex items-center gap-2">
                                                                {selectedColumn}
                                                                <Unlock size={12} className="text-violet-500" />
                                                            </div>
                                                        </th>
                                                    )}
                                                    {Object.keys(previewData[0] || {}).filter(c => c !== selectedColumn).slice(0, 4).map(col => (
                                                        <th key={col} className="px-4 py-2 text-left font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">
                                                            {col}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                                {previewData.map((row, i) => (
                                                    <tr key={i} className="bg-white dark:bg-gray-800">
                                                        <td className="px-4 py-2 text-gray-600 dark:text-gray-300 whitespace-nowrap bg-violet-50/50 dark:bg-violet-900/10 font-mono text-violet-700 dark:text-violet-300">
                                                            {row[selectedColumn] ?? '-'}
                                                        </td>
                                                        {Object.keys(row).filter(c => c !== selectedColumn).slice(0, 4).map(col => (
                                                            <td key={`${i}-${col}`} className="px-4 py-2 text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                                                {String(row[col] ?? '-')}
                                                            </td>
                                                        ))}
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
                        {canDecode ? (
                            <span className="flex items-center gap-2">
                                <Check size={16} className="text-green-500" />
                                Ready to decode <span className="font-medium text-gray-700 dark:text-gray-200">{selectedColumn}</span>
                            </span>
                        ) : (
                            <span>Select a column and enter a key to decode</span>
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
                            onClick={handleApplyInPlace}
                            disabled={!canDecode}
                            className="flex items-center gap-2 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 hover:bg-violet-200 dark:hover:bg-violet-900/50 px-4 py-2 rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <RefreshCw size={16} />
                            Apply to Table
                        </button>
                        <button
                            onClick={handleDecodeDownload}
                            disabled={!canDecode}
                            className="flex items-center gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-5 py-2 rounded-lg font-medium shadow-lg shadow-violet-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Download size={18} />
                            Download Decoded CSV
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}