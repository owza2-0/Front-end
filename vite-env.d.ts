/// <reference types="vite/client" />

interface Window {
    desktopApi?: {
        // Workspace & project pickers
        pickWorkspace: () => Promise<string | null>;
        pickProjectFolder: () => Promise<string | null>;
        getLaunchConfig: () => {
            sessionId: string | null;
            workspacePath: string | null;
            selectedFilePath: string | null;
            selectedModel: string | null;
            launchMode: 'default' | 'matrix-maxxed-out' | 'matrix-launcher';
        };

        // Window controls
        windowControl: (action: 'minimize' | 'maximize' | 'close' | 'quit') => Promise<void>;
        isMaximized: () => Promise<boolean>;
        toggleWindow: () => Promise<void>;
        hideWindow: () => Promise<void>;
        promoteToWorkbench: () => Promise<void>;
        openExternal: (url: string) => Promise<void>;

        // Event subscriptions (return cleanup function)
        onOpenCommandPalette: (callback: () => void) => () => void;
        onOpenMatrixLauncher: (callback: () => void) => () => void;
        onMaximizedChanged: (callback: (maximized: boolean) => void) => () => void;
    };
}
