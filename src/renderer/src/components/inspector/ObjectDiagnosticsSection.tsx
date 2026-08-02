import React from 'react';
import { ModelDiagnostic } from '../../store/useEditorStore';
import { MapObjectData } from '@sanmap/shared';
import { Cpu } from 'lucide-react';

interface ObjectDiagnosticsSectionProps {
  selectedObj: MapObjectData;
  modelDiag?: ModelDiagnostic;
}

export const ObjectDiagnosticsSection: React.FC<ObjectDiagnosticsSectionProps> = ({
  selectedObj,
  modelDiag
}) => {
  return (
    <div
      style={{
        background: 'var(--bg-dark)',
        border: '1px solid var(--border-color)',
        borderRadius: '6px',
        padding: '12px'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          marginBottom: '8px',
          color: 'var(--accent-cyan)'
        }}
      >
        <Cpu size={14} />
        <span style={{ fontWeight: 600, fontSize: '11px', textTransform: 'uppercase' }}>
          Developer Diagnostic Panel
        </span>
      </div>

      {modelDiag ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '11px',
            fontFamily: 'var(--font-mono)'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Triangles:</span>
            <span>{modelDiag.triangleCount.toLocaleString()} polys</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Vertices:</span>
            <span>{modelDiag.vertexCount.toLocaleString()} verts</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Material Slots:</span>
            <span>{modelDiag.materialCount} slots</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Bounding Box:</span>
            <span>
              {modelDiag.boundingBox.x} × {modelDiag.boundingBox.y} × {modelDiag.boundingBox.z} m
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>Parse Time:</span>
            <span style={{ color: 'var(--accent-green)' }}>{modelDiag.loadTimeMs} ms</span>
          </div>
        </div>
      ) : (
        <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
          {selectedObj.primitiveType && selectedObj.primitiveType !== 'gta_model'
            ? `Primitive Object (${selectedObj.primitiveType})`
            : 'No DFF model loaded or geometry cached.'}
        </div>
      )}
    </div>
  );
};
