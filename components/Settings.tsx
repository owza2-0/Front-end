import React, { useState, useEffect, useCallback } from 'react';
import { X, KeyRound, Database, Eraser } from 'lucide-react';
import { useCommandCenter } from '../context/CommandCenterContext';
import { getModelCatalog, syncSandbox, reviewSandboxChanges, promoteSandboxChanges } from '../lib/api';
import { WorkflowDefinition, WorkflowMode, ModelProfile } from '../lib/AgentTypes';
import { SandboxPromotionDialog } from './sandboxPromotionDialog';

interface SettingsProps {
  open: boolean;
  onClose: () => void;
}

interface WorkflowStepEditor {
  task: string;
  agent: string;
  focusMode: string;
}

const EMPTY_STEP: WorkflowStepEditor = { task: '', agent: 'gemini-2.0-flash', focusMode: '' };

const FOCUS_MODES: Record<string, Array<{ value: string; label: string }>> = {
  'gpt-4o-mini': [
    { value: '', label: 'Default (system.md)' },
    { value: 'planner', label: 'Planner' },
    { value: 'optimizer', label: 'Optimizer' },
  ],
  'deepseek-chat': [
    { value: '', label: 'Default (system.md)' },
    { value: 'risk-analyst', label: 'Risk Analyst' },
    { value: 'grader', label: 'Grader' },
    { value: 'documenter', label: 'Documenter' },
  ],
  'gemini-2.0-flash': [
    { value: '', label: 'Default (system.md)' },
  ],
};

