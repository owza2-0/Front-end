import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ChevronRight,
    File,
    Folder,
    FolderOpen,
    HardDrive,
} from 'lucide-react';
import { WorkspaceEntry } from '../lib/AgentTypes';
import { getWorkspaceTree } from '../lib/api';
import { useCommandCenter } from '../context/CommandCenterContext';
import { cn } from '../lib/utils';

interface WorkspaceSidebarProps {
    onPickWorkspace: () => void;
    onFileSelect: (path: string) => void;
    onSwitchWorkspace?: (path: string) => void;
    expanded: boolean;
    onToggle: () => void;
}

type EntryMap = Record<string, WorkspaceEntry[]>;

const SIDEBAR_WIDTH = 288; // 72 * 4 = 288px

function TreeNode({
    entry,
    depth,
    entryMap,
    expandedPaths,
    selectedFilePath,
    onToggle,
    onSelect,
}: {
    entry: WorkspaceEntry;
    depth: number;
    entryMap: EntryMap;
    expandedPaths: Record<string, boolean>;
    selectedFilePath: string | null;
    onToggle: (entry: WorkspaceEntry) => void;
    onSelect: (path: string) => void;
}) {
    const isDirectory = entry.type === 'directory';
    const isExpanded = !!expandedPaths[entry.path];
    const children = entryMap[entry.path] || [];
    const isSelected = selectedFilePath === entry.path;

    if (isDirectory) {
        return (
            <div>
                <button
                    type="button"
                    onClick={() => onToggle(entry)}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 font-mono text-xs text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
                    style={{ paddingLeft: `${depth * 14 + 8}px` }}
                    aria-expanded={isExpanded}
                >
                    <ChevronRight
                        className={cn('size-3 shrink-0 text-muted-foreground transition-transform', isExpanded && 'rotate-90')}
                        aria-hidden="true"
                    />
                    {isExpanded ? (
                        <FolderOpen className="size-3.5 shrink-0 text-primary/70" aria-hidden="true" />
                    ) : (
                        <Folder className="size-3.5 shrink-0 text-primary/70" aria-hidden="true" />
                    )}
                    <span className="truncate">{entry.name}</span>
                </button>
                {isExpanded && children.map((child) => (
                    <TreeNode
                        key={child.path}
                        entry={child}
                        depth={depth + 1}
                        entryMap={entryMap}
                        expandedPaths={expandedPaths}
                        selectedFilePath={selectedFilePath}
                        onToggle={onToggle}
                        onSelect={onSelect}
                    />
                ))}
            </div>
        );
    }

    return (
        <button
            type="button"
            onClick={() => onSelect(entry.path)}
            className={cn(
                'group flex w-full items-center gap-1.5 rounded px-2 py-1 font-mono text-xs transition-colors',
                isSelected
                    ? 'text-primary bg-primary/10'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
            style={{ paddingLeft: `${depth * 14 + 22}px` }}
        >
            <File className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
            <span className="truncate">{entry.name}</span>
        </button>
    );
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
    onFileSelect,
    onPickWorkspace,
    expanded,
    onToggle,
    onSwitchWorkspace: _onSwitchWorkspace,
}) => {
    const { sessionId, workspacePath, selectedFilePath } = useCommandCenter();
    const [entryMap, setEntryMap] = useState<EntryMap>({});
    const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({ '.': true });
    const [loadingPaths, setLoadingPaths] = useState<Record<string, boolean>>({});

    const loadEntries = useCallback(
        async (relativePath = '.') => {
            setLoadingPaths((prev) => ({ ...prev, [relativePath]: true }));
            try {
                const entries = await getWorkspaceTree(sessionId, relativePath);
                setEntryMap((prev) => ({ ...prev, [relativePath]: entries }));
            } finally {
                setLoadingPaths((prev) => ({ ...prev, [relativePath]: false }));
            }
        },
        [sessionId]
    );

    useEffect(() => {
        if (!workspacePath) return;
        setEntryMap({});
        setExpandedPaths({ '.': true });
        void loadEntries('.');
    }, [loadEntries, workspacePath]);

    const toggleDirectory = useCallback(
        async (entry: WorkspaceEntry) => {
            if (!entryMap[entry.path]) {
                await loadEntries(entry.path);
            }
            setExpandedPaths((prev) => ({ ...prev, [entry.path]: !prev[entry.path] }));
        },
        [entryMap, loadEntries]
    );

    const rootEntries = useMemo(() => entryMap['.'] || [], [entryMap]);
    const fileCount = useMemo(() => {
        let count = 0;
        const walk = (list: WorkspaceEntry[]) => {
            for (const e of list) {
                if (e.type === 'file') count++;
                if (e.type === 'directory' && entryMap[e.path]) walk(entryMap[e.path]);
            }
        };
        walk(rootEntries);
        return count;
    }, [entryMap, rootEntries]);

    return (
        <div
            className="flex border-l border-border bg-panel backdrop-blur-md transition-all duration-300 ease-in-out overflow-hidden"
            style={{ width: expanded ? `${SIDEBAR_WIDTH}px` : '0px', minWidth: expanded ? `${SIDEBAR_WIDTH}px` : '0px' }}
            aria-label="Workspace files"
        >
            {expanded && (
                <div className="flex h-full w-full flex-col">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                        <div className="flex items-center gap-2">
                            <HardDrive className="size-4 text-primary" aria-hidden="true" />
                            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.25em] text-foreground">
                                Workspace
                            </span>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={onPickWorkspace}
                                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                                aria-label="Pick workspace folder"
                                title="Pick workspace folder"
                            >
                                <Folder className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={onToggle}
                                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                                aria-label="Collapse workspace panel"
                            >
                                <ChevronRight className="size-4" />
                            </button>
                        </div>
                    </div>

                    <div className="border-b border-border px-3 py-2">
                        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Mount</p>
                        <p className="truncate font-mono text-xs text-primary">{workspacePath || 'NONE'}</p>
                    </div>

                    <nav className="flex-1 overflow-y-auto scrollbar-thin px-1.5 py-2">
                        {!workspacePath ? (
                            <div className="px-2 py-4 font-mono text-xs text-muted-foreground text-center">
                                No workspace mounted
                            </div>
                        ) : loadingPaths['.'] ? (
                            <div className="px-2 py-4 font-mono text-xs text-primary animate-pulse">
                                Scanning filesystem...
                            </div>
                        ) : (
                            rootEntries.map((entry) => (
                                <TreeNode
                                    key={entry.path}
                                    entry={entry}
                                    depth={0}
                                    entryMap={entryMap}
                                    expandedPaths={expandedPaths}
                                    selectedFilePath={selectedFilePath}
                                    onToggle={toggleDirectory}
                                    onSelect={onFileSelect}
                                />
                            ))
                        )}
                    </nav>

                    <div className="border-t border-border px-3 py-2.5">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                            <span>{fileCount} files indexed</span>
                            <span className="flex items-center gap-1.5 text-primary">
                                <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" aria-hidden="true" />
                                synced
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
