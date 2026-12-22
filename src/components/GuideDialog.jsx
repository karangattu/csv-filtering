import React, { useCallback } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

/**
 * Task-based help: people pick what they want to do and land in the right place.
 * tasks: [{ goal, how, onStart }], where onStart is omitted until a file is loaded.
 */
export function GuideDialog({ tasks, hasData, onClose }) {
    const handleEscape = useCallback(() => onClose(), [onClose]);
    const modalRef = useFocusTrap(true, { onEscape: handleEscape });

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-title"
        >
            <div ref={modalRef} className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
                <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-start justify-between gap-4">
                    <div>
                        <h2 id="guide-title" className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                            What do you want to do?
                        </h2>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {hasData ? 'Pick a task to go straight to it.' : 'Load a file or the sample data first, then come back here.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                        aria-label="Close guide"
                    >
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>
                <ul className="p-3 overflow-y-auto">
                    {tasks.map(({ goal, how, onStart }) => (
                        <li key={goal}>
                            <button
                                type="button"
                                disabled={!hasData}
                                onClick={() => {
                                    onClose();
                                    onStart();
                                }}
                                className="group w-full flex items-center gap-4 px-3 py-3 text-left rounded-lg enabled:hover:bg-gray-100 dark:enabled:hover:bg-gray-700/60 transition-colors disabled:cursor-default"
                            >
                                <span className="flex-1">
                                    <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{goal}</span>
                                    <span className="block text-sm text-gray-500 dark:text-gray-400">{how}</span>
                                </span>
                                {hasData && <ArrowRight size={16} className="text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400" aria-hidden="true" />}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
