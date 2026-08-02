import React, { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import { useConsoleStore } from '../store/useConsoleStore';
import { executeConsoleCommand } from '../utils/console-commands';

export const CommandConsole: React.FC = () => {
  const { logs, addLog, clearLogs } = useConsoleStore();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [isRunning, setIsRunning] = useState(false);
  const outputRef = useRef<HTMLDivElement>(null);
  const orderedLogs = useMemo(() => [...logs].reverse(), [logs]);

  useEffect(() => {
    const output = outputRef.current;
    if (output) output.scrollTop = output.scrollHeight;
  }, [logs.length]);

  const runCommand = async (event: FormEvent) => {
    event.preventDefault();
    const command = input.trim();
    if (!command || isRunning) return;

    setInput('');
    setHistory((current) => [command, ...current.filter((item) => item !== command)].slice(0, 50));
    setHistoryIndex(-1);
    addLog('> ' + command, 'info');
    setIsRunning(true);

    try {
      const results = await executeConsoleCommand(command);
      for (const result of results) {
        if (result.clear) {
          clearLogs();
        } else if (result.message) {
          addLog(result.message, result.type ?? 'info');
        }
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp' && history.length > 0) {
      event.preventDefault();
      const nextIndex = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(nextIndex);
      setInput(history[nextIndex]);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = historyIndex - 1;
      setHistoryIndex(nextIndex);
      setInput(nextIndex >= 0 ? history[nextIndex] : '');
    } else if (event.key === 'l' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      clearLogs();
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        height: '100%',
        fontFamily: 'var(--font-mono)',
        fontSize: '11px'
      }}
    >
      <div
        ref={outputRef}
        role="log"
        aria-live="polite"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          padding: '8px 10px'
        }}
      >
        {orderedLogs.length === 0 ? (
          <div style={{ color: 'var(--text-dim)' }}>Console is clear. Type help for commands.</div>
        ) : (
          orderedLogs.map((log) => {
            let color = 'var(--text-main)';
            if (log.type === 'error') color = 'var(--accent-red)';
            if (log.type === 'warn') color = 'var(--accent-amber)';
            if (log.type === 'success') color = 'var(--accent-green)';

            return (
              <div
                key={log.id}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '76px minmax(0, 1fr)',
                  gap: '8px',
                  padding: '2px 0'
                }}
              >
                <span style={{ color: 'var(--text-dim)' }}>[{log.timestamp}]</span>
                <span style={{ color, whiteSpace: 'pre-wrap', userSelect: 'text' }}>
                  {log.message}
                </span>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={runCommand}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          minHeight: '34px',
          padding: '5px 8px',
          borderTop: '1px solid var(--border-color)',
          background: 'var(--bg-panel)'
        }}
      >
        <span aria-hidden="true" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
          &gt;
        </span>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Console command"
          autoComplete="off"
          spellCheck={false}
          placeholder="help · tp 100 200 30 · spawn 615 0 0 0 · where"
          disabled={isRunning}
          style={{
            flex: 1,
            minWidth: 0,
            height: '24px',
            border: 0,
            padding: '2px 0',
            background: 'transparent',
            fontFamily: 'var(--font-mono)'
          }}
        />
        <button
          type="submit"
          disabled={!input.trim() || isRunning}
          title="Run command (Enter)"
          style={{ padding: '3px 7px', minWidth: '28px' }}
        >
          <CornerDownLeft size={12} />
          Run
        </button>
      </form>
    </div>
  );
};
