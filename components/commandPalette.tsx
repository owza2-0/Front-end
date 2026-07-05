import React, { useEffect, useMemo, useState } from 'react';
import { CommandIcon, Search, X } from 'lucide-react';

export interface CommandPaletteItem {
    id: string;
    title: string;
    description: string;
    shortcut?: string;
    disabled?: boolean;
    action: () => void | Promise<void>;
}

interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    items: CommandPaletteItem[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onOpenChange, items }) => {
    const [query, setQuery] = useState('');

    useEffect(() => {
        if (!open) {
            setQuery('');
        }
    }, [open]);

    const visibleItems = useMemo(() => {
        const normalized = query.trim().toLowerCase();
        if (!normalized) return items;
        return items.filter((item) =>
            `${item.title} ${item.description}`.toLowerCase().includes(normalized)
        );
    }, [items, query]);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 py-16 backdrop-blur-md">
            <div className="panel-surface w-full max-w-2xl overflow-hidden rounded-[28px] border border-white/10">
                <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                        <CommandIcon className="h-4 w-4" />
                    </div>
                    <label className="flex flex-1 items-center gap-3">
                        <Search className="h-4 w-4 text-slate-500" />
                        <input
                            autoFocus
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Sök efter kommandon, lägen eller workspace-aktioner..."
                            className="focus-ring w-full bg-transparent py-2 text-sm text-slate-50 placeholder:text-slate-500"
                        />
                    </label>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="focus-ring rounded-2xl border border-white/10 p-2 text-slate-400 transition hover:bg-white/5 hover:text-slate-100"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="max-h-[60vh] overflow-auto p-2">
                    {visibleItems.length === 0 ? (
                        <div className="rounded-2xl border border-white/10 px-4 py-6 text-sm text-slate-400">
                            Inga kommandon matchade din sökning.
                        </div>
                    ) : (
                        visibleItems.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                disabled={item.disabled}
                                onClick={async () => {
                                    if (item.disabled) return;
                                    await item.action();
                                    onOpenChange(false);
                                }}
                                className="focus-ring flex w-full items-start justify-between gap-4 rounded-2xl border border-transparent px-4 py-3 text-left transition hover:border-white/10 hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <div className="space-y-1">
                                    <p className="text-sm font-medium text-slate-100">{item.title}</p>
                                    <p className="text-xs leading-5 text-slate-400">
                                        {item.description}
                                    </p>
                                </div>
                                {item.shortcut && (
                                    <span className="rounded-full border border-white/10 bg-slate-900/80 px-2 py-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">
                                        {item.shortcut}
                                    </span>
                                )}
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};
