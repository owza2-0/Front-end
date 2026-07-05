import { useState, useCallback } from 'react';
import {
    ActiveAction,
    AgentAction,
    AgentActionError,
    AgentActionRequest,
    AgentActionSuccess,
    AgentChatRequest,
    AgentChatResponse,
    AgentPipelineEntry,
    LauncherSearchResult,
    LauncherTargetResolution,
    ModelCatalogResponse,
    SandboxReviewResponse,
    SandboxPromoteResponse,
    WorkspaceEntry,
    WorkspaceFile,
    WorkspaceState,
    WorkspaceUpdateRequest,
} from './AgentTypes';
import { useCommandCenter, isDangerousAction } from '../context/CommandCenterContext';
import { formatActionResult } from './formatActionResult';

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL ||
    (window.location.protocol === 'file:' ? 'http://localhost:3000' : '');

type AgentStreamFrame =
    | { type: 'pipeline'; pipeline: AgentPipelineEntry[] }
    | { type: 'content'; chunk: string }
    | { type: 'done'; response: AgentChatResponse }
    | { type: 'error'; message: string }
    | { type: 'approval_required'; token: string; nextStep: string; nextAgent: string };

type WorkingStage = 'waiting' | 'generating' | 'applying' | 'verifying' | 'awaiting' | 'done' | 'failed';

const WORKING_STAGE_MESSAGES: Record<WorkingStage, string> = {
    waiting: 'Waiting for model response...',
    generating: 'Generating response...',
    applying: 'Applying changes...',
    verifying: 'Running verification...',
    awaiting: 'Awaiting confirmation...',
    done: 'Done.',
    failed: 'Failed.',
};

function clonePipelineEntries(entries: AgentPipelineEntry[]): AgentPipelineEntry[] {
    return entries.map((entry) => ({
        ...entry,
        items: entry.items ? [...entry.items] : undefined,
    }));
}

function transitionPipeline(
    currentMessageId: string,
    previousEntries: AgentPipelineEntry[],
    nextStage: WorkingStage,
    items?: string[]
): AgentPipelineEntry[] {
    const pipeline = clonePipelineEntries(previousEntries);
    const lastActiveIndex = [...pipeline].reverse().findIndex((entry) => entry.status === 'active');
    if (lastActiveIndex >= 0) {
        const activeIndex = pipeline.length - 1 - lastActiveIndex;
        pipeline[activeIndex] = { ...pipeline[activeIndex], status: 'done' };
    }

    pipeline.push({
        id: `${currentMessageId}-${nextStage}-${pipeline.length + 1}`,
        agent: 'Agent status',
        status: nextStage === 'failed' ? 'error' : nextStage === 'done' ? 'done' : 'active',
        message: WORKING_STAGE_MESSAGES[nextStage],
        ...(items && items.length > 0 ? { items } : {}),
    });

    return pipeline;
}

function describeActionProgress(action: AgentAction): { stage: WorkingStage; message: string; items?: string[] } {
    switch (action.type) {
        case 'readFile':
            return { stage: 'applying', message: 'Reading files...', items: [`Reading ${action.path}`] };
        case 'listDirectory':
            return { stage: 'applying', message: 'Checking workspace tree...', items: [`Checking ${action.path || '.'}`] };
        case 'previewContent':
            return {
                stage: 'applying',
                message: 'Showing preview...',
                items: [action.path || action.title || 'preview'],
            };
        case 'writeFile':
            return { stage: 'applying', message: 'Applying changes...', items: [`Writing ${action.path}`] };
        case 'moveFile':
            return {
                stage: 'applying',
                message: 'Applying changes...',
                items: [`${action.fromPath} \u2192 ${action.toPath}`],
            };
        case 'runCode':
            return { stage: 'applying', message: 'Running code...', items: [action.language] };
        case 'log':
            return { stage: 'applying', message: 'Recording note...', items: [action.level] };
        default:
            return { stage: 'applying', message: 'Processing action...' };
    }
}

