import React, { useEffect, useRef, useState } from 'react';
import { MapObjectData } from '@sanmap/shared';
import { Check, Copy } from 'lucide-react';

interface ObjectTransformSectionProps {
  selectedObj: MapObjectData;
  updateObjectName: (uuid: string, name: string) => void;
  updateObject: (uuid: string, patch: Partial<MapObjectData>) => void;
  updateObjectTransform: (
    uuid: string,
    pos?: { x?: number; y?: number; z?: number },
    rot?: { x?: number; y?: number; z?: number },
    scale?: { x?: number; y?: number; z?: number }
  ) => void;
}

interface ClipboardVector {
  x: number;
  y: number;
  z: number;
}

type TransformClipboardKind = 'position' | 'rotation' | 'scale';

export function formatTransformVectorForClipboard(vector: ClipboardVector): string {
  return `${vector.x}, ${vector.y}, ${vector.z}`;
}

async function writeClipboardText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  textarea.remove();
}

export const ObjectTransformSection: React.FC<ObjectTransformSectionProps> = ({
  selectedObj,
  updateObjectName,
  updateObject,
  updateObjectTransform
}) => {
  const [copiedTransform, setCopiedTransform] = useState<TransformClipboardKind | null>(null);
  const copyFeedbackTimeoutRef = useRef<number | undefined>(undefined);

  useEffect(
    () => () => window.clearTimeout(copyFeedbackTimeoutRef.current),
    []
  );

  const handlePosChange = (axis: 'x' | 'y' | 'z', value: number) => {
    updateObjectTransform(selectedObj.uuid, { ...selectedObj.position, [axis]: value });
  };

  const handleRotChange = (axis: 'x' | 'y' | 'z', value: number) => {
    updateObjectTransform(selectedObj.uuid, undefined, { ...selectedObj.rotation, [axis]: value });
  };

  const handleScaleChange = (axis: 'x' | 'y' | 'z', value: number) => {
    updateObjectTransform(selectedObj.uuid, undefined, undefined, {
      ...selectedObj.scale,
      [axis]: value
    });
  };

  const handleCopyTransform = async (
    kind: TransformClipboardKind,
    vector: ClipboardVector
  ) => {
    try {
      await writeClipboardText(formatTransformVectorForClipboard(vector));
      setCopiedTransform(kind);
      window.clearTimeout(copyFeedbackTimeoutRef.current);
      copyFeedbackTimeoutRef.current = window.setTimeout(() => {
        setCopiedTransform((current) => (current === kind ? null : current));
      }, 1400);
    } catch (error) {
      console.error(`Failed to copy ${kind}:`, error);
    }
  };

  const renderTransformHeader = (
    kind: TransformClipboardKind,
    label: string,
    vector: ClipboardVector
  ) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        marginBottom: '6px'
      }}
    >
      <label style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{label}</label>
      <button
        type="button"
        className="btn-secondary"
        onClick={() => void handleCopyTransform(kind, vector)}
        title={`Copy ${kind} as X, Y, Z`}
        aria-label={`Copy ${kind} values`}
        style={{
          minWidth: '58px',
          padding: '2px 6px',
          fontSize: '10px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '4px'
        }}
      >
        {copiedTransform === kind ? <Check size={11} /> : <Copy size={11} />}
        {copiedTransform === kind ? 'Copied' : 'Copy'}
      </button>
    </div>
  );

  return (
    <>
      {/* Object Identity */}
      <div>
        <label
          style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            display: 'block',
            marginBottom: '4px'
          }}
        >
          Name & Model ID
        </label>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={selectedObj.name}
            onChange={(e) => updateObjectName(selectedObj.uuid, e.target.value)}
            style={{ flex: 1 }}
          />
          <input
            type="number"
            value={selectedObj.modelId}
            onChange={(e) =>
              updateObject(selectedObj.uuid, { modelId: parseInt(e.target.value, 10) || 1337 })
            }
            style={{ width: '70px', fontFamily: 'var(--font-mono)' }}
          />
        </div>
      </div>

      {/* Position Transform */}
      <div>
        {renderTransformHeader('position', 'Position (X, Y, Z)', selectedObj.position)}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
          {(['x', 'y', 'z'] as const).map((axis) => (
            <div key={axis} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                {axis.toUpperCase()}
              </span>
              <input
                type="number"
                step="0.1"
                value={selectedObj.position[axis]}
                onChange={(e) => handlePosChange(axis, parseFloat(e.target.value) || 0)}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  padding: '4px'
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Rotation Transform */}
      <div>
        {renderTransformHeader('rotation', 'Rotation (RX, RY, RZ deg)', selectedObj.rotation)}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
          {(['x', 'y', 'z'] as const).map((axis) => (
            <div key={axis} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent-amber)' }}>
                {axis.toUpperCase()}
              </span>
              <input
                type="number"
                step="1"
                value={selectedObj.rotation[axis]}
                onChange={(e) => handleRotChange(axis, parseFloat(e.target.value) || 0)}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  padding: '4px'
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Scale Transform */}
      <div>
        {renderTransformHeader('scale', 'Scale (SX, SY, SZ)', selectedObj.scale)}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
          {(['x', 'y', 'z'] as const).map((axis) => (
            <div key={axis} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--accent-green)' }}>
                {axis.toUpperCase()}
              </span>
              <input
                type="number"
                step="0.1"
                value={selectedObj.scale[axis]}
                onChange={(e) => handleScaleChange(axis, parseFloat(e.target.value) || 1)}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '11px',
                  padding: '4px'
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
