import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
    ActiveAction,
    AgentAction,
    AgentMessageType,
    AgentPipelineEntry,
    DesktopLaunchConfig,
    PersistedAgentMessage,
    WorkspaceMode,
    WorkflowMode,
    WorkspaceState,
} from '../lib/AgentTypes';

interface CommandCenterContextValue {
    messages: AgentMessageType[];
    pendingAction: AgentAction | null;
    sessionId: string;
    workspacePath: string | null;
    selectedFilePath: string | null;
    workspaceMode: WorkspaceMode;
    selectedModel: string;
    workflowMode: WorkflowMode;
    workflowActive: boolean;
    customWorkflowFile: string | null;
    workflowTasks: string;
    recentFiles: string[];
    recentWorkspaces: string[];
    previewPath: string | null;
    previewTitle: string | null;
    previewContent: string | null;
    activeActions: ActiveAction[];
    approvalToken: string | null;
    setApprovalToken: (token: string | null) => void;
    addMessage: (message: AgentMessageType) => void;
    updateStreamingMessage: (id: string, content: string, pipeline?: AgentPipelineEntry[], actionLog?: string) => void;
    finalizeStreamingMessage: (
        id: string,
        content: string,
        actions: AgentAction[],
        meta?: Pick<AgentMessageType, 'modelProfileId' | 'modelUsed' | 'routeReason'>,
        pipeline?: AgentPipelineEntry[],
        actionLog?: string
    ) => void;
    addSystemMessage: (content: string) => void;
    clearMessages: () => void;
    requestActionConfirmation: (action: AgentAction) => void;
    confirmPendingAction: () => AgentAction | null;
    cancelPendingAction: () => void;
    addActiveAction: (action: ActiveAction) => void;
    updateActiveAction: (id: string, updates: Partial<ActiveAction>) => void;
    clearActiveActions: () => void;
    setWorkspacePath: (value: string | null) => void;
    setSelectedFilePath: (value: string | null) => void;
    setPreviewContent: (value: { path?: string | null; title?: string | null; content: string | null }) => void;
    clearPreviewContent: () => void;
    setWorkspaceMode: (value: WorkspaceMode) => void;
    setSelectedModel: (value: string) => void;
    setWorkflowMode: (value: WorkflowMode) => void;
    setWorkflowActive: (value: boolean) => void;
    setCustomWorkflowFile: (value: string | null) => void;
    setWorkflowTasks: (value: string) => void;
    hydrateWorkspaceState: (state: WorkspaceState, options?: { includeMessages?: boolean }) => void;
}

const CommandCenterContext = createContext<CommandCenterContextValue | null>(null);

const DANGEROUS_ACTIONS: AgentAction['type'][] = ['writeFile', 'moveFile'];
const STORAGE_PREFIX = 'charlie-ai-ui';

function readLocalStorage(key: string) {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(`${STORAGE_PREFIX}:${key}`) || null;
}

function getLaunchConfig(): DesktopLaunchConfig | null {
    if (typeof window === 'undefined') return null;
    return window.desktopApi?.getLaunchConfig?.() || null;
}

function writeLocalStorage(key: string, value: string) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(`${STORAGE_PREFIX}:${key}`, value);
}

function getInitialPreference(key: string, launchValue?: string | null) {
    if (launchValue) {
        writeLocalStorage(key, launchValue);
        return launchValue;
    }
    return readLocalStorage(key);
}

function getOrCreateSessionId() {
    const launchSessionId = getLaunchConfig()?.sessionId;
    if (launchSessionId) {
        writeLocalStorage('sessionId', launchSessionId);
        return launchSessionId;
    }
    const existing = readLocalStorage('sessionId');
    if (existing) return existing;
    const created = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `session-${Date.now()}`;
    writeLocalStorage('sessionId', created);
    return created;
}

function toUiMessages(messages: PersistedAgentMessage[]) {
    return messages.map<AgentMessageType>((message) => ({
        ...message,
        timestamp: new Date(message.timestamp),
        isStreaming: false,
    }));
}

