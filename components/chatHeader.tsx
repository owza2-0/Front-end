import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FolderTree, RefreshCw, Settings2, Workflow } from 'lucide-react';
import { cn } from '../lib/utils';

interface ModelOption {
  id: string;
  label: string;
  ready: boolean;
  tag?: string;
}

export function ChatHeader({
  model,
  onModelChange,
  onOpenSettings,
  onToggleWorkspace,
  isStreaming,
  status,
  charsPerSecond,
  models,
  workflowActive,
  onToggleWorkflow,
}: {
  model: string;
  onModelChange: (id: string) => void;
  onOpenSettings: () => void;
  onToggleWorkspace: () => void;
  isStreaming: boolean;
  status: string;
  charsPerSecond: number;
  models: ModelOption[];
  workflowActive: boolean;
  onToggleWorkflow: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const active = models.find((m) => m.id === model) ?? models[0];

  return (
    <header className="relative z-20 flex items-center justify-between gap-3 border-b border-border bg-panel px-4 py-2.5 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2">
          <span
            className="flex size-8 items-center justify-center rounded-md border border-primary/40 bg-primary/10 font-mono text-sm font-bold text-primary shadow-glow"
            aria-hidden="true"
          >
            {'>_'}
          </span>
          <div className="hidden flex-col sm:flex">
            <span className="font-mono text-sm font-semibold tracking-[0.25em] text-foreground">
              DEEPFLOW
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-muted-foreground">
              Agent Console
            </span>
          </div>
        </div>

        {/* Live status readout */}
        <div
          className="ml-2 hidden items-center gap-2 font-mono text-[10px] uppercase tracking-widest md:flex"
          aria-live="polite"
        >
          {isStreaming ? (
            <>
              <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" aria-hidden="true" />
              <span className="text-primary text-glow">{status}</span>
              <span className="tabular-nums text-muted-foreground">{charsPerSecond} c/s</span>
            </>
          ) : (
            <>
              <span className="size-1.5 rounded-full bg-primary/60" aria-hidden="true" />
              <span className="text-muted-foreground">IDLE // AWAITING COMMAND</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Model picker - pill buttons */}
        <div className="hidden sm:flex items-center gap-1 mr-1">
          {models.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                if (!workflowActive) onModelChange(m.id);
              }}
              disabled={workflowActive}
              className={cn(
                'rounded-md px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors',
                model === m.id && !workflowActive
                  ? 'bg-primary/15 text-primary border border-primary/40'
                  : 'border border-border text-muted-foreground hover:border-primary/30 hover:text-foreground',
                workflowActive && 'opacity-40 cursor-not-allowed',
              )}
              title={m.label}
            >
              <span className={`inline-block size-1.5 rounded-full mr-1.5 ${m.ready ? 'bg-primary' : 'bg-muted-foreground/40'}`} />
              {m.label}
            </button>
          ))}
        </div>

        {/* Model selector dropdown (visible on small screens) */}
        <div className="relative sm:hidden" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="listbox"
            aria-expanded={open}
            className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 font-mono text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
          >
            <span className={`size-1.5 rounded-full ${active?.ready ? 'bg-primary' : 'bg-muted-foreground/40'}`} aria-hidden="true" />
            <span className="max-w-28 truncate sm:max-w-none">{active?.label || model}</span>
            <ChevronDown
              className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-180')}
              aria-hidden="true"
            />
          </button>

          {open && (
            <ul
              role="listbox"
              aria-label="Select model"
              className="animate-fade-up absolute right-0 top-full mt-1.5 w-56 overflow-hidden rounded-lg border border-border bg-popover shadow-glow"
            >
              {models.map((m) => (
                <li key={m.id} role="option" aria-selected={m.id === model}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!workflowActive) onModelChange(m.id);
                      setOpen(false);
                    }}
                    disabled={workflowActive}
                    className={cn(
                      'flex w-full items-center justify-between px-3 py-2.5 text-left font-mono text-xs transition-colors hover:bg-accent',
                      m.id === model ? 'text-primary' : 'text-foreground',
                      workflowActive && 'opacity-40 cursor-not-allowed',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {m.id === model && (
                        <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                      )}
                      {m.label}
                    </span>
                    <span className="text-[9px] uppercase tracking-widest text-muted-foreground">
                      {m.ready ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Workflow toggle button */}
        <button
          type="button"
          onClick={onToggleWorkflow}
          className={cn(
            'flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors',
            workflowActive
              ? 'border-primary/60 bg-primary/15 text-primary'
              : 'border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground',
          )}
          aria-label="Toggle workflow mode"
          title={workflowActive ? 'Workflow active - overrides model selection' : 'Enable workflow'}
        >
          <Workflow className={cn('size-3.5', workflowActive && 'text-primary')} aria-hidden="true" />
          <span className="hidden sm:inline">{workflowActive ? 'Workflow ON' : 'Workflow'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRefreshing(true);
            setTimeout(() => setRefreshing(false), 800);
          }}
          className="rounded-md border border-border bg-card p-2 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          aria-label="Refresh models"
        >
          <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleWorkspace}
          className="rounded-md border border-border bg-card p-2 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          aria-label="Toggle workspace panel"
        >
          <FolderTree className="size-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-md border border-border bg-card p-2 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          aria-label="Open settings"
        >
          <Settings2 className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
