import React, { useState } from 'react';
import { Square, Zap } from 'lucide-react';
import { cn } from '../lib/utils';
import { useCommandCenter } from '../context/CommandCenterContext';

interface ChatInputProps {
  onExecute: (prompt: string, userMessageId: string, responseMessageId: string) => void;
  onAbort: () => void;
  isStreaming: boolean;
}

export const ChatInput: React.FC<ChatInputProps> = ({ onExecute, onAbort, isStreaming }) => {
  const [input, setInput] = useState('');
  const { workspacePath, selectedFilePath } = useCommandCenter();

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    const userMessageId = `user-${Date.now()}`;
    const responseMessageId = `agent-${Date.now()}`;

    onExecute(trimmed, userMessageId, responseMessageId);
    setInput('');
  };

  return (
    <div className="border-t border-border bg-panel px-3 pb-3 pt-2 backdrop-blur-md sm:px-4 sm:pb-4">
      <div
        className={cn(
          'mx-auto max-w-4xl rounded-xl border bg-card transition-all duration-300',
          isStreaming
            ? 'border-primary/50 shadow-glow'
            : 'border-border focus-within:border-primary/50 focus-within:shadow-glow',
        )}
      >
        <div className="flex items-start gap-2 px-3 pt-3">
          <span className="mt-1 select-none font-mono text-sm font-bold text-primary" aria-hidden="true">
            {'>_'}
          </span>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.keyCode !== 229
              ) {
                e.preventDefault();
                submit();
              }
            }}
            rows={2}
            placeholder={isStreaming ? "Agent is responding — type to queue next command..." : "Enter command for the agent..."}
            aria-label="Command input"
            className="w-full resize-none bg-transparent font-mono text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          <div className="min-w-0">
            <span className="hidden font-mono text-[10px] uppercase tracking-widest text-muted-foreground/60 sm:block">
              mount: {workspacePath || 'NONE'}
              {selectedFilePath && <> &middot; target: {selectedFilePath}</>}
              &nbsp;&middot; enter to execute &middot; shift+enter for newline
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/60 sm:hidden">
              {workspacePath || 'NONE'}
            </span>
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onAbort}
              className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-destructive transition-colors hover:bg-destructive/20"
            >
              <Square className="size-3 fill-current" aria-hidden="true" />
              Abort
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!input.trim()}
              className="flex items-center gap-2 rounded-md bg-primary px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary-foreground transition-all hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:hover:brightness-100"
            >
              <Zap className="size-3 fill-current" aria-hidden="true" />
              Execute
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