export function CommandCenterProvider({ children }: { children: React.ReactNode }) {
    const [messages, setMessages] = useState<AgentMessageType[]>([]);
    const [pendingAction, setPendingAction] = useState<AgentAction | null>(null);
    const [activeActions, setActiveActions] = useState<ActiveAction[]>([]);
    const [approvalToken, setApprovalToken] = useState<string | null>(null);
    const launchConfig = getLaunchConfig();
    const [sessionId] = useState<string>(() => getOrCreateSessionId());
    const [workspacePath, setWorkspacePathState] = useState<string | null>(
        () => getInitialPreference('workspacePath', launchConfig?.workspacePath)
    );
    const [selectedFilePath, setSelectedFilePathState] = useState<string | null>(
        () => getInitialPreference('selectedFilePath', launchConfig?.selectedFilePath)
    );
    const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(
        () => (readLocalStorage('workspaceMode') as WorkspaceMode) || 'no-bloat'
    );
    const [selectedModel, setSelectedModelState] = useState<string>(
        () => getInitialPreference('selectedModel', launchConfig?.selectedModel) || 'gemini-2.0-flash'
    );
    const [workflowMode, setWorkflowModeState] = useState<WorkflowMode>(
        () => (readLocalStorage('workflowMode') as WorkflowMode) || 'default'
    );
    const [workflowActive, setWorkflowActiveState] = useState(false);
    const [customWorkflowFile, setCustomWorkflowFileState] = useState<string | null>(
        () => readLocalStorage('customWorkflowFile')
    );
    const [workflowTasks, setWorkflowTasksState] = useState<string>(
        () => readLocalStorage('workflowTasks') || 'Planera och riskbed\u00f6m, Koda, Granska och presentera'
    );
    const [recentFiles, setRecentFiles] = useState<string[]>([]);
    const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
    const [previewPath, setPreviewPath] = useState<string | null>(null);
    const [previewTitle, setPreviewTitle] = useState<string | null>(null);
    const [previewContent, setPreviewContentState] = useState<string | null>(null);

    const addMessage = useCallback((message: AgentMessageType) => {
        setMessages((prev) => [...prev, message]);
    }, []);

    const updateStreamingMessage = useCallback((id: string, content: string, pipeline?: AgentPipelineEntry[], actionLog?: string) => {
        setMessages((prev) =>
            prev.map((msg) =>
                msg.id === id
                    ? { ...msg, content, pipeline: pipeline ?? msg.pipeline, isStreaming: true, actionLog: actionLog ?? msg.actionLog }
                    : msg
            )
        );
    }, []);

    const finalizeStreamingMessage = useCallback(
        (
            id: string,
            content: string,
            actions: AgentAction[],
            meta?: Pick<AgentMessageType, 'modelProfileId' | 'modelUsed' | 'routeReason'>,
            pipeline?: AgentPipelineEntry[],
            actionLog?: string
        ) => {
            setMessages((prev) =>
                prev.map((msg) =>
                    msg.id === id
                        ? {
                              ...msg,
                              content,
                              actions,
                              pipeline: pipeline ?? msg.pipeline,
                              isStreaming: false,
                              actionLog: actionLog ?? msg.actionLog,
                              ...meta,
                          }
                        : msg
                )
            );
            setActiveActions([]);
        },
        []
    );

    const clearMessages = useCallback(() => {
        setMessages([]);
        setActiveActions([]);
    }, []);

    const addSystemMessage = useCallback((content: string) => {
        setMessages((prev) => [
            ...prev,
            {
                id: `system-${Date.now()}`,
                sender: 'agent',
                content,
                timestamp: new Date(),
                isStreaming: false,
                actions: [],
            },
        ]);
    }, []);

    const requestActionConfirmation = useCallback((action: AgentAction) => {
        if (DANGEROUS_ACTIONS.includes(action.type)) {
            setPendingAction(action);
        }
    }, []);

    const confirmPendingAction = useCallback(() => {
        const action = pendingAction;
        setPendingAction(null);
        return action;
    }, [pendingAction]);

    const cancelPendingAction = useCallback(() => {
        setPendingAction(null);
    }, []);

    const addActiveAction = useCallback((action: ActiveAction) => {
        setActiveActions((prev) => [...prev.filter((a) => a.id !== action.id), action]);
    }, []);

    const updateActiveAction = useCallback((id: string, updates: Partial<ActiveAction>) => {
        setActiveActions((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
    }, []);

    const clearActiveActions = useCallback(() => {
        setActiveActions([]);
    }, []);

    const setWorkspacePath = useCallback((value: string | null) => {
        setWorkspacePathState(value);
        writeLocalStorage('workspacePath', value || '');
    }, []);

    const setSelectedFilePath = useCallback((value: string | null) => {
        setSelectedFilePathState(value);
        writeLocalStorage('selectedFilePath', value || '');
        setPreviewPath(null);
        setPreviewTitle(null);
        setPreviewContentState(null);
        if (value) {
            setRecentFiles((prev) => [value, ...prev.filter((item) => item !== value)].slice(0, 8));
        }
    }, []);

    const setPreviewContent = useCallback(
        (value: { path?: string | null; title?: string | null; content: string | null }) => {
            setPreviewPath(value.path || null);
            setPreviewTitle(value.title || null);
            setPreviewContentState(value.content);
        },
        []
    );

    const clearPreviewContent = useCallback(() => {
        setPreviewPath(null);
        setPreviewTitle(null);
        setPreviewContentState(null);
    }, []);

    const setWorkspaceMode = useCallback((value: WorkspaceMode) => {
        setWorkspaceModeState(value);
        writeLocalStorage('workspaceMode', value);
    }, []);

    const setSelectedModel = useCallback((value: string) => {
        setSelectedModelState(value);
        writeLocalStorage('selectedModel', value);
    }, []);

    const setWorkflowMode = useCallback((value: WorkflowMode) => {
        setWorkflowModeState(value);
        writeLocalStorage('workflowMode', value);
    }, []);

    const setWorkflowActive = useCallback((value: boolean) => {
        setWorkflowActiveState(value);
    }, []);

    const setCustomWorkflowFile = useCallback((value: string | null) => {
        setCustomWorkflowFileState(value);
        writeLocalStorage('customWorkflowFile', value || '');
    }, []);

    const setWorkflowTasks = useCallback((value: string) => {
        setWorkflowTasksState(value);
        writeLocalStorage('workflowTasks', value);
    }, []);

    const hydrateWorkspaceState = useCallback(
        (state: WorkspaceState, options?: { includeMessages?: boolean }) => {
            setWorkspacePath(state.workspacePath);
            setSelectedFilePathState(state.selectedFilePath);
            writeLocalStorage('selectedFilePath', state.selectedFilePath || '');
            setWorkspaceMode(state.mode);
            setRecentFiles(state.recentFiles || []);
            setRecentWorkspaces(state.recentWorkspaces || []);
            if (options?.includeMessages) {
                setMessages((currentMessages) => {
                    const hydratedMessages = toUiMessages(state.messages || []);
                    if (!currentMessages.some((message) => message.isStreaming)) {
                        return hydratedMessages;
                    }
                    const hydratedIds = new Set(hydratedMessages.map((message) => message.id));
                    return [
                        ...hydratedMessages,
                        ...currentMessages.filter((message) => !hydratedIds.has(message.id)),
                    ];
                });
            }
        },
        [setWorkspaceMode, setWorkspacePath]
    );

    const value = useMemo(
        () => ({
            messages,
            pendingAction,
            sessionId,
            workspacePath,
            selectedFilePath,
            workspaceMode,
            selectedModel,
            workflowMode,
            workflowActive,
            customWorkflowFile,
            workflowTasks,
            recentFiles,
            recentWorkspaces,
            previewPath,
            previewTitle,
            previewContent,
            activeActions,
            approvalToken,
            setApprovalToken,
            addMessage,
            updateStreamingMessage,
            finalizeStreamingMessage,
            addSystemMessage,
            clearMessages,
            requestActionConfirmation,
            confirmPendingAction,
            cancelPendingAction,
            addActiveAction,
            updateActiveAction,
            clearActiveActions,
            setWorkspacePath,
            setSelectedFilePath,
            setPreviewContent,
            clearPreviewContent,
            setWorkspaceMode,
            setSelectedModel,
            setWorkflowMode,
            setWorkflowActive,
            setCustomWorkflowFile,
            setWorkflowTasks,
            hydrateWorkspaceState,
        }),
        [
            messages, pendingAction, sessionId, workspacePath, selectedFilePath, workspaceMode,
            selectedModel, workflowMode, workflowActive, customWorkflowFile, workflowTasks, recentFiles, recentWorkspaces,
            previewPath, previewTitle, previewContent, activeActions, approvalToken, setApprovalToken,
            addMessage, updateStreamingMessage, finalizeStreamingMessage, addSystemMessage,
            clearMessages, requestActionConfirmation, confirmPendingAction, cancelPendingAction,
            addActiveAction, updateActiveAction, clearActiveActions,
            setWorkspacePath, setSelectedFilePath, setPreviewContent, clearPreviewContent,
            setWorkspaceMode, setSelectedModel, setWorkflowMode, setWorkflowActive, setCustomWorkflowFile, setWorkflowTasks,
            hydrateWorkspaceState,
        ]
    );

    return <CommandCenterContext.Provider value={value}>{children}</CommandCenterContext.Provider>;
}

export function useCommandCenter() {
    const context = useContext(CommandCenterContext);
    if (!context) {
        throw new Error('useCommandCenter must be used within CommandCenterProvider');
    }
    return context;
}

export function isDangerousAction(action: AgentAction): boolean {
    return action.requiresConfirmation === true || DANGEROUS_ACTIONS.includes(action.type);
}
