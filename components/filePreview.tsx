import React, { useEffect, useState } from 'react';
import { FileCode2, FileSearch, ExternalLink } from 'lucide-react';
import { WorkspaceFile } from '../lib/AgentTypes';
import { getWorkspaceFile } from '../lib/api';
import { useCommandCenter } from '../context/CommandCenterContext';

interface FilePreviewProps {
    onOpenWorkspaceInVsCode: () => Promise<void>;
}

export const FilePreview: React.FC<FilePreviewProps> = ({ onOpenWorkspaceInVsCode }) => {
    const {
        sessionId,
        selectedFilePath,
        workspaceMode,
        workspacePath,
        previewPath,
        previewTitle,
        previewContent,
        clearPreviewContent,
        setPreviewContent,
    } = useCommandCenter();
    const [file, setFile] = useState<WorkspaceFile | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const activePath = previewPath || selectedFilePath;
    const hasPreview = Boolean(previewContent);
    const fullPath = activePath
        ? `${(workspacePath || '').replace(/\\/g, '/').replace(/\/$/, '')}/${activePath}`
        : '';

    const isDirectorySelection = (message: string) =>
        message.includes('EISDIR') ||
        message.includes('illegal operation on a directory') ||
        message.includes('är en mapp') ||
        message.includes('is a directory');

    const friendlySelectionError = (path: string, message: string) =>
        isDirectorySelection(message)
            ? `"${path}" är en mapp, inte en fil. Välj en faktisk fil för preview.`
            : message;

    useEffect(() => {
        if (!selectedFilePath) {
            setFile(null);
            setError(null);
            clearPreviewContent();
            return;
        }

        let cancelled = false;
        setLoading(true);
        setError(null);

        void getWorkspaceFile(sessionId, selectedFilePath)
            .then((nextFile) => {
                if (!cancelled) setFile(nextFile);
            })
            .catch((nextError) => {
                if (!cancelled) {
                    const message = nextError instanceof Error ? nextError.message : String(nextError);
                    setError(friendlySelectionError(selectedFilePath, message));
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [clearPreviewContent, selectedFilePath, sessionId]);

    useEffect(() => {
        if (!file || previewContent) return;
        setPreviewContent({ path: selectedFilePath, title: file.language, content: file.content });
    }, [file, previewContent, selectedFilePath, setPreviewContent]);

    return (
        <aside className="panel-surface flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="border-b border-white/10 px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-slate-900/90 text-emerald-300">
                            <FileSearch className="h-4 w-4" />
                        </div>
                        <div>
                            <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
                                File Preview
                            </p>
                            <p className="text-sm font-medium text-slate-100">
                                {activePath || hasPreview ? previewTitle || file?.path || activePath || 'preview' : 'No file selected'}
                            </p>
                            {fullPath && <p className="mt-1 truncate text-xs text-slate-400">{fullPath}</p>}
                        </div>
                    </div>

                    {workspaceMode === 'vscode-handoff' && (
                        <button
                            type="button"
                            onClick={() => void onOpenWorkspaceInVsCode()}
                            className="focus-ring inline-flex items-center gap-2 rounded-2xl border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:bg-white/5 hover:text-slate-100"
                        >
                            <ExternalLink className="h-4 w-4" />
                            Öppna i VSCode
                        </button>
                    )}
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
                {!activePath && !hasPreview ? (
                    <div className="flex h-full items-center justify-center rounded-[24px] border border-dashed border-white/10 bg-slate-950/40 px-6 text-center text-sm text-slate-400">
                        Select a file to preview its text content.
                    </div>
                ) : loading && !previewContent ? (
                    <div className="rounded-[24px] border border-white/10 bg-slate-950/40 px-4 py-6 text-sm text-slate-400">
                        Reading file...
                    </div>
                ) : error ? (
                    <div className="rounded-[24px] border border-red-500/20 bg-red-500/10 px-4 py-6 text-sm text-red-200">
                        {error}
                    </div>
                ) : (previewContent || file) ? (
                    <div className="min-h-full overflow-hidden rounded-[24px] border border-white/10 bg-slate-950/70">
                        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-xs uppercase tracking-[0.18em] text-slate-500">
                            <FileCode2 className="h-4 w-4 text-emerald-300" />
                            {previewContent ? 'preview' : file?.language}
                            {file?.truncated && <span className="text-amber-300">preview truncated</span>}
                        </div>
                        <pre className="overflow-auto p-4 text-xs leading-6 text-slate-200">
                            <code>{previewContent || file?.content}</code>
                        </pre>
                        {file?.truncated && (
                            <div className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">
                                Preview capped at 1 MB.
                            </div>
                        )}
                    </div>
                ) : activePath ? (
                    <div className="flex h-full items-center justify-center rounded-[24px] border border-dashed border-white/10 bg-slate-950/40 px-6 text-center text-sm text-slate-400">
                        The file could not be previewed.
                    </div>
                ) : null}
            </div>
        </aside>
    );
};
