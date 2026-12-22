import React from 'react';
import { Lock, Lightbulb, Filter, BarChart3, Download } from 'lucide-react';
import { FileUpload } from './FileUpload';

const STEPS = [
    { icon: Lightbulb, title: 'See what stands out', text: 'Get a summary with blanks, duplicates, and unusual values pointed out.' },
    { icon: Filter, title: 'Find the rows you need', text: 'Filter, search, clean up, and join files without writing formulas.' },
    { icon: BarChart3, title: 'Chart and summarize', text: 'Compare totals, averages, and trends in a couple of clicks.' },
    { icon: Download, title: 'Share the result', text: 'Hide personal details, then download as CSV, Excel, JSON, or Markdown.' },
];

export function WelcomeScreen({ onDataLoaded, onLoadSample }) {
    return (
        <div className="max-w-4xl mx-auto py-6 sm:py-10 space-y-8">
            <div className="text-center space-y-3">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-gray-50">
                    Get answers from your CSV files
                </h2>
                <p className="flex items-center justify-center gap-2 text-gray-600 dark:text-gray-300">
                    <Lock size={16} className="flex-shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Your data stays in this browser. Nothing is sent to a server.
                </p>
            </div>

            <div className="max-w-2xl mx-auto space-y-4">
                <FileUpload onDataLoaded={onDataLoaded} />
                <p className="text-center text-sm text-gray-600 dark:text-gray-300">
                    No file handy?{' '}
                    <button
                        type="button"
                        onClick={onLoadSample}
                        className="font-medium text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-300"
                    >
                        Try it with sample orders
                    </button>
                </p>
            </div>

            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5 pt-4 border-t border-gray-200 dark:border-gray-700">
                {STEPS.map(({ icon: Icon, title, text }) => (
                    <li key={title}>
                        <Icon size={20} className="mb-2 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-100">{title}</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{text}</p>
                    </li>
                ))}
            </ul>
        </div>
    );
}
