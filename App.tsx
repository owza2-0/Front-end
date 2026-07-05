import { useCallback, useEffect, useRef, useState } from 'react';
import { CommandCenterProvider, useCommandCenter } from './context/CommandCenterContext';
import { AgentChatArea } from './components/agentChatArea';
import { ChatInput } from './components/chatInput';
import { ChatHeader } from './components/chatHeader';
import { Dialog } from './components/ui/dialog';
import { FilePreview } from './components/filePreview';
import { MatrixLauncher } from './components/matrixLauncher';
import { TitleBar } from './components/titleBar';
import { WorkspaceSidebar } from './components/workspaceSidebar';
import { Settings } from './components/Settings';
import {
    getModelCatalog,
    getWorkspaceState,
    openWorkspaceInVsCode,
    updateWorkspaceState,
    useAgentApi,
} from './lib/api';
import { formatActionResult } from './lib/formatActionResult';
import { AgentMoveFileAction, AgentWriteFileAction } from './lib/AgentTypes';
import { ModelCatalogResponse } from './lib/AgentTypes';

type ViewMode = 'workbench' | 'launcher';

function ActionConfirmDialog() {
    const {
        pendingAction,
        cancelPendingAction,
        confirmPendingAction,
        addSystemMessage,
        setSelectedFilePath,
    } = useCommandCenter();
    const { executeAgentAction } = useAgentApi();

    if (!pendingAction) return null;

    const writeAction = pendingAction.type === 'writeFile' ? (pendingAction as AgentWriteFileAction) : null;
    const moveAction = pendingAction.type === 'moveFile' ? (pendingAction as AgentMoveFileAction) : null;
    const dialogTitle = moveAction ? 'Confirm move' : 'Confirm file write';
    const dialogDescription = moveAction
        ? `Move ${moveAction.fromPath} to ${moveAction.toPath}?`
        : `Write changes to ${writeAction?.path || 'file'}?`;
    const actionLabel = moveAction
        ? `${moveAction.fromPath} \u2192 ${moveAction.toPath}`
        : writeAction?.path || pendingAction.description || pendingAction.type;

    const getConfirmationStatus = () => {
        switch (pendingAction.type) {
            case 'readFile':
                return 'Reading files...';
            case 'listDirectory':
                return 'Checking workspace tree...';
            case 'previewContent':
                return 'Showing preview...';
            case 'writeFile':
            case 'moveFile':
                return 'Applying changes...';
            default:
                return 'Running verification...';
        }
    };

    const handleConfirm = async () => {
        const action = confirmPendingAction();
        if (!action) return;

        addSystemMessage(getConfirmationStatus());

        try {
            const result = await executeAgentAction(action);
            if (result.type === 'success') {
                if (action.type === 'moveFile') {
                    setSelectedFilePath(action.toPath);
                } else if ('path' in action && typeof action.path === 'string') {
                    setSelectedFilePath(action.path);
                }

                if (action.type === 'writeFile' || action.type === 'moveFile') {
                    addSystemMessage('Running verification...');
                }

                const detail = formatActionResult(action, result.result);
                addSystemMessage(`${result.message}${detail}`);
                return;
            }

            addSystemMessage(`Error: ${result.message}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            addSystemMessage(`Error: ${message}`);
        }
    };

    return (
        <Dialog
            open={true}
            onOpenChange={(open) => {
                if (!open) cancelPendingAction();
            }}
            title={dialogTitle}
            description={dialogDescription}
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            onConfirm={handleConfirm}
            destructive
        >
            <div className="space-y-2">
                <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                    Pending action
                </p>
                <p className="break-words font-mono text-sm text-foreground">{actionLabel}</p>
            </div>
        </Dialog>
    );
}

function pickDefaultModel(catalog: ModelCatalogResponse): string {
    const preferred = catalog.models.find((model) => model.id === catalog.defaultModelId && model.ready);
    if (preferred) return preferred.id;

    const firstReady = catalog.models.find((model) => model.ready);
    if (firstReady) return firstReady.id;

    return catalog.defaultModelId || catalog.models[0]?.id || 'gemini-2.0-flash';
}

function syncSelectedModelWithCatalog(
    catalog: ModelCatalogResponse,
    currentModel: string,
    setSelectedModel: (value: string) => void,
    addSystemMessage: (content: string) => void
) {
    const active = catalog.models.find((model) => model.id === currentModel);
    if (!active) {
        const nextModel = pickDefaultModel(catalog);
        const nextLabel = catalog.models.find((model) => model.id === nextModel)?.label ?? nextModel;
        setSelectedModel(nextModel);
        addSystemMessage(`Model "${currentModel}" is not available. Switched to "${nextLabel}".`);
        return;
    }

    if (!active.ready) {
        addSystemMessage(`Model "${active.label}" is offline. Choose a ready model in the dropdown.`);
    }
}

function getInitialView(): ViewMode {
    const launchMode = window.desktopApi?.getLaunchConfig?.().launchMode;
    return launchMode === 'matrix-launcher' ? 'launcher' : 'workbench';
}

function Shell() {
    const {
        sessionId,
        selectedModel,
        setSelectedModel,
        hydrateWorkspaceState,
        addSystemMessage,
        workspacePath,
        addMessage,
        workflowActive,
        setWorkflowActive,
    } = useCommandCenter();
    const { isStreaming, streamingStatus, sendAgentMessage } = useAgentApi();
    const [modelCatalog, setModelCatalog] = useState<ModelCatalogResponse | null>(null);
    const [view, setView] = useState<ViewMode>(getInitialView);
    const [workspaceInput, setWorkspaceInput] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [filePreviewOpen, setFilePreviewOpen] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        if (!window.desktopApi) return;
        return window.desktopApi.onOpenMatrixLauncher(() => setView('launcher'));
    }, []);

    useEffect(() => {
        setWorkspaceInput(workspacePath || '');
    }, [workspacePath]);

    useEffect(() => {
        let cancelled = false;

        const bootstrap = async () => {
            try {
                const [workspaceState, catalog] = await Promise.all([
                    getWorkspaceState(sessionId),
                    getModelCatalog(),
                ]);

                if (cancelled) return;

                hydrateWorkspaceState(workspaceState, { includeMessages: true });
                setModelCatalog(catalog);
                syncSelectedModelWithCatalog(catalog, selectedModel, setSelectedModel, addSystemMessage);
            } catch (error) {
                if (!cancelled) {
                    const message = error instanceof Error ? error.message : String(error);
                    addSystemMessage(`Startup error: ${message}`);
                }
            }
        };

        void bootstrap();

        return () => {
            cancelled = true;
        };
    }, [addSystemMessage, hydrateWorkspaceState, sessionId, setSelectedModel]);

    const handleExecute = useCallback(
        (prompt: string, userMessageId: string, responseMessageId: string) => {
            addMessage({
                id: userMessageId,
                sender: 'user',
                content: prompt,
                timestamp: new Date(),
                isStreaming: false,
                actions: [],
            });

            const controller = new AbortController();
            abortRef.current = controller;

            sendAgentMessage(prompt, {
                displayMessage: prompt,
                userMessageId,
                responseMessageId,
                signal: controller.signal,
            }).finally(() => {
                abortRef.current = null;
            });
        },
        [addMessage, sendAgentMessage]
    );

    const handleAbort = useCallback(() => {
        if (abortRef.current) {
            abortRef.current.abort();
            abortRef.current = null;
        }
    }, []);

    const applyWorkspace = async (nextPath: string) => {
        const trimmed = nextPath.trim();
        if (!trimmed) return;

        try {
            const nextState = await updateWorkspaceState({
                sessionId,
                workspacePath: trimmed,
                selectedFilePath: null,
            });
            hydrateWorkspaceState(nextState, { includeMessages: true });
            setWorkspaceInput(trimmed);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            addSystemMessage(`Could not set workspace: ${message}`);
        }
    };

    const pickWorkspace = async () => {
        const picked = await window.desktopApi?.pickWorkspace();
        if (picked) {
            await applyWorkspace(picked);
        }
    };

    const handleFileSelect = async (relativePath: string) => {
        try {
            const nextState = await updateWorkspaceState({
                sessionId,
                selectedFilePath: relativePath,
            });
            hydrateWorkspaceState(nextState, { includeMessages: false });
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            addSystemMessage(`Could not select file: ${message}`);
        }
    };

    if (view === 'launcher') {
        return (
            <MatrixLauncher
                onPromoteToWorkbench={async () => {
                    await window.desktopApi?.promoteToWorkbench();
                    setView('workbench');
                }}
            />
        );
    }

    const modelOptions = modelCatalog?.models?.length
        ? modelCatalog.models.map((m) => ({ id: m.id, label: m.label, ready: m.ready }))
        : [
              { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash Lite', ready: false },
              { id: 'gpt-4o-mini', label: 'GPT-4o Mini', ready: false },
              { id: 'deepseek-chat', label: 'DeepSeek Chat', ready: false },
          ];

    return (
        <div className="flex h-screen flex-col bg-background bg-grid">
            <TitleBar />
            <ChatHeader
                model={selectedModel}
                onModelChange={setSelectedModel}
                onOpenSettings={() => setSettingsOpen(true)}
                onToggleWorkspace={() => setSidebarOpen((o) => !o)}
                isStreaming={streamingStatus.isStreaming}
                status={streamingStatus.status}
                charsPerSecond={streamingStatus.charsPerSecond}
                models={modelOptions}
                workflowActive={workflowActive}
                onToggleWorkflow={() => {
                    if (workflowActive) {
                        setWorkflowActive(false);
                    } else {
                        setWorkflowActive(true);
                        addSystemMessage('Workflow mode activated — workflow overrides model selection.');
                    }
                }}
            />

            {/* Workspace input bar */}
            <div className="border-b border-border bg-panel px-3 py-2 backdrop-blur-md">
                <div className="mx-auto flex max-w-4xl items-center gap-2">
                    <input
                        value={workspaceInput}
                        onChange={(e) => setWorkspaceInput(e.target.value)}
                        onKeyDown={async (e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                await applyWorkspace(workspaceInput);
                            }
                        }}
                        placeholder="C:/path/to/workspace"
                        className="min-w-0 flex-1 rounded-md border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-primary/50"
                    />
                    <button
                        type="button"
                        onClick={() => void applyWorkspace(workspaceInput)}
                        className="rounded-md border border-primary/30 bg-primary/10 px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
                    >
                        Mount
                    </button>
                    <button
                        type="button"
                        onClick={() => void pickWorkspace()}
                        className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                        Pick
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilePreviewOpen((o) => !o)}
                        className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                        {filePreviewOpen ? 'Hide Preview' : 'Preview'}
                    </button>
                </div>
            </div>

            {/* Main content */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
                {/* Chat area */}
                <div className="flex min-w-0 flex-1 flex-col">
                    <AgentChatArea />
                    <ChatInput
                        onExecute={handleExecute}
                        onAbort={handleAbort}
                        isStreaming={isStreaming}
                    />
                </div>

                {/* File preview sidebar */}
                {filePreviewOpen && (
                    <div className="hidden w-80 shrink-0 border-l border-border bg-panel lg:block">
                        <FilePreview
                            onOpenWorkspaceInVsCode={async () => {
                                if (!workspacePath) return;
                                await openWorkspaceInVsCode(sessionId, workspacePath);
                            }}
                        />
                    </div>
                )}

                {/* Workspace sidebar (right) - now flex-based and collapsible */}
                <WorkspaceSidebar
                    onPickWorkspace={() => void pickWorkspace()}
                    onFileSelect={(path) => void handleFileSelect(path)}
                    onSwitchWorkspace={async (path) => {
                        await applyWorkspace(path);
                    }}
                    expanded={sidebarOpen}
                    onToggle={() => setSidebarOpen((o) => !o)}
                />
            </div>

            <ActionConfirmDialog />
            <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </div>
    );
}

export default function App() {
    return (
        <CommandCenterProvider>
            <Shell />
        </CommandCenterProvider>
    );
}
