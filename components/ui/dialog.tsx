import React from 'react';
import { Button } from './button';

interface DialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: string;
    children?: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    onConfirm: () => void | Promise<void>;
    destructive?: boolean;
}

export const Dialog: React.FC<DialogProps> = ({
    open,
    onOpenChange,
    title,
    description,
    children,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    onConfirm,
    destructive = false,
}) => {
    const [isConfirming, setIsConfirming] = React.useState(false);

    if (!open) return null;

    const handleConfirm = async () => {
        try {
            setIsConfirming(true);
            await onConfirm();
            onOpenChange(false);
        } finally {
            setIsConfirming(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div
                className="absolute inset-0 bg-black/75 backdrop-blur-md"
                onClick={() => onOpenChange(false)}
                aria-hidden
            />
            <div
                role="dialog"
                aria-modal="true"
                className="relative z-10 mx-4 w-full max-w-md rounded-[28px] border border-white/10 bg-slate-950/95 p-6 shadow-[0_24px_80px_rgba(2,6,23,0.48)]"
            >
                <h2 className="text-lg font-semibold tracking-tight text-slate-50">{title}</h2>
                {description && <p className="mt-2 text-sm leading-6 text-slate-300/80">{description}</p>}
                {children && <div className="mt-4 text-sm text-slate-200">{children}</div>}
                <div className="mt-6 flex justify-end gap-3">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isConfirming}>
                        {cancelLabel}
                    </Button>
                    <Button
                        variant={destructive ? 'destructive' : 'default'}
                        onClick={() => void handleConfirm()}
                        disabled={isConfirming}
                    >
                        {isConfirming ? 'Confirming...' : confirmLabel}
                    </Button>
                </div>
            </div>
        </div>
    );
};