function getActionLabel(action: AgentAction): string {
    const pathStr = 'path' in action ? (action as any).path : '';
    switch (action.type) {
        case 'readFile':
            return `Reading  ${pathStr}`;
        case 'writeFile':
            return `Writing  ${pathStr}`;
        case 'moveFile':
            return `Moving  ${(action as any).fromPath} \u2192 ${(action as any).toPath}`;
        case 'listDirectory':
            return `Listing  ${pathStr || '.'}`;
        case 'previewContent':
            return `Preview  ${pathStr || (action as any).title || ''}`;
        default:
            return `Action  ${action.type}`;
    }
}

async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
    const response = await fetch(input, init);
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
    }
    return (await response.json()) as T;
}

export async function getModelCatalog(): Promise<ModelCatalogResponse> {
    return fetchJson<ModelCatalogResponse>(`${API_BASE_URL}/api/models`);
}

export async function getWorkspaceState(sessionId: string): Promise<WorkspaceState> {
    return fetchJson<WorkspaceState>(`${API_BASE_URL}/api/workspace?sessionId=${encodeURIComponent(sessionId)}`);
}

export async function updateWorkspaceState(
    update: WorkspaceUpdateRequest
): Promise<WorkspaceState> {
    return fetchJson<WorkspaceState>(`${API_BASE_URL}/api/workspace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(update),
    });
}

export async function getWorkspaceTree(
    sessionId: string,
    relativePath = '.'
): Promise<WorkspaceEntry[]> {
    const url = `${API_BASE_URL}/api/workspace/tree?sessionId=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(relativePath)}`;
    return fetchJson<WorkspaceEntry[]>(url);
}

export async function getWorkspaceFile(
    sessionId: string,
    relativePath: string
): Promise<WorkspaceFile> {
    const url = `${API_BASE_URL}/api/workspace/file?sessionId=${encodeURIComponent(sessionId)}&path=${encodeURIComponent(relativePath)}`;
    return fetchJson<WorkspaceFile>(url);
}

export async function openWorkspaceInVsCode(sessionId: string, requestedPath?: string) {
    return fetchJson<{ ok: boolean }>(`${API_BASE_URL}/api/desktop/open-vscode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, path: requestedPath }),
    });
}

export async function searchLauncher(query: string): Promise<LauncherSearchResult[]> {
    return fetchJson<LauncherSearchResult[]>(
        `${API_BASE_URL}/api/launcher/search?query=${encodeURIComponent(query)}`
    );
}

export async function resolveLauncherTarget(
    absolutePath: string
): Promise<LauncherTargetResolution> {
    return fetchJson<LauncherTargetResolution>(`${API_BASE_URL}/api/launcher/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: absolutePath }),
    });
}

export async function approveWorkflowStep(token: string, approved: boolean): Promise<void> {
    await fetch(`${API_BASE_URL}/api/workflow/approve-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, approved }),
    });
}

export async function syncSandbox(): Promise<{ ok: boolean; message?: string; output?: string }> {
    const response = await fetch(`${API_BASE_URL}/api/sandbox/sync`, {
        method: 'POST',
    });
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
    }
    return response.json();
}

export async function reviewSandboxChanges(): Promise<SandboxReviewResponse> {
    const response = await fetch(`${API_BASE_URL}/api/sandbox/review`, {
        method: 'POST',
    });
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
    }
    return response.json();
}

