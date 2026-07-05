import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ArrowRight, FileCode2, Folder, Hash, Search, X } from 'lucide-react';
import { LauncherSearchResult } from '../lib/AgentTypes';
import { resolveLauncherTarget, searchLauncher, updateWorkspaceState } from '../lib/api';
import { useCommandCenter } from '../context/CommandCenterContext';

interface MatrixLauncherProps {
    onPromoteToWorkbench: () => Promise<void> | void;
}

function resultSubtitle(result: LauncherSearchResult) {
    if (result.type === 'content' && result.line) {
        return `${result.displayPath}  LINE ${result.line}`;
    }

    return result.displayPath;
}

export const MatrixLauncher: React.FC<MatrixLauncherProps> = ({ onPromoteToWorkbench }) => {
    const { sessionId, hydrateWorkspaceState, addSystemMessage } = useCommandCenter();
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<LauncherSearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const deferredQuery = useDeferredValue(query);

    useEffect(() => {
        let cancelled = false;
        const normalized = deferredQuery.trim();

        if (normalized.length < 2) {
            setResults([]);
            setSelectedIndex(0);
            setLoading(false);
            return;
        }

        setLoading(true);
        const timeout = window.setTimeout(() => {
            void searchLauncher(normalized)
                .then((nextResults) => {
                    if (cancelled) return;
                    setResults(nextResults);
                    setSelectedIndex(0);
                })
                .catch((error) => {
                    if (cancelled) return;
                    const message = error instanceof Error ? error.message : String(error);
                    addSystemMessage(`Launcher-sokning misslyckades: ${message}`);
                    setResults([]);
                })
                .finally(() => {
                    if (!cancelled) {
                        setLoading(false);
                    }
                });
        }, 110);

        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
        };
    }, [addSystemMessage, deferredQuery]);

    const selectedResult = useMemo(
        () => results[Math.min(selectedIndex, Math.max(results.length - 1, 0))] || null,
        [results, selectedIndex]
    );

    const hideLauncher = () => {
        setQuery('');
        setResults([]);
        setSelectedIndex(0);
        void window.desktopApi?.hideWindow();
    };

    const openResult = async (result: LauncherSearchResult | null) => {
        if (!result) return;

        try {
            const resolved = await resolveLauncherTarget(result.absolutePath);
            const nextState = await updateWorkspaceState({
                sessionId,
                workspacePath: resolved.workspacePath,
                selectedFilePath: resolved.selectedFilePath,
            });

            hydrateWorkspaceState(nextState, { includeMessages: true });
            setQuery('');
            setResults([]);
            setSelectedIndex(0);
            await onPromoteToWorkbench();
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            addSystemMessage(`Kunde inte oppna valt mal: ${message}`);
        }
    };

    return (
        <div className="flex h-screen w-full items-start justify-center bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.22),_transparent_42%),linear-gradient(180deg,_rgba(2,6,23,0.98),_rgba(0,0,0,0.98))] px-6 py-10 font-mono text-emerald-200">
            <div className="w-full max-w-4xl overflow-hidden rounded-[30px] border border-emerald-500/30 bg-black/85 shadow-[0_40px_120px_rgba(0,0,0,0.65)]">
                <div className="border-b border-emerald-500/20 px-5 py-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-emerald-500">
                                MATRIX LAUNCHER
                            </p>
                            <p className="mt-1 text-sm text-emerald-200/75">
                                Sok over hela Desktop och hoppa direkt till ratt projekt eller fil.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={hideLauncher}
                            className="focus-ring rounded-2xl border border-emerald-500/20 p-2 text-emerald-500 transition hover:bg-emerald-500/10 hover:text-emerald-300"
                            aria-label="Stang launcher"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <label className="flex items-center gap-3 rounded-[24px] border border-emerald-500/30 bg-emerald-500/5 px-4 py-3">
                        <Search className="h-5 w-5 shrink-0 text-emerald-400" />
                        <input
                            autoFocus
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Escape') {
                                    event.preventDefault();
                                    hideLauncher();
                                    return;
                                }

                                if (event.key === 'ArrowDown') {
                                    event.preventDefault();
                                    setSelectedIndex((prev) => Math.min(prev + 1, Math.max(results.length - 1, 0)));
                                    return;
                                }

                                if (event.key === 'ArrowUp') {
                                    event.preventDefault();
                                    setSelectedIndex((prev) => Math.max(prev - 1, 0));
                                    return;
                                }

                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void openResult(selectedResult);
                                }
                            }}
                            placeholder="Sok filnamn eller innehall, t.ex. aichat, refund, player_controller..."
                            className="focus-ring w-full bg-transparent text-base text-emerald-100 placeholder:text-emerald-700/60"
                        />
                    </label>
                    <div className="mt-2 flex items-center justify-between px-1 text-[10px] uppercase tracking-[0.2em] text-emerald-600">
                        <span>Desktop launcher</span>
                        <span>Hotkey: Ctrl+M</span>
                    </div>
                </div>

                <div className="grid min-h-[380px] grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
                    <div className="border-r border-emerald-500/15 p-3">
                        {query.trim().length < 2 ? (
                            <div className="flex h-full items-center justify-center rounded-[24px] border border-dashed border-emerald-500/20 bg-emerald-500/[0.03] px-6 text-center text-sm text-emerald-500/70">
                                Skriv minst 2 tecken for att sokningen ska kicka igang.
                            </div>
                        ) : loading ? (
                            <div className="flex h-full items-center justify-center rounded-[24px] border border-dashed border-emerald-500/20 bg-emerald-500/[0.03] px-6 text-center text-sm text-emerald-400">
                                Skannar Desktop...
                            </div>
                        ) : results.length === 0 ? (
                            <div className="flex h-full items-center justify-center rounded-[24px] border border-dashed border-emerald-500/20 bg-emerald-500/[0.03] px-6 text-center text-sm text-emerald-500/70">
                                Ingen traff. Prova filnamn, mappnamn eller en kodfras.
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {results.map((result, index) => {
                                    const active = index === selectedIndex;
                                    return (
                                        <button
                                            key={result.id}
                                            type="button"
                                            onMouseEnter={() => setSelectedIndex(index)}
                                            onClick={() => {
                                                void openResult(result);
                                            }}
                                            className={`focus-ring flex w-full items-start gap-3 rounded-[22px] border px-4 py-3 text-left transition ${
                                                active
                                                    ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-100'
                                                    : 'border-transparent bg-black/25 text-emerald-300 hover:border-emerald-500/20 hover:bg-emerald-500/[0.06]'
                                            }`}
                                        >
                                            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/25 bg-black/45 text-emerald-400">
                                                {result.type === 'content' ? (
                                                    <Hash className="h-4 w-4" />
                                                ) : result.type === 'directory' ? (
                                                    <Folder className="h-4 w-4" />
                                                ) : (
                                                    <FileCode2 className="h-4 w-4" />
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-bold">{result.title}</p>
                                                <p className="mt-1 truncate text-[11px] uppercase tracking-[0.18em] text-emerald-600">
                                                    {resultSubtitle(result)}
                                                </p>
                                                {result.preview && (
                                                    <p className="mt-2 line-clamp-2 text-xs leading-5 text-emerald-200/68">
                                                        {result.preview}
                                                    </p>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col justify-between bg-emerald-500/[0.04] p-5">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-emerald-500">
                                Target lock
                            </p>
                            {selectedResult ? (
                                <div className="mt-4 rounded-[24px] border border-emerald-500/18 bg-black/40 p-4">
                                    <p className="text-base font-bold text-emerald-100">
                                        {selectedResult.title}
                                    </p>
                                    <p className="mt-2 text-xs uppercase tracking-[0.18em] text-emerald-600">
                                        {resultSubtitle(selectedResult)}
                                    </p>
                                    {selectedResult.preview && (
                                        <p className="mt-4 rounded-[18px] border border-emerald-500/12 bg-black/35 p-3 text-xs leading-6 text-emerald-200/72">
                                            {selectedResult.preview}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className="mt-4 rounded-[24px] border border-dashed border-emerald-500/20 bg-black/20 p-4 text-sm text-emerald-500/70">
                                    Ingen target vald an.
                                </div>
                            )}
                        </div>

                        <div className="space-y-3">
                            <button
                                type="button"
                                disabled={!selectedResult}
                                onClick={() => {
                                    void openResult(selectedResult);
                                }}
                                className="focus-ring flex w-full items-center justify-between rounded-[22px] border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-left text-sm font-bold text-emerald-100 transition hover:bg-emerald-500/18 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                Open in Deepflow
                                <ArrowRight className="h-4 w-4" />
                            </button>
                            <p className="text-[11px] leading-5 text-emerald-600">
                                Enter oppnar vald traff. Escape gommer launchern.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
