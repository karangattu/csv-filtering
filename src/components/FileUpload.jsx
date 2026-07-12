import React, { useState, useRef, useId } from 'react';
import Papa from 'papaparse';
import { Upload, Loader2, X } from 'lucide-react';
import { clsx } from 'clsx';
import { normalizeColumnName } from '../lib/utils';
import { LARGE_FILE_WARN_BYTES, formatBytes } from '../lib/memory';

const LARGE_FILE_THRESHOLD = 5 * 1024 * 1024;
const MAX_FILE_SIZE = 100 * 1024 * 1024;

function isCsvFile(file) {
    if (!file) return false;
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) {
        return true;
    }
    const type = (file.type || '').toLowerCase();
    // Browsers often leave type empty or use application/vnd.ms-excel for CSV
    return (
        type === 'text/csv' ||
        type === 'text/tab-separated-values' ||
        type === 'text/plain' ||
        type === 'application/csv' ||
        type === 'application/vnd.ms-excel'
    );
}

function sanitizeTableName(fileName) {
    return fileName
        .replace(/\.(csv|tsv|txt)$/i, '')
        .replace(/[^a-zA-Z0-9_]/g, '_') || 'table';
}

export function FileUpload({ onDataLoaded, compact = false }) {
    const inputId = useId();
    const [isDragOver, setIsDragOver] = useState(false);
    const [error, setError] = useState(null);
    const [warning, setWarning] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [statusMessage, setStatusMessage] = useState('');
    const abortRef = useRef(false);
    const parserRef = useRef(null);
    const loadingRef = useRef(false);
    const fileInputRef = useRef(null);

    const resetInput = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleCancel = (e) => {
        e?.stopPropagation?.();
        abortRef.current = true;
        try {
            parserRef.current?.abort?.();
        } catch {
            // ignore
        }
        parserRef.current = null;
        loadingRef.current = false;
        setIsLoading(false);
        setProgress(0);
        setStatusMessage('');
        setError('Upload cancelled.');
        resetInput();
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!isLoading) setIsDragOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDragOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragOver(false);
        setError(null);
        setWarning(null);

        if (loadingRef.current) return;

        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            processFile(e.dataTransfer.files[0]);
        }
    };

    const handleChange = (e) => {
        e.preventDefault();
        setError(null);
        setWarning(null);
        if (loadingRef.current) return;
        if (e.target.files && e.target.files[0]) {
            processFile(e.target.files[0]);
        }
    };

    const processFile = (file) => {
        if (loadingRef.current) {
            setError('Already processing a file. Cancel or wait for it to finish.');
            return;
        }

        if (!isCsvFile(file)) {
            setError('Please upload a valid CSV file (.csv, .tsv, or .txt).');
            resetInput();
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            setError(`File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.`);
            resetInput();
            return;
        }

        if (file.size > LARGE_FILE_WARN_BYTES) {
            setWarning(
                `Large file (${formatBytes(file.size)}). Parsing may use substantial memory. Consider filtering the CSV first if the tab becomes slow.`
            );
        } else {
            setWarning(null);
        }

        loadingRef.current = true;
        setIsLoading(true);
        setProgress(0);
        setError(null);
        abortRef.current = false;

        const isLargeFile = file.size > LARGE_FILE_THRESHOLD;
        const tableName = sanitizeTableName(file.name);

        if (isLargeFile) {
            parseWithStreaming(file, tableName);
        } else {
            parseSmallFile(file, tableName);
        }
    };

    const finishWithError = (message) => {
        loadingRef.current = false;
        setIsLoading(false);
        setProgress(0);
        setStatusMessage('');
        setError(message);
        resetInput();
    };

    const finishWithData = (data, tableName) => {
        loadingRef.current = false;
        setIsLoading(false);
        setProgress(100);
        setStatusMessage('');
        resetInput();
        onDataLoaded(data, tableName);
    };

    const parseSmallFile = (file, tableName) => {
        setStatusMessage('Parsing CSV...');
        // Yield so the loading UI paints before the synchronous parse blocks
        setTimeout(() => {
            if (abortRef.current) {
                finishWithError('Upload cancelled.');
                return;
            }

            Papa.parse(file, {
                header: true,
                skipEmptyLines: 'greedy',
                transformHeader: normalizeColumnName,
                delimitersToGuess: [',', '\t', '|', ';'],
                complete: (results) => {
                    if (abortRef.current) {
                        finishWithError('Upload cancelled.');
                        return;
                    }

                    const criticalErrors = (results.errors || []).filter(
                        (e) => e.type === 'Quotes' || e.type === 'FieldMismatch'
                    );
                    const criticalRatio =
                        results.data?.length > 0
                            ? criticalErrors.length / Math.max(results.data.length, 1)
                            : criticalErrors.length > 0
                              ? 1
                              : 0;

                    // Fail hard if quotes are broken or mismatches dominate the file
                    if (criticalErrors.some((e) => e.type === 'Quotes') || criticalRatio > 0.1) {
                        console.error('Parse errors:', criticalErrors);
                        finishWithError(
                            `CSV parsing failed: ${criticalErrors[0]?.message || 'invalid format'}`
                        );
                        return;
                    }

                    if (criticalErrors.length > 0) {
                        console.warn('Non-fatal parse issues:', criticalErrors);
                        setWarning(
                            `Parsed with ${criticalErrors.length} field warning(s). Check the first issue: ${criticalErrors[0].message}`
                        );
                    }

                    if (results.data && results.data.length > 0) {
                        finishWithData(results.data, tableName);
                    } else {
                        finishWithError('The CSV file appears to be empty or has no valid data rows.');
                    }
                },
                error: (err) => {
                    finishWithError(`Error parsing file: ${err.message}`);
                },
            });
        }, 50);
    };

    const parseWithStreaming = (file, tableName) => {
        const rows = [];
        let rowCount = 0;
        const fileSize = file.size;
        let bytesRead = 0;
        let fatalError = null;

        setStatusMessage('Processing large file...');

        const parser = Papa.parse(file, {
            header: true,
            skipEmptyLines: 'greedy',
            transformHeader: normalizeColumnName,
            delimitersToGuess: [',', '\t', '|', ';'],
            worker: true,
            chunk: (results, p) => {
                parserRef.current = p;

                if (abortRef.current) {
                    p.abort();
                    return;
                }

                const criticalErrors = (results.errors || []).filter(
                    (e) => e.type === 'Quotes' || e.type === 'FieldMismatch'
                );
                if (criticalErrors.some((e) => e.type === 'Quotes')) {
                    fatalError = criticalErrors[0].message;
                    p.abort();
                    return;
                }
                if (criticalErrors.length > 0) {
                    console.warn('Chunk parse warnings:', criticalErrors);
                }

                rows.push(...results.data);
                rowCount += results.data.length;

                bytesRead += results.data.reduce((acc, row) => acc + JSON.stringify(row).length, 0);

                const estimatedProgress = Math.min(95, Math.round((bytesRead / fileSize) * 100));
                setProgress(estimatedProgress);
                setStatusMessage(`Processing... ${rowCount.toLocaleString()} rows`);
            },
            complete: () => {
                parserRef.current = null;

                if (abortRef.current) {
                    finishWithError('Upload cancelled.');
                    return;
                }

                if (fatalError) {
                    finishWithError(`CSV parsing failed: ${fatalError}`);
                    return;
                }

                if (rows.length > 0) {
                    finishWithData(rows, tableName);
                } else {
                    finishWithError('The CSV file appears to be empty or has no valid data rows.');
                }
            },
            error: (err) => {
                parserRef.current = null;
                if (abortRef.current) {
                    finishWithError('Upload cancelled.');
                    return;
                }
                finishWithError(`Error parsing file: ${err.message}`);
            },
        });

        parserRef.current = parser;
    };

    const openPicker = () => {
        if (isLoading) return;
        fileInputRef.current?.click();
    };

    return (
        <div
            className={clsx(
                'border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-all duration-300 relative overflow-hidden',
                compact ? 'p-6' : 'p-10',
                isDragOver
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 scale-[1.02]'
                    : 'border-gray-300 dark:border-gray-700 hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-800 bg-white dark:bg-gray-800'
            )}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={openPicker}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openPicker();
                }
            }}
            aria-label="Upload CSV file"
        >
            {isLoading && (
                <div
                    className="absolute inset-0 bg-white/80 dark:bg-gray-900/80 flex items-center justify-center z-10 backdrop-blur-sm pointer-events-auto"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex flex-col items-center gap-3 w-full max-w-xs px-4">
                        <Loader2 className="animate-spin text-blue-600" size={32} />
                        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                            {statusMessage}
                        </span>
                        {progress > 0 && (
                            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                                <div
                                    className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        )}
                        {progress > 0 && (
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                {progress}% complete
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={handleCancel}
                            className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                        >
                            <X size={14} />
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            <input
                id={inputId}
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                className="hidden"
                onChange={handleChange}
                disabled={isLoading}
            />

            <div className="bg-blue-100 dark:bg-blue-900/30 p-4 rounded-full mb-4">
                <Upload className="text-blue-600 dark:text-blue-400" size={compact ? 24 : 32} />
            </div>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100 mb-2">
                Upload your CSV
            </h3>
            <p className="text-gray-500 dark:text-gray-400 text-center max-w-sm">
                Drag and drop your file here, or click to browse.
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                Supports files up to {MAX_FILE_SIZE / (1024 * 1024)}MB
            </p>
            {warning && (
                <div className="mt-4 text-amber-700 dark:text-amber-300 text-sm font-medium bg-amber-50 dark:bg-amber-900/20 px-4 py-2 rounded max-w-md text-center">
                    {warning}
                </div>
            )}
            {error && (
                <div className="mt-4 text-red-500 text-sm font-medium bg-red-50 dark:bg-red-900/20 px-4 py-2 rounded max-w-md text-center">
                    {error}
                </div>
            )}
        </div>
    );
}