export async function promoteSandboxChanges(files: string[]): Promise<SandboxPromoteResponse> {
    const response = await fetch(`${API_BASE_URL}/api/sandbox/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files }),
    });
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || `HTTP ${response.status}`);
    }
    return response.json();
}

interface SendAgentMessageOptions {
    displayMessage?: string;
    userMessageId?: string;
    responseMessageId?: string;
    signal?: AbortSignal;
}

interface StreamingStatus {
    isStreaming: boolean;
    status: string;
    charsPerSecond: number;
}

export const useAgentApi = () => {
    const [streamCount, setStreamCount] = useState(0);
    const [streamingStatus, setStreamingStatus] = useState<StreamingStatus>({
        isStreaming: false,
        status: '',
        charsPerSecond: 0,
    });
    const isStreaming = streamCount > 0;
    const {
        addMessage,
        updateStreamingMessage,
        finalizeStreamingMessage,
        addSystemMessage,
        setPreviewContent,
        addActiveAction,
        updateActiveAction,
        clearActiveActions,
        sessionId,
        workspacePath,
        selectedFilePath,
        selectedModel,
        workflowMode,
        customWorkflowFile,
        setApprovalToken,
    } = useCommandCenter();

    const executeAgentAction = useCallback(
        async (action: AgentAction): Promise<AgentActionSuccess | AgentActionError> => {
            const payload: AgentActionRequest = {
                sessionId,
                workspacePath,
                action,
            };
            const result = await fetchJson<AgentActionSuccess | AgentActionError>(`${API_BASE_URL}/api/agent-action`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (
                result.type === 'success' &&
                (action.type === 'readFile' || action.type === 'previewContent')
            ) {
                const previewText =
                    typeof result.result === 'string'
                        ? result.result
                        : typeof result.result === 'object' &&
                            result.result !== null &&
                            'content' in result.result &&
                            typeof (result.result as { content?: unknown }).content === 'string'
                        ? ((result.result as { content: string }).content)
                        : null;

                if (previewText) {
                    setPreviewContent({
                        path:
                            action.type === 'readFile'
                                ? action.path
                                : action.path || selectedFilePath || null,
                        title:
                            action.type === 'previewContent'
                                ? action.title || action.description || 'preview'
                                : action.path || null,
                        content: previewText,
                    });
                }
            }

            return result;
        },
        [sessionId, selectedFilePath, setPreviewContent, workspacePath]
    );

    const sendAgentMessage = useCallback(
        async (
            message: string,
            options?: SendAgentMessageOptions
        ) => {
        setStreamCount((c) => c + 1);
        setStreamingStatus({ isStreaming: true, status: 'WAITING', charsPerSecond: 0 });
        const currentAgentMessageId = options?.responseMessageId || `agent-${Date.now()}`;
        const modelLabel = `Workflow: ${workflowMode === 'custom' ? 'custom' : 'default'}`;
        let pipelineEntries = transitionPipeline(
            currentAgentMessageId,
            [],
            'waiting',
            [modelLabel]
        );
            let sawServerPipeline = false;
            let enteredGenerating = false;
            let actionLogLines: string[] = [];
            let accumulatedContent = '';
            let totalBytesReceived = 0;
            const streamStartTime = performance.now();

            addMessage({
                id: currentAgentMessageId,
                sender: 'agent',
                content: '',
                timestamp: new Date(),
                isStreaming: true,
                actions: [],
                pipeline: pipelineEntries,
            });

            try {
                const payload: AgentChatRequest = {
                    message,
                    displayMessage: options?.displayMessage ?? message,
                    model: selectedModel,
                    sessionId,
                    workspacePath,
                    selectedFilePath,
                    userMessageId: options?.userMessageId,
                    responseMessageId: currentAgentMessageId,
                    workflowMode,
                    customWorkflowFile,
                };
                const response = await fetch(`${API_BASE_URL}/api/agent-chat-stream`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                    signal: options?.signal,
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(errorText || `Server error: ${response.status}`);
                }

                if (!response.body) {
                    throw new Error('No response body');
                }

                const reader = response.body.getReader();
                const decoder = new TextDecoder('utf-8');
                let bufferedStream = '';
                let completedResponse: AgentChatResponse | null = null;

                const appendActionLog = (line: string) => {
                    actionLogLines.push(line);
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                };

                const applyFrame = (frame: AgentStreamFrame) => {
                    if (frame.type === 'pipeline') {
                        const previousWorkflowSteps = pipelineEntries.filter(
                            (entry) => entry.agent !== 'Agent status'
                        ).length;
                        sawServerPipeline = true;
                        pipelineEntries = clonePipelineEntries(frame.pipeline);
                        const nextWorkflowSteps = pipelineEntries.filter(
                            (entry) => entry.agent !== 'Agent status'
                        ).length;
                        if (nextWorkflowSteps > previousWorkflowSteps) {
                            accumulatedContent = '';
                            actionLogLines = [];
                        }
                        updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                        return;
                    }

                    if (frame.type === 'content') {
                        accumulatedContent += frame.chunk;
                        totalBytesReceived += frame.chunk.length;
                        const elapsed = (performance.now() - streamStartTime) / 1000;
                        const cps = elapsed > 0 ? Math.round(totalBytesReceived / elapsed) : 0;
                        setStreamingStatus({ isStreaming: true, status: 'GENERATING', charsPerSecond: cps });

                        if (!enteredGenerating && !sawServerPipeline) {
                            enteredGenerating = true;
                            pipelineEntries = transitionPipeline(
                                currentAgentMessageId,
                                pipelineEntries,
                                'generating'
                            );
                        }
                        updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                        return;
                    }

                    if (frame.type === 'approval_required') {
                        setApprovalToken(frame.token);
                        setStreamingStatus({ isStreaming: true, status: 'AWAITING APPROVAL', charsPerSecond: 0 });
                        accumulatedContent += `\n[Approval required: ${frame.nextStep} by ${frame.nextAgent}]\n`;
                        updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                        return;
                    }

                    if (frame.type === 'error') {
                        throw new Error(frame.message);
                    }

                    completedResponse = frame.response;
                    if (frame.response.pipeline?.length) {
                        pipelineEntries = clonePipelineEntries(frame.response.pipeline);
                    }
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                };

                while (true) {
                    const { value, done } = await reader.read();
                    if (done) break;

                    bufferedStream += decoder.decode(value, { stream: true });
                    const lines = bufferedStream.split('\n');
                    bufferedStream = lines.pop() || '';

                    for (const rawLine of lines) {
                        const line = rawLine.trim();
                        if (!line) continue;

                        applyFrame(JSON.parse(line) as AgentStreamFrame);
                    }
                }

                bufferedStream += decoder.decode();
                if (bufferedStream.trim()) {
                    applyFrame(JSON.parse(bufferedStream.trim()) as AgentStreamFrame);
                }

                if (!completedResponse) {
                    throw new Error('Stream ended without a final response.');
                }

                const finalData: AgentChatResponse = completedResponse;
                const actions = finalData.actions || [];
                const finalContent = finalData.content || accumulatedContent;
                const meta = {
                    modelProfileId: finalData.modelProfileId,
                    modelUsed: finalData.modelUsed,
                    routeReason: finalData.routeReason,
                };
                const pendingActions: AgentAction[] = [];
                if (actions.length > 0) {
                    pipelineEntries = transitionPipeline(
                        currentAgentMessageId,
                        pipelineEntries,
                        'applying',
                        ['Preparing tool actions']
                    );
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                }

                for (const action of actions) {
                    if (isDangerousAction(action)) {
                        pendingActions.push(action);
                        const logLine = `  \u25b6 ${getActionLabel(action)} \u2014 awaiting confirmation...`;
                        appendActionLog(logLine);
                        continue;
                    }

                    const actionId = `action-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const actionLabel = getActionLabel(action);
                    const act: ActiveAction = {
                        id: actionId,
                        type: action.type,
                        path: 'path' in action ? (action as any).path : undefined,
                        label: actionLabel,
                        status: 'executing',
                        message: 'Executing...',
                    };
                    addActiveAction(act);
                    const logLine = `  \u25b6 ${actionLabel}...`;
                    appendActionLog(logLine);

                    const progress = describeActionProgress(action);
                    addSystemMessage(progress.message);
                    pipelineEntries = transitionPipeline(
                        currentAgentMessageId,
                        pipelineEntries,
                        progress.stage,
                        progress.items
                    );
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));

                    const actionResult = await executeAgentAction(action);
                    if (actionResult.type === 'success') {
                        updateActiveAction(actionId, { status: 'done', message: actionResult.message });
                        const doneLogLine = `  \u2713 ${actionLabel} \u2014 done`;
                        appendActionLog(doneLogLine);

                        if (
                            action.type === 'readFile' ||
                            action.type === 'previewContent'
                        ) {
                            const previewText =
                                typeof actionResult.result === 'string'
                                    ? actionResult.result
                                    : typeof actionResult.result === 'object' &&
                                        actionResult.result !== null &&
                                        'content' in actionResult.result &&
                                        typeof (actionResult.result as { content?: unknown }).content === 'string'
                                    ? ((actionResult.result as { content: string }).content)
                                    : null;
                            if (previewText) {
                                setPreviewContent({
                                    path:
                                        action.type === 'readFile'
                                            ? action.path
                                            : action.path || selectedFilePath || null,
                                    title:
                                        action.type === 'previewContent'
                                            ? action.title || action.description || 'preview'
                                            : action.path || null,
                                    content: previewText,
                                });
                            }
                        }
                        if (action.type === 'writeFile' || action.type === 'moveFile') {
                            addSystemMessage(WORKING_STAGE_MESSAGES.verifying);
                            pipelineEntries = transitionPipeline(
                                currentAgentMessageId,
                                pipelineEntries,
                                'verifying',
                                [actionResult.message]
                            );
                            updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                        }
                        const detail = formatActionResult(action, actionResult.result);
                        addSystemMessage(`${actionResult.message}${detail}`);
                    } else {
                        updateActiveAction(actionId, { status: 'error', message: actionResult.message });
                        const errLogLine = `  \u2717 ${actionLabel} \u2014 failed: ${actionResult.message}`;
                        appendActionLog(errLogLine);

                        pipelineEntries = transitionPipeline(
                            currentAgentMessageId,
                            pipelineEntries,
                            'failed',
                            [actionResult.message]
                        );
                        updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                        addSystemMessage(`Error: ${actionResult.message}`);
                        throw new Error(actionResult.message);
                    }
                }

                if (pendingActions.length > 0) {
                    pipelineEntries = transitionPipeline(
                        currentAgentMessageId,
                        pipelineEntries,
                        'awaiting',
                        [`Awaiting confirmation for ${pendingActions.length} action${pendingActions.length === 1 ? '' : 's'}`]
                    );
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                } else {
                    pipelineEntries = transitionPipeline(currentAgentMessageId, pipelineEntries, 'done');
                    addSystemMessage(WORKING_STAGE_MESSAGES.done);
                    updateStreamingMessage(currentAgentMessageId, accumulatedContent, pipelineEntries, actionLogLines.join('\n'));
                }

                const finalActionLog = actionLogLines.join('\n');
                finalizeStreamingMessage(currentAgentMessageId, finalContent, pendingActions, meta, pipelineEntries, finalActionLog);
            } catch (error: any) {
                if (error?.name === 'AbortError') {
                    addSystemMessage('Stream aborted by user.');
                    finalizeStreamingMessage(
                        currentAgentMessageId,
                        accumulatedContent + '\n\n— ABORTED BY OPERATOR —',
                        [],
                        undefined,
                        pipelineEntries,
                        actionLogLines.join('\n')
                    );
                } else {
                    console.error('API Error:', error);
                    const errorMessage =
                        error instanceof Error ? error.message : 'An unknown error occurred.';
                    pipelineEntries = transitionPipeline(
                        currentAgentMessageId,
                        pipelineEntries,
                        'failed',
                        [errorMessage]
                    );
                    addSystemMessage(`Failed: ${errorMessage}`);
                    finalizeStreamingMessage(
                        currentAgentMessageId,
                        `Error communicating with server: ${errorMessage}`,
                        [],
                        undefined,
                        pipelineEntries,
                        actionLogLines.join('\n')
                    );
                }
            } finally {
                setStreamCount((c) => {
                    const next = Math.max(0, c - 1);
                    if (next === 0) {
                        setStreamingStatus({ isStreaming: false, status: '', charsPerSecond: 0 });
                    }
                    return next;
                });
                clearActiveActions();
            }
        },
        [
            addMessage,
            updateStreamingMessage,
            finalizeStreamingMessage,
            addSystemMessage,
            addActiveAction,
            updateActiveAction,
            clearActiveActions,
            executeAgentAction,
            selectedModel,
            workflowMode,
            customWorkflowFile,
            sessionId,
            workspacePath,
            selectedFilePath,
            setPreviewContent,
            setApprovalToken,
        ]
    );

    return { isStreaming, streamingStatus, sendAgentMessage, executeAgentAction };
};
