import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
    title: 'RPG Manager',
    description: 'Seu grimório de campanha',
};

export default function Layout({ children }: { children: ReactNode }) {
    return (
        <html lang="pt-BR">
            <body>
                {children}
            </body>
        </html>
    );
}