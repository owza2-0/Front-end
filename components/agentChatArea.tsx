import React from 'react';
import { AgentMessage } from './agentMessage';
import { useCommandCenter } from '../context/CommandCenterContext';
import { ScrollArea } from './ui/scroll-area';

export const AgentChatArea: React.FC = () => {
    const { messages } = useCommandCenter();

    return (
        <ScrollArea className="flex-1" aria-live="polite">
            {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
                    <span className="flex size-14 items-center justify-center rounded-xl border border-primary/40 bg-primary/10 font-mono text-xl font-bold text-primary shadow-glow">
                        {'>_'}
                    </span>
                    <div className="space-y-1">
                        <p className="font-mono text-sm uppercase tracking-[0.3em] text-foreground">
                            DEEPFLOW Online
                        </p>
                        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                            Workspace mounted. Enter a command below and watch the agent
                            stream its work in real time.
                        </p>
                    </div>
                </div>
            ) : (
                <div className="mx-auto max-w-4xl space-y-8 px-4 py-6 sm:px-6">
                    {messages.map((message) => (
                        <AgentMessage key={message.id} message={message} streaming={message.isStreaming} />
                    ))}
                </div>
            )}
        </ScrollArea>
    );
};
