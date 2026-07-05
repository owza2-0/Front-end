import React from 'react';

type ButtonVariant = 'default' | 'destructive' | 'ghost';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
}

const variantClasses: Record<ButtonVariant, string> = {
    default:
        'bg-primary text-primary-foreground shadow-glow hover:brightness-110',
    destructive:
        'bg-destructive text-destructive-foreground shadow-[0_12px_30px_rgba(239,68,68,0.16)] hover:brightness-110',
    ghost: 'bg-transparent text-foreground/80 hover:bg-accent hover:text-accent-foreground',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className = '', variant = 'default', disabled, children, ...props }, ref) => (
        <button
            ref={ref}
            type={props.type || 'button'}
            disabled={disabled}
            className={`focus-ring inline-flex cursor-pointer items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`}
            {...props}
        >
            {children}
        </button>
    )
);

Button.displayName = 'Button';
