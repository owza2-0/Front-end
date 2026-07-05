import { useState, useEffect, useCallback } from 'react';
import { ArrowUpFromLine, Check, FileCode, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './ui/button';
import type {
    SandboxReviewResponse,
    SandboxChangeFile,
    SandboxDiffLine,
} from '../../../shared/agent';

interface SandboxPromotionDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onReviewChanges: () => Promise<SandboxReviewResponse>;
    onPromoteChanges: (files: string[]) => Promise<{ ok: boolean; promoted: string[]; skipped: string[]; errors: string[] }>;
}

export const SandboxPromotionDialog: React.FC<SandboxPromotionDialogProps> = ({
    open,
    onOpenChange,
    onReviewChanges,
    onPromoteChanges,
}) => {
    const [loading, setLoading] = useState(false);
    const [promoting, setPromoting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [review, setReview] = useState<SandboxReviewResponse | null>(null);
    const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
    const [expandedFile, setExpandedFile] = useState<string | null>(null);
    const [result, setResult] = useState<{ ok: boolean; promoted: string[]; errors: string[] } | null>(null);

    const loadReview = useCallback(async () => {
        setLoading(true);
        setError(null);
        setReview(null);
        setResult(null);
        try {
            const data = await onReviewChanges();
            setReview(data);
            // Select all files by default
            setSelectedFiles(new Set(data.files.map((f) => f.relativePath)));
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [onReviewChanges]);

    useEffect(() => {
        if (open) {
            void loadReview();
        }
    }, [open, loadReview]);

    const toggleFile = (relPath: string) => {
        setSelectedFiles((prev) => {
            const next = new Set(prev);
            if (next.has(relPath)) {
                next.delete(relPath);
            } else {
                next.add(relPath);
            }
            return next;
        });
    };

    const handlePromote = async () => {
        if (selectedFiles.size === 0) return;
        setPromoting(true);
        setError(null);
        try {
            const data = await onPromoteChanges(Array.from(selectedFiles));
            setResult({ ok: data.ok, promoted: data.promoted, errors: data.errors });
            if (data.ok) {
                // Auto-close after 2 seconds on success
                setTimeout(() => {
                    onOpenChange(false);
                }, 2000);
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            setError(msg);
        } finally {
            setPromoting(false);
        }
    };

    const selectAll = () => {
        if (!review) return;
        setSelectedFiles(new Set(review.files.map((f) => f.relativePath)));
    };

    const deselectAll = () => {
        setSelectedFiles(new Set());
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md">
            {/* Sheet-like panel from the right */}
            <div
                className="absolute inset-0"
                onClick={() => !promoting && onOpenChange(false)}
                aria-hidden
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Sandbox review"
                className="relative z-10 mx-4 flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-slate-950 shadow-[0_24px_80px_rgba(2,6,23,0.48)]"
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex size-10 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-400">
                            <ArrowUpFromLine className="size-4" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-slate-50">
                                Promote Sandbox Changes
                            </h2>
                            <p className="text-xs text-slate-400">
                                Review and apply sandbox changes to the live project
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        disabled={promoting}
                        className="rounded-lg border border-white/10 p-2 text-slate-400 transition hover:bg-white/5 hover:text-slate-100"
                    >
                        <X className="size-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-auto px-6 py-4">
                    {loading && (
                        <div className="flex items-center justify-center py-16">
                            <div className="flex flex-col items-center gap-3">
                                <div className="size-6 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
                                <span className="text-sm text-slate-400">Scanning sandbox...</span>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                            {error}
                        </div>
                    )}

                    {!loading && !error && review && !result && (
                        <>
                            {review.files.length === 0 ? (
                                <div className="flex flex-col items-center gap-2 py-16 text-slate-400">
                                    <Check className="size-8 text-emerald-400" />
                                    <p className="text-sm font-medium text-slate-300">No changes detected</p>
                                    <p className="text-xs">Sandbox is in sync with the live project.</p>
                                </div>
                            ) : (
                                <>
                                    <p className="mb-4 text-sm text-slate-400">
                                        {review.message} Select which files to promote:
                                    </p>

                                    {/* Select all / none */}
                                    <div className="mb-3 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={selectAll}
                                            className="rounded-md border border-white/10 px-3 py-1 text-[11px] uppercase tracking-wider text-slate-400 transition hover:border-emerald-400/30 hover:text-emerald-300"
                                        >
                                            Select All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={deselectAll}
                                            className="rounded-md border border-white/10 px-3 py-1 text-[11px] uppercase tracking-wider text-slate-400 transition hover:border-white/20 hover:text-slate-200"
                                        >
                                            Deselect All
                                        </button>
                                    </div>

                                    {/* File list */}
                                    <div className="space-y-2">
                                        {review.files.map((file) => (
                                            <FileCard
                                                key={file.relativePath}
                                                file={file}
                                                selected={selectedFiles.has(file.relativePath)}
                                                expanded={expandedFile === file.relativePath}
                                                onToggle={() => toggleFile(file.relativePath)}
                                                onExpand={() =>
                                                    setExpandedFile(
                                                        expandedFile === file.relativePath ? null : file.relativePath
                                                    )
                                                }
                                            />
                                        ))}
                                    </div>
                                </>
                            )}
                        </>
                    )}

                    {/* Result state */}
                    {result && (
                        <div className="space-y-3 py-4">
                            {result.ok ? (
                                <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                                    <Check className="size-5 text-emerald-400" />
                                    <div>
                                        <p className="text-sm font-medium text-emerald-300">
                                            Changes promoted successfully!
                                        </p>
                                        <p className="text-xs text-emerald-400/70">
                                            {result.promoted.length} file(s) updated in the live project.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                                    Some files failed to promote.
                                </div>
                            )}
                            {result.errors.length > 0 && (
                                <div className="space-y-1">
                                    {result.errors.map((err, i) => (
                                        <p key={i} className="text-xs text-red-400">
                                            {err}
                                        </p>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 border-t border-white/10 px-6 py-4">
                    {!result && (
                        <>
                            <Button
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                                disabled={promoting || loading}
                            >
                                Maybe Later
                            </Button>
                            <Button
                                variant="ghost"
                                onClick={() => onOpenChange(false)}
                                disabled={promoting || loading}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="default"
                                onClick={() => void handlePromote()}
                                disabled={selectedFiles.size === 0 || promoting || loading}
                            >
                                {promoting ? (
                                    <>
                                        <div className="mr-2 size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                        Promoting...
                                    </>
                                ) : (
                                    <>
                                        <ArrowUpFromLine className="mr-2 size-4" />
                                        Apply Live ({selectedFiles.size})
                                    </>
                                )}
                            </Button>
                        </>
                    )}
                    {result && (
                        <Button variant="ghost" onClick={() => onOpenChange(false)}>
                            Close
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
};

// ─── File Card with inline diff ──────────────────────────────────────────

function FileCard({
    file,
    selected,
    expanded,
    onToggle,
    onExpand,
}: {
    file: SandboxChangeFile;
    selected: boolean;
    expanded: boolean;
    onToggle: () => void;
    onExpand: () => void;
}) {
    const changeBadge = {
        added: { label: 'ADDED', className: 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10' },
        modified: { label: 'MODIFIED', className: 'border-amber-500/40 text-amber-400 bg-amber-500/10' },
        deleted: { label: 'DELETED', className: 'border-red-500/40 text-red-400 bg-red-500/10' },
    }[file.changeType];

    // Compute stats
    const addCount = file.diff.filter((l) => l.type === 'add').length;
    const delCount = file.diff.filter((l) => l.type === 'del').length;

    return (
        <div className="rounded-lg border border-white/10 bg-white/[0.03] transition hover:border-white/20">
            {/* File header */}
            <div className="flex items-center gap-3 px-4 py-2.5">
                <button
                    type="button"
                    onClick={onToggle}
                    className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded border transition',
                        selected
                            ? 'border-emerald-400 bg-emerald-500 text-white'
                            : 'border-white/20 bg-transparent'
                    )}
                >
                    {selected && <Check className="size-3" />}
                </button>

                <button
                    type="button"
                    onClick={onExpand}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                    <FileCode className="size-4 shrink-0 text-slate-400" />
                    <span className="truncate font-mono text-xs text-slate-200">
                        {file.relativePath}
                    </span>
                </button>

                <span
                    className={cn(
                        'shrink-0 rounded px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider',
                        changeBadge.className
                    )}
                >
                    {changeBadge.label}
                </span>

                {(addCount > 0 || delCount > 0) && (
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                        <span className="text-emerald-400">+{addCount}</span>
                        {' '}
                        <span className="text-red-400">-{delCount}</span>
                    </span>
                )}

                <button
                    type="button"
                    onClick={onExpand}
                    className="shrink-0 text-[10px] uppercase tracking-wider text-slate-500 transition hover:text-slate-300"
                >
                    {expanded ? 'HIDE' : 'DIFF'}
                </button>
            </div>

            {/* Diff content */}
            {expanded && (
                <div className="border-t border-white/5">
                    <div className="max-h-80 overflow-auto font-mono text-[11px] leading-relaxed">
                        {file.diff.map((line, i) => (
                            <DiffLine key={i} line={line} />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function DiffLine({ line }: { line: SandboxDiffLine }) {
    const prefix = line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ';
    const lineNum = line.type === 'add'
        ? `   ${String(line.lineNumberNew).padStart(3)}`
        : line.type === 'del'
            ? `${String(line.lineNumberOld).padStart(3)}   `
            : `${String(line.lineNumberOld).padStart(3)} ${String(line.lineNumberNew).padStart(3)}`;

    const bg = line.type === 'add'
        ? 'bg-emerald-500/10'
        : line.type === 'del'
            ? 'bg-red-500/10'
            : '';

    const textColor = line.type === 'add'
        ? 'text-emerald-300'
        : line.type === 'del'
            ? 'text-red-300'
            : 'text-slate-400';

    return (
        <div className={cn('flex px-4', bg)}>
            <span className="mr-3 w-16 shrink-0 text-right text-slate-600">{lineNum}</span>
            <span className={cn('mr-2 w-4 shrink-0', textColor)}>{prefix}</span>
            <span className={cn('flex-1 whitespace-pre-wrap break-all', textColor)}>
                {line.content}
            </span>
        </div>
    );
}
