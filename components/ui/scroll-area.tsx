import React, { useEffect, useRef } from 'react';

interface ScrollAreaProps {
    children: React.ReactNode;
    className?: string;
}

export const ScrollArea: React.FC<ScrollAreaProps> = ({ children, className = '' }) => {
    const bottomRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }, [children]);

    return (
        <div className={`flex-1 overflow-y-auto ${className}`}>
            {children}
            <div ref={bottomRef} />
        </div>
    );
};
