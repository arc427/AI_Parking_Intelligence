import type { Metadata } from 'next';
import '../styles/globals.css';
import { AppProvider } from '../context/AppContext';
import Sidebar from '../components/layout/Sidebar';
import Topbar from '../components/layout/Topbar';

export const metadata: Metadata = {
  title: 'BTP ParkSight v3 — Smart City Parking Intelligence',
  description: 'AI-powered parking violation detection, hotspot analytics, predictions and enforcement for Bengaluru Traffic Police.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AppProvider>
          <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
            <Sidebar />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
              <Topbar />
              <main style={{ flex: 1, overflow: 'hidden', background: 'var(--bg-void)' }}>
                {children}
              </main>
            </div>
          </div>
        </AppProvider>
      </body>
    </html>
  );
}
