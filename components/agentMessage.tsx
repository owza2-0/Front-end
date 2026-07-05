import React, { useMemo } from 'react';
import { AgentMessageType, AgentAction, AgentWriteFileAction } from '../lib/AgentTypes';
import { Button } from './ui/button';
import { useCommandCenter } from '../context/CommandCenterContext';
import { useAgentApi, approveWorkflowStep } from '../lib/api';
import { formatActionResult } from '../lib/formatActionResult';
import { CodeBlock } from './codeBlock';
import { Terminal, User } from 'lucide-react';
import { cn } from '../lib/utils';

type Segment =
  | { type: 'text'; content: string }
  | { type: 'code'; content: string; lang: string; filename: string };

/**
 * Parse flat markdown-style content into text + code segments.
 * Detects ```fence blocks with optional language and // filename: hint.
 */
function parseContentToSegments(content: string): Segment[] {
  if (!content) return [{ type: 'text', content: '' }];

  const segments: Segment[] = [];
  const lines = content.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = line.match(/^```(\w*)/);

    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i++;
      let filename = `code.${lang || 'txt'}`;

      while (i < lines.length) {
        if (lines[i].startsWith('```')) {
          i++;
          break;
        }
        // Detect filename from comment
        const fileHint = lines[i].match(/\/\/\s*filename:\s*(.+)/i);
        if (fileHint) {
          filename = fileHint[1].trim();
        }
        codeLines.push(lines[i]);
        i++;
      }

      segments.push({
        type: 'code',
        content: codeLines.join('\n'),
        lang,
        filename,
      });
    } else {
      const textLines: string[] = [];
      while (i < lines.length && !lines[i].startsWith('```')) {
        textLines.push(lines[i]);
        i++;
      }
      segments.push({ type: 'text', content: textLines.join('\n') });
    }
  }

  return segments;
}

interface AgentMessageProps {
  message: AgentMessageType;
  streaming?: boolean;
}

function getActionLabel(action: AgentAction): string {
  switch (action.type) {
    case 'writeFile':
      return action.description || `Write file: ${action.path}`;
    case 'readFile':
      return action.description || `Read file: ${action.path}`;
    case 'listDirectory':
      return action.description || `List directory: ${action.path}`;
    case 'moveFile':
      return action.description || `Move: ${action.fromPath} → ${action.toPath}`;
    case 'previewContent':
      return action.description || `Preview${action.path ? `: ${action.path}` : ''}`;
    default:
      return `Unknown action: ${action.type}`;
  }
}

