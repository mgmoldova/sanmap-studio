import React, { useState } from 'react';
import { useConsoleStore } from '../store/useConsoleStore';
import { Terminal, Package, Image as ImageIcon, Trash2 } from 'lucide-react';
import { GtaAssetBrowser } from './GtaAssetBrowser';
import { TextureBrowser } from './TextureBrowser';
import { CommandConsole } from './CommandConsole';

export const BottomPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'console' | 'assets' | 'textures'>('console');
  const { logs, clearLogs } = useConsoleStore();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-dark)',
        borderTop: '1px solid var(--border-color)'
      }}
    >
      {/* Tab Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border-color)',
          padding: '0 8px'
        }}
      >
        <div style={{ display: 'flex' }}>
          <button
            onClick={() => setActiveTab('console')}
            style={{
              background: activeTab === 'console' ? 'var(--bg-dark)' : 'transparent',
              border: 'none',
              borderBottom:
                activeTab === 'console' ? '2px solid var(--accent-blue)' : '2px solid transparent',
              borderRadius: 0,
              padding: '6px 12px',
              color: activeTab === 'console' ? 'var(--text-main)' : 'var(--text-muted)'
            }}
          >
            <Terminal size={13} /> Console ({logs.length})
          </button>
          <button
            onClick={() => setActiveTab('assets')}
            style={{
              background: activeTab === 'assets' ? 'var(--bg-dark)' : 'transparent',
              border: 'none',
              borderBottom:
                activeTab === 'assets' ? '2px solid var(--accent-blue)' : '2px solid transparent',
              borderRadius: 0,
              padding: '6px 12px',
              color: activeTab === 'assets' ? 'var(--text-main)' : 'var(--text-muted)'
            }}
          >
            <Package size={13} /> Model Browser
          </button>
          <button
            onClick={() => setActiveTab('textures')}
            style={{
              background: activeTab === 'textures' ? 'var(--bg-dark)' : 'transparent',
              border: 'none',
              borderBottom:
                activeTab === 'textures' ? '2px solid var(--accent-blue)' : '2px solid transparent',
              borderRadius: 0,
              padding: '6px 12px',
              color: activeTab === 'textures' ? 'var(--text-main)' : 'var(--text-muted)'
            }}
          >
            <ImageIcon size={13} /> Texture Browser
          </button>
        </div>

        {activeTab === 'console' && (
          <button onClick={clearLogs} style={{ padding: '2px 6px', fontSize: '11px' }}>
            <Trash2 size={12} /> Clear Logs
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: activeTab === 'console' ? 'hidden' : 'auto',
          padding: activeTab === 'console' ? 0 : '8px',
          fontFamily: 'var(--font-mono)',
          fontSize: '11px'
        }}
      >
        {activeTab === 'console' && <CommandConsole />}

        {activeTab === 'assets' && <GtaAssetBrowser />}
        {activeTab === 'textures' && <TextureBrowser />}
      </div>
    </div>
  );
};