export const Settings: React.FC<SettingsProps> = ({ open, onClose }) => {
  const {
    selectedModel,
    setSelectedModel,
    sessionId,
    clearMessages,
    workflowMode,
    setWorkflowMode,
    customWorkflowFile,
    setCustomWorkflowFile,
    workflowTasks,
    setWorkflowTasks,
  } = useCommandCenter();
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState<ModelProfile[]>([]);
  const [message, setMessage] = useState('');
  const [, setLoading] = useState(false);
  const [activeWorkflow, setActiveWorkflow] = useState<WorkflowDefinition | null>(null);
  const [savingWorkflow, setSavingWorkflow] = useState(false);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [workflowName, setWorkflowName] = useState('Custom Workflow');
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStepEditor[]>([
    { task: 'Planera och riskbedöm', agent: 'gpt-4o-mini', focusMode: 'planner' },
    { task: 'Koda', agent: 'gemini-2.0-flash', focusMode: '' },
    { task: 'Granska och presentera', agent: 'gpt-4o-mini', focusMode: 'optimizer' },
  ]);
  const [showSandboxPromotion, setShowSandboxPromotion] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const loadModels = async () => {
    setLoading(true);
    try {
      const catalog = await getModelCatalog();
      setModels(catalog.models);
      setMessage('Models updated!');
    } catch {
      setMessage('Could not load models');
    }
    setLoading(false);
    setTimeout(() => setMessage(''), 3000);
  };

  const loadWorkflow = useCallback(async (mode: WorkflowMode = workflowMode) => {
    try {
      const query = new URLSearchParams({ mode });
      if (mode === 'custom' && customWorkflowFile) {
        query.set('file', customWorkflowFile);
      }
      const response = await fetch(`/api/workflow?${query.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setActiveWorkflow(data);
        if (mode === 'custom' && data.steps) {
          setWorkflowSteps(data.steps.map((s: { task: string; agent: string; focusMode?: string }) => ({ task: s.task, agent: s.agent, focusMode: s.focusMode || '' })));
          setWorkflowName(data.name || 'Custom Workflow');
        }
      } else {
        setActiveWorkflow(null);
      }
    } catch {
      setActiveWorkflow(null);
    }
  }, [workflowMode, customWorkflowFile]);

  const saveApiKey = async () => {
    if (!apiKey.trim()) { setMessage('Enter a valid API key'); return; }
    try {
      const response = await fetch('/api/settings/api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      if (response.ok) {
        setMessage('API key saved!');
        setApiKey('');
        await loadModels();
      } else {
        setMessage('Could not save API key');
      }
    } catch { setMessage('Error saving API key'); }
    setTimeout(() => setMessage(''), 3000);
  };

  const saveWorkflow = async () => {
    if (!workflowTasks.trim()) { setMessage('Enter at least one task'); setTimeout(() => setMessage(''), 3000); return; }
    setSavingWorkflow(true);
    try {
      const response = await fetch('/api/workflow/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tasks: workflowTasks }),
      });
      if (response.ok) {
        const data = await response.json();
        setWorkflowMode('custom');
        if (data.filename) setCustomWorkflowFile(data.filename);
        setActiveWorkflow(data.workflow);
        setMessage('Workflow saved!');
      } else { setMessage('Could not save workflow'); }
    } catch { setMessage('Error saving workflow'); }
    finally { setSavingWorkflow(false); setTimeout(() => setMessage(''), 3000); }
  };

  const saveAdvancedWorkflow = async () => {
    const validSteps = workflowSteps.filter((s) => s.task.trim());
    if (validSteps.length === 0) { setMessage('Enter at least one step'); setTimeout(() => setMessage(''), 3000); return; }
    setSavingWorkflow(true);
    try {
      const response = await fetch('/api/workflow/save-advanced', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: workflowName.trim() || 'Custom Workflow',
          steps: validSteps.map(s => ({ task: s.task, agent: s.agent, focusMode: s.focusMode || undefined })),
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setWorkflowMode('custom');
        if (data.filename) setCustomWorkflowFile(data.filename);
        setActiveWorkflow(data.workflow);
        setMessage('Workflow saved!');
      } else { setMessage('Could not save workflow'); }
    } catch { setMessage('Error saving workflow'); }
    finally { setSavingWorkflow(false); setTimeout(() => setMessage(''), 3000); }
  };

  useEffect(() => {
    if (open) { loadModels(); void loadWorkflow(); }
  }, [open, workflowMode, customWorkflowFile, loadWorkflow]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm transition-opacity duration-200 ${!open ? 'pointer-events-none opacity-0' : ''}`}
      role="dialog"
      aria-modal={open ? "true" : undefined}
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-md overflow-hidden rounded-xl border border-border bg-popover shadow-glow transition-all duration-200 ${!open ? 'scale-95 opacity-0' : 'animate-fade-up'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Scanline accent */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px overflow-hidden" aria-hidden="true">
          <div className="h-full w-full bg-primary/60" />
        </div>

        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-foreground">
            System Config
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto scrollbar-thin p-4">
          {/* API key */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              <KeyRound className="size-3" />
              API Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-••••••••••••••••"
              className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <button
              type="button"
              onClick={saveApiKey}
              className="w-full rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-primary transition-colors hover:bg-primary/20"
            >
              Save
            </button>
          </div>

          {/* Chat & Memory */}
          <div className="space-y-2 border-t border-border pt-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Chat & Memory
            </p>
            <button
              type="button"
              onClick={() => { clearMessages(); setMessage('Chat cleared!'); setTimeout(() => setMessage(''), 2000); }}
              className="flex w-full items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 font-mono text-xs text-destructive transition-colors hover:bg-destructive/15"
            >
              <Eraser className="size-3.5" />
              Clear Chat History
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const response = await fetch('/api/memory/dump', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sessionId }),
                  });
                  setMessage(response.ok ? 'Memory dumped to workspace/MEMORY.md' : 'Could not create memory dump');
                } catch { setMessage('Error creating memory dump'); }
                setTimeout(() => setMessage(''), 3000);
              }}
              className="flex w-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2 font-mono text-xs text-foreground transition-colors hover:border-primary/40"
            >
              <Database className="size-3.5 text-primary" />
              Dump Memory
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  setMessage('Syncing sandbox...');
                  const result = await syncSandbox();
                  setMessage(result.ok ? 'Sandbox synced!' : 'Could not sync sandbox');
                } catch { setMessage('Error syncing sandbox'); }
                setTimeout(() => setMessage(''), 3000);
              }}
              className="flex w-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2 font-mono text-xs text-foreground transition-colors hover:border-primary/40"
            >
              <Database className="size-3.5 text-primary" />
              Sync Sandbox
            </button>
            <button
              type="button"
              onClick={() => setShowSandboxPromotion(true)}
              className="flex w-full items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-xs text-primary transition-colors hover:bg-primary/20"
            >
              <Database className="size-3.5" />
              Review &amp; Promote
            </button>
          </div>

          {/* Workflow */}
          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Workflow</p>
              <button
                type="button"
                onClick={() => setAdvancedMode(!advancedMode)}
                className="text-xs text-primary border border-primary/30 px-2 py-0.5 rounded font-mono"
              >
                {advancedMode ? 'Simple' : 'Advanced'}
              </button>
            </div>

            {advancedMode ? (
              <>
                <input
                  type="text"
                  value={workflowName}
                  onChange={(e) => setWorkflowName(e.target.value)}
                  placeholder="Workflow name"
                  className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none focus:ring-1 focus:ring-ring"
                />
                {workflowSteps.map((step, index) => (
                  <div key={index} className="space-y-1 rounded-md border border-border bg-card p-2">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[10px] text-muted-foreground">Step {index + 1}</span>
                      <button
                        type="button"
                        onClick={() => setWorkflowSteps((prev) => prev.filter((_, i) => i !== index))}
                        className="ml-auto text-[10px] text-destructive font-mono"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={step.task}
                      onChange={(e) => setWorkflowSteps((prev) => prev.map((s, i) => i === index ? { ...s, task: e.target.value } : s))}
                      placeholder="Task description"
                      className="w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <select
                        value={step.agent}
                        onChange={(e) => setWorkflowSteps((prev) => prev.map((s, i) => i === index ? { ...s, agent: e.target.value, focusMode: '' } : s))}
                        className="flex-1 rounded border border-input bg-background px-2 py-1 font-mono text-xs text-foreground focus:border-primary/60 focus:outline-none"
                      >
                        {models.length > 0
                          ? models.map((model) => (
                              <option key={model.id} value={model.id} disabled={!model.ready}>
                                {model.label} {model.ready ? '' : '(offline)'}
                              </option>
                            ))
                          : <>
                              <option value="gpt-4o-mini">GPT-4o Mini</option>
                              <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
                              <option value="deepseek-chat">DeepSeek Chat</option>
                            </>
                        }
                      </select>
                      <select
                        value={step.focusMode}
                        onChange={(e) => setWorkflowSteps((prev) => prev.map((s, i) => i === index ? { ...s, focusMode: e.target.value } : s))}
                        className="w-28 rounded border border-input bg-background px-2 py-1 font-mono text-xs text-foreground focus:border-primary/60 focus:outline-none"
                      >
                        {(FOCUS_MODES[step.agent] || FOCUS_MODES['gemini-2.0-flash']).map((fm) => (
                          <option key={fm.value} value={fm.value}>{fm.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setWorkflowSteps((prev) => [...prev, { ...EMPTY_STEP }])}
                  className="w-full rounded-md border border-dashed border-border bg-card px-3 py-2 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  + Add Step
                </button>
                <button
                  type="button"
                  onClick={() => void saveAdvancedWorkflow()}
                  disabled={savingWorkflow}
                  className="w-full rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
                >
                  {savingWorkflow ? 'Saving...' : 'Save Workflow (Advanced)'}
                </button>
              </>
            ) : (
              <>
                <select
                  value={workflowMode}
                  onChange={(e) => setWorkflowMode(e.target.value as WorkflowMode)}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-sm text-foreground focus:border-primary/60 focus:outline-none"
                >
                  <option value="default">Use default</option>
                  <option value="custom">Custom workflow</option>
                </select>
                <textarea
                  value={workflowTasks}
                  onChange={(e) => setWorkflowTasks(e.target.value)}
                  placeholder="Code, Validate, Document"
                  rows={2}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-sm text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none resize-none"
                />
                <button
                  type="button"
                  onClick={() => void saveWorkflow()}
                  disabled={savingWorkflow}
                  className="w-full rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-xs uppercase tracking-wider text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
                >
                  {savingWorkflow ? 'Saving...' : 'Save Workflow'}
                </button>
              </>
            )}

            {activeWorkflow && (
              <div className="rounded-md border border-border bg-card p-2 font-mono text-[10px] text-muted-foreground">
                <p className="font-semibold text-foreground">{activeWorkflow.name}</p>
                {activeWorkflow.steps.map((step, index) => (
                  <p key={`${step.agent}-${step.task}-${index}`} className="text-primary">
                    {index + 1}. {step.task} &rarr; {step.agent}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Default Agent */}
          <div className="space-y-1.5 border-t border-border pt-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Default Agent</p>
            <div className="space-y-1">
              {(models.length > 0 ? models : [
                { id: 'gpt-4o-mini', label: 'GPT-4o Mini', ready: false, description: '', backend: 'openai' as const, providerModel: 'gpt-4o-mini', supportsTools: true, supportsStreaming: true },
                { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash Lite', ready: false, description: '', backend: 'vertex' as const, providerModel: 'gemini-2.0-flash', supportsTools: true, supportsStreaming: true },
                { id: 'deepseek-chat', label: 'DeepSeek Chat', ready: false, description: '', backend: 'deepseek' as const, providerModel: 'deepseek-chat', supportsTools: true, supportsStreaming: true },
              ]).map((m: ModelProfile) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedModel(m.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
                    selectedModel === m.id
                      ? 'border-primary/60 bg-primary/10 text-primary'
                      : 'border-border bg-card text-foreground hover:border-primary/40'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`size-1.5 rounded-full ${selectedModel === m.id ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
                    {m.label}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                    {m.ready !== undefined ? (m.ready ? 'ONLINE' : 'OFFLINE') : ''}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Status message */}
          {message && (
            <div className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-xs text-primary">
              {message}
            </div>
          )}
        </div>
      </div>

      {/* Sandbox promotion dialog */}
      <SandboxPromotionDialog
        open={showSandboxPromotion}
        onOpenChange={setShowSandboxPromotion}
        onReviewChanges={reviewSandboxChanges}
        onPromoteChanges={promoteSandboxChanges}
      />
    </div>
  );
};