export const AgentMessage: React.FC<AgentMessageProps> = ({ message, streaming = false }) => {
  const { requestActionConfirmation, addSystemMessage, approvalToken, setApprovalToken } = useCommandCenter();
  const { executeAgentAction } = useAgentApi();
  const isUser = message.sender === 'user';
  const displayContent = message.content || '';
  const hasActionLog = Boolean(message.actionLog && message.actionLog.trim());
  const needsApproval = message.pipeline?.some((e) => e.status === 'waiting_approval');

  // Memoized segment parsing
  const segments = useMemo(() => parseContentToSegments(displayContent), [displayContent]);

  const handleApproval = async (approved: boolean) => {
    if (!approvalToken) return;
    try {
      await approveWorkflowStep(approvalToken, approved);
      setApprovalToken(null);
      addSystemMessage(approved ? 'Approved - continuing with next step.' : 'Rejected by user.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      addSystemMessage(`Approval error: ${msg}`);
    }
  };

  const handleActionClick = async (action: AgentAction) => {
    if (action.requiresConfirmation) {
      requestActionConfirmation(action);
      return;
    }

    const result = await executeAgentAction(action);
    if (result.type === 'success') {
      const detail = formatActionResult(action, result.result);
      addSystemMessage(`${result.message}${detail}`);
    } else {
      addSystemMessage(`Error: ${result.message}`);
    }
  };

  return (
    <div className={cn('animate-fade-up flex gap-3', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-md border',
          isUser
            ? 'border-border bg-secondary text-secondary-foreground'
            : 'border-primary/40 bg-primary/10 text-primary shadow-glow',
        )}
        aria-hidden="true"
      >
        {isUser ? <User className="size-4" /> : <Terminal className="size-4" />}
      </div>

      <div className={cn('min-w-0 flex-1 space-y-1')}>
        {/* Header */}
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'font-mono text-[11px] font-medium uppercase tracking-[0.2em]',
              isUser ? 'text-muted-foreground' : 'text-primary text-glow',
            )}
          >
            {isUser ? 'OPERATOR' : 'AGENT'}
          </span>
          <span className="font-mono text-[10px] tabular-nums text-muted-foreground/60">
            {message.timestamp instanceof Date
              ? message.timestamp.toLocaleTimeString('en-GB', { hour12: false })
              : message.timestamp}
          </span>
          {message.isStreaming && (
            <span className="font-mono text-[10px] uppercase tracking-widest text-primary">
              <span className="size-1.5 rounded-full bg-primary animate-pulse-dot inline-block mr-1" aria-hidden="true" />
              streaming
            </span>
          )}
          {!isUser && message.modelUsed && (
            <span className="ml-auto rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary">
              {message.modelUsed}
            </span>
          )}
        </div>

        {/* Content area */}
        <div
          className={cn(
            isUser
              ? 'max-w-[85%] rounded-lg rounded-tr-sm border border-border bg-card px-4 py-3 sm:max-w-[70%]'
              : 'space-y-2',
          )}
        >
          {/* Pipeline entries (agent only) */}
          {!isUser && message.pipeline && message.pipeline.length > 0 && (
            <div className="mb-3 space-y-1 border-b border-border pb-3">
              {message.pipeline.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    'flex items-center gap-2 text-[10px] uppercase tracking-wider whitespace-nowrap',
                    entry.status === 'active'
                      ? 'text-primary'
                      : entry.status === 'error'
                        ? 'text-destructive'
                        : entry.status === 'waiting_approval'
                          ? 'text-yellow-400'
                          : 'text-muted-foreground',
                  )}
                >
                  <span>
                    {entry.status === 'active' ? '\u25b6' : entry.status === 'done' ? '\u2713' : entry.status === 'waiting_approval' ? '\u26a0' : '\u2717'}
                  </span>
                  <span className="font-bold">{entry.agent}</span>
                  <span className="text-muted-foreground">{entry.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Approval gate */}
          {needsApproval && (
            <div className="mb-3 rounded border border-yellow-500/30 bg-yellow-900/10 p-3">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-yellow-400">
                Human approval required before next step
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => handleApproval(true)}
                  disabled={!approvalToken}
                  className="rounded-md border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-xs text-primary transition-colors hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleApproval(false)}
                  disabled={!approvalToken}
                  className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-1 font-mono text-xs text-destructive transition-colors hover:bg-destructive/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {/* Action log (agent only) */}
          {!isUser && hasActionLog && (
            <div className="mb-3 space-y-0.5 border-b border-border pb-3">
              {message.actionLog!.split('\n').map((line, i) => {
                const isRead = line.includes('Reading');
                const isWrite = line.includes('Writing');
                const isDone = line.includes('\u2713');
                const isError = line.includes('\u2717');
                const isAwaiting = line.includes('awaiting');
                let colorClass = 'text-muted-foreground';
                if (isDone) colorClass = 'text-primary';
                else if (isError) colorClass = 'text-destructive';
                else if (isWrite) colorClass = 'text-amber-400';
                else if (isRead) colorClass = 'text-cyan-400';
                else if (isAwaiting) colorClass = 'text-yellow-400';

                return (
                  <p key={`log-${i}-${line.slice(0, 20)}`} className={cn('font-mono text-[11px] leading-5', colorClass)}>
                    {line}
                  </p>
                );
              })}
            </div>
          )}

          {/* Segments (text + code) */}
          {segments.map((seg, i) => {
            if (seg.type === 'code') {
              return (
                <CodeBlock
                  key={`seg-${i}-${seg.type}-${seg.content.slice(0, 20)}`}
                  code={seg.content}
                  filename={seg.filename}
                  lang={seg.lang}
                  streaming={streaming && i === segments.length - 1}
                />
              );
            }
            return (
              <p
                key={`seg-${i}-${seg.type}-${seg.content.slice(0, 20)}`}
                className="text-[15px] leading-relaxed text-foreground/90 whitespace-pre-wrap break-words"
              >
                {seg.content || '\u00a0'}
                {streaming && i === segments.length - 1 && seg.content !== '' && (
                  <span className="caret" aria-hidden="true" />
                )}
              </p>
            );
          })}

          {/* Blinking cursor when empty and streaming */}
          {streaming && segments.length === 1 && segments[0].content === '' && (
            <span className="caret" aria-hidden="true" />
          )}
        </div>

        {/* Action buttons */}
        {!isUser && message.actions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {message.actions.map((action, index) => (
              <Button
                key={`${message.id}-action-${index}`}
                type="button"
                variant="ghost"
                className="rounded-md border border-border bg-card px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:bg-accent hover:text-foreground"
                onClick={() => handleActionClick(action)}
              >
                {action.requiresConfirmation ? '[CONFIRM]' : '[EXEC]'}: {getActionLabel(action)}
              </Button>
            ))}
          </div>
        )}

        {/* Route reason */}
        {!isUser && message.routeReason && (
          <p className="pt-1 font-mono text-[10px] leading-5 text-muted-foreground/60">
            // {message.routeReason}
          </p>
        )}
      </div>
    </div>
  );
};

export type { AgentWriteFileAction };
