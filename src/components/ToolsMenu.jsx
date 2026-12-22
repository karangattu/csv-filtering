import React, { useState, useRef, useEffect } from 'react';
import { Wrench, ChevronDown } from 'lucide-react';

/**
 * One menu for every data tool, each with a plain description of what it does.
 */
export function ToolsMenu({ tools }) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        menuRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus();

        const handleClickOutside = (e) => {
            if (!containerRef.current?.contains(e.target)) setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const close = () => {
        setIsOpen(false);
        // The clicked item is about to unmount; give dialogs somewhere to return focus to.
        triggerRef.current?.focus();
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            close();
            return;
        }
        if (e.key === 'Tab') {
            setIsOpen(false);
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const items = [...menuRef.current.querySelectorAll('[role="menuitem"]:not([disabled])')];
        const current = items.indexOf(document.activeElement);
        const next = {
            ArrowDown: (current + 1) % items.length,
            ArrowUp: (current - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1,
        }[e.key];
        items[next]?.focus();
    };

    return (
        <div ref={containerRef} className="relative">
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                className="flex items-center gap-2 px-3.5 py-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
                <Wrench size={16} aria-hidden="true" />
                Tools
                <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {isOpen && (
                <div
                    ref={menuRef}
                    role="menu"
                    aria-label="Data tools"
                    onKeyDown={handleKeyDown}
                    className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 z-40 p-1.5"
                >
                    {tools.map(({ id, label, description, icon: Icon, onSelect, disabled }) => (
                        <button
                            key={id}
                            type="button"
                            role="menuitem"
                            tabIndex={-1}
                            disabled={disabled}
                            onClick={() => {
                                close();
                                onSelect();
                            }}
                            className="w-full flex items-start gap-3 px-3 py-2.5 text-left rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Icon size={18} className="mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                            <span>
                                <span className="block text-sm font-medium text-gray-800 dark:text-gray-100">{label}</span>
                                <span className="block text-xs text-gray-500 dark:text-gray-400">{description}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
