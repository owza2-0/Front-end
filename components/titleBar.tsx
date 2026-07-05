import React, { useEffect, useState } from 'react';
import { Terminal, Minus, Maximize2, Minimize2, X } from 'lucide-react';

const isElectron = typeof window !== 'undefined' && !!window.desktopApi;

export const TitleBar: React.FC = () => {
    const [isMaximized, setIsMaximized] = useState(false);

    useEffect(() => {
        if (!window.desktopApi) return;
        void window.desktopApi.isMaximized().then(setIsMaximized);
        return window.desktopApi.onMaximizedChanged(setIsMaximized);
    }, []);

    const control = (action: 'minimize' | 'maximize' | 'close') => {
        window.desktopApi?.windowControl(action);
    };

    if (!isElectron) return null;

    return (
        <div
            className="flex h-10 w-full shrink-0 select-none items-center justify-between border-b border-border bg-background px-4"
            style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        >
            <div className="flex items-center gap-2.5">
                <div className="flex size-5 items-center justify-center rounded border border-primary/50 bg-primary/10 text-primary">
                    <Terminal className="size-3" />
                </div>
                <span className="text-xs font-semibold tracking-widest text-foreground uppercase">
                    DEEPFLOW
                </span>
            </div>

            <div
                className="flex items-center gap-1"
                style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            >
                <button
                    type="button"
                    onClick={() => control('minimize')}
                    aria-label="Minimize"
                    className="group flex size-7 items-center justify-center rounded text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                    <Minus className="size-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => control('maximize')}
                    aria-label={isMaximized ? 'Restore' : 'Maximize'}
                    className="group flex size-7 items-center justify-center rounded text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                    {isMaximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                </button>
                <button
                    type="button"
                    onClick={() => control('close')}
                    aria-label="Close to system tray"
                    className="group ml-1 flex size-7 items-center justify-center rounded text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                >
                    <X className="size-3.5" />
                </button>
            </div>
        </div>
    );
};
