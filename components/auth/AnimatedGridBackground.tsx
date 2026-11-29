import React from 'react';

export const AnimatedGridBackground: React.FC = () => {
    return (
        <div className="absolute inset-0 h-full w-full bg-background">
            <div 
                className="absolute inset-0 h-full w-full"
                style={{
                    backgroundImage: `
                        linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px),
                        linear-gradient(to bottom, hsl(var(--border)) 1px, transparent 1px)
                    `,
                    backgroundSize: '30px 30px',
                    maskImage: 'radial-gradient(ellipse 50% 50% at 50% 50%, black 50%, transparent 100%)',
                }}
            ></div>
             <div 
                className="absolute inset-0 h-full w-full opacity-30"
                style={{
                    backgroundImage: `
                        linear-gradient(to right, hsl(var(--primary) / 0.3) 1px, transparent 1px),
                        linear-gradient(to bottom, hsl(var(--primary) / 0.3) 1px, transparent 1px)
                    `,
                    backgroundSize: '90px 90px',
                    animation: 'grid-pan 20s linear infinite',
                }}
            ></div>
            <div 
                className="absolute inset-0"
                style={{
                    background: 'radial-gradient(circle at 25% 30%, hsl(var(--primary) / 0.08), transparent 50%), radial-gradient(circle at 75% 80%, hsl(var(--accent) / 0.08), transparent 50%)',
                    animation: 'pulse-gradient 10s ease-in-out infinite',
                }}
            ></div>
            <style>
                {`
                    @keyframes grid-pan {
                        from { background-position: 0 0; }
                        to { background-position: 90px 90px; }
                    }
                    @keyframes pulse-gradient {
                        0%, 100% { transform: scale(1); opacity: 0.7; }
                        50% { transform: scale(1.2); opacity: 1; }
                    }
                `}
            </style>
        </div>
    );
};