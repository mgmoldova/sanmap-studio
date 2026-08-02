import React, { useEffect, useRef, useState } from 'react';
import {
  argbToHex,
  argbToRgba,
  hexToArgb,
  MapObjectData,
  ObjectMaterialOverride,
  ObjectMaterialText,
  rgbaToArgb
} from '@sanmap/shared';
import {
  renderMaterialTextCanvas,
  SAMP_MATERIAL_SIZE_OPTIONS
} from '../../utils/material-text-generator';
import { createSlotColorUpdate, getEditableSlotColor } from '../../utils/material-color-update';
import { DffAssetCache, getDefaultDffMaterialOverride } from '../../utils/dff-converter';
import { Palette, RotateCcw, RefreshCw, Type } from 'lucide-react';

interface ObjectMaterialEditorProps {
  selectedObj: MapObjectData;
  availableSlots: number[];
  activeSlot: number;
  debugMaterialSlots: boolean;
  toggleDebugMaterialSlots: () => void;
  setSelectedMaterialSlot: (slot: number) => void;
  applyMaterialOverride: (uuid: string, slot: number, override: ObjectMaterialOverride) => void;
  removeMaterialOverride: (uuid: string, slot: number) => void;
  copyMaterialOverride: (uuid: string, sourceSlot: number, targetSlot: number) => void;
  applyMaterialText: (uuid: string, slot: number, text: ObjectMaterialText) => void;
  removeMaterialText: (uuid: string, slot: number) => void;
}

export const ObjectMaterialEditor: React.FC<ObjectMaterialEditorProps> = ({
  selectedObj,
  availableSlots,
  activeSlot,
  debugMaterialSlots,
  toggleDebugMaterialSlots,
  setSelectedMaterialSlot,
  applyMaterialOverride,
  removeMaterialOverride,
  copyMaterialOverride,
  applyMaterialText,
  removeMaterialText
}) => {
  const [copiedSlotOverride, setCopiedSlotOverride] = useState<ObjectMaterialOverride | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const canvasPreviewRef = useRef<HTMLCanvasElement | null>(null);

  const activeOverride = selectedObj.materials ? selectedObj.materials[activeSlot] : undefined;
  const activeMatText = selectedObj.materialTexts
    ? selectedObj.materialTexts[activeSlot]
    : undefined;
  const cachedAsset = DffAssetCache.get(selectedObj.modelId);
  const activeDefaultOverride = cachedAsset
    ? getDefaultDffMaterialOverride(cachedAsset, activeSlot)
    : undefined;

  const currentColorArgb = getEditableSlotColor(activeOverride, activeMatText);
  const { r, g, b, a } = argbToRgba(currentColorArgb);

  // Update Live Material Text Canvas Preview
  useEffect(() => {
    if (activeMatText && canvasPreviewRef.current) {
      const renderedCanvas = renderMaterialTextCanvas(activeMatText);
      const ctx = canvasPreviewRef.current.getContext('2d');
      if (ctx) {
        canvasPreviewRef.current.width = renderedCanvas.width;
        canvasPreviewRef.current.height = renderedCanvas.height;
        ctx.drawImage(renderedCanvas, 0, 0);
      }
    }
  }, [activeMatText]);

  const handleApplyQuickOverride = (slot: number) => {
    const override: ObjectMaterialOverride = {
      slot,
      sourceModelId: selectedObj.modelId,
      txdName: 'sw_house',
      textureName: 'wood_tex',
      color: 0xffffffff
    };
    applyMaterialOverride(selectedObj.uuid, slot, override);
  };

  const handleCopySlot = (slot: number) => {
    const ov = selectedObj.materials ? selectedObj.materials[slot] : undefined;
    if (ov) {
      setCopiedSlotOverride(ov);
    }
  };

  const handlePasteSlot = (targetSlot: number) => {
    if (copiedSlotOverride) {
      copyMaterialOverride(selectedObj.uuid, copiedSlotOverride.slot, targetSlot);
    }
  };

  const handleSlotDrop = (targetSlot: number, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSlot(null);

    try {
      const rawData = e.dataTransfer.getData('application/json');
      if (!rawData) return;
      const data = JSON.parse(rawData);

      if (data.type === 'gta_texture' && data.txdName && data.textureName) {
        const override: ObjectMaterialOverride = {
          slot: targetSlot,
          sourceModelId: data.sourceModelId ?? selectedObj.modelId,
          txdName: data.txdName,
          textureName: data.textureName,
          color: 0xffffffff
        };
        applyMaterialOverride(selectedObj.uuid, targetSlot, override);
      } else if (data.type === 'material_slot' && data.override) {
        const sourceOv = data.override as ObjectMaterialOverride;
        const override: ObjectMaterialOverride = {
          ...sourceOv,
          slot: targetSlot
        };
        applyMaterialOverride(selectedObj.uuid, targetSlot, override);
      }
    } catch (err) {
      console.error('Failed to parse dropped material data:', err);
    }
  };

  const applyActiveSlotColor = (nextArgb: number) => {
    const update = createSlotColorUpdate(
      activeSlot,
      selectedObj.modelId,
      nextArgb,
      activeOverride,
      activeMatText,
      activeDefaultOverride
    );

    if (update.kind === 'material-text') {
      applyMaterialText(selectedObj.uuid, activeSlot, update.materialText);
    } else {
      applyMaterialOverride(selectedObj.uuid, activeSlot, update.materialOverride);
    }
  };

  const handleColorChannelChange = (channel: 'r' | 'g' | 'b' | 'a', val: number) => {
    const nextR = channel === 'r' ? val : r;
    const nextG = channel === 'g' ? val : g;
    const nextB = channel === 'b' ? val : b;
    const nextA = channel === 'a' ? val : a;

    const nextArgb = rgbaToArgb(nextR, nextG, nextB, nextA);
    applyActiveSlotColor(nextArgb);
  };

  const handleColorPickerChange = (pickerHex: string) => {
    const parsedR = parseInt(pickerHex.substring(1, 3), 16) || 0;
    const parsedG = parseInt(pickerHex.substring(3, 5), 16) || 0;
    const parsedB = parseInt(pickerHex.substring(5, 7), 16) || 0;

    const nextArgb = rgbaToArgb(parsedR, parsedG, parsedB, a);
    applyActiveSlotColor(nextArgb);
  };

  const handleHexInputChange = (hexInputStr: string) => {
    const nextArgb = hexToArgb(hexInputStr);
    applyActiveSlotColor(nextArgb);
  };

  const handleResetColor = () => {
    handleHexInputChange('0xFFFFFFFF');
  };

  const handleUpdateMaterialText = (partial: Partial<ObjectMaterialText>) => {
    const base: ObjectMaterialText = activeMatText || {
      slot: activeSlot,
      text: 'SanMap Studio',
      materialSize: 90,
      fontFace: 'Arial',
      fontSize: 32,
      bold: true,
      fontColor: 0xffffffff,
      backgroundColor: 0xff000000,
      alignment: 1
    };

    applyMaterialText(selectedObj.uuid, activeSlot, { ...base, ...partial });
  };

  const handleMaterialTextRgbChange = (
    field: 'fontColor' | 'backgroundColor',
    pickerHex: string
  ) => {
    const fallback = field === 'fontColor' ? 0xffffffff : 0xff000000;
    const current = argbToRgba(activeMatText?.[field] ?? fallback);
    const nextR = parseInt(pickerHex.substring(1, 3), 16) || 0;
    const nextG = parseInt(pickerHex.substring(3, 5), 16) || 0;
    const nextB = parseInt(pickerHex.substring(5, 7), 16) || 0;
    const nextArgb = rgbaToArgb(nextR, nextG, nextB, current.a);

    handleUpdateMaterialText(
      field === 'fontColor' ? { fontColor: nextArgb } : { backgroundColor: nextArgb }
    );
  };

  const handleMaterialTextAlphaChange = (field: 'fontColor' | 'backgroundColor', alpha: number) => {
    const fallback = field === 'fontColor' ? 0xffffffff : 0xff000000;
    const current = argbToRgba(activeMatText?.[field] ?? fallback);
    const nextArgb = rgbaToArgb(current.r, current.g, current.b, alpha);

    handleUpdateMaterialText(
      field === 'fontColor' ? { fontColor: nextArgb } : { backgroundColor: nextArgb }
    );
  };

  const renderMaterialTextColorControl = (
    field: 'fontColor' | 'backgroundColor',
    label: string,
    argb: number
  ) => {
    const color = argbToRgba(argb);
    const pickerValue = `#${color.r.toString(16).padStart(2, '0')}${color.g
      .toString(16)
      .padStart(2, '0')}${color.b.toString(16).padStart(2, '0')}`;

    return (
      <div>
        <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
          {label}
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <input
            type="color"
            value={pickerValue}
            onChange={(event) => handleMaterialTextRgbChange(field, event.target.value)}
            style={{ width: '34px', height: '28px', padding: 0, border: 0 }}
          />
          <code style={{ flex: 1, fontSize: '10px', color: 'var(--text-dim)' }}>
            {argbToHex(argb)}
          </code>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '5px' }}>
          <span style={{ color: 'var(--text-dim)', fontSize: '10px' }}>Alpha</span>
          <input
            type="range"
            min="0"
            max="255"
            value={color.a}
            onChange={(event) =>
              handleMaterialTextAlphaChange(field, parseInt(event.target.value, 10))
            }
            style={{ flex: 1 }}
          />
          <span style={{ width: '24px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
            {color.a}
          </span>
        </div>
      </div>
    );
  };

  const hexColorPickerVal = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;

  return (
    <>
      {/* Material Slots Retexturing Section */}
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
            justifyContent: 'space-between',
            marginBottom: '8px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--accent-green)'
            }}
          >
            <Palette size={14} />
            <span style={{ fontWeight: 600, fontSize: '11px', textTransform: 'uppercase' }}>
              Material Slots (SA-MP)
            </span>
          </div>

          <button
            onClick={toggleDebugMaterialSlots}
            className={debugMaterialSlots ? 'btn-primary' : ''}
            style={{ padding: '2px 6px', fontSize: '10px' }}
          >
            Debug Mode
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {availableSlots.map((slot) => {
            const isSelectedSlot = activeSlot === slot;
            const isHoveredSlot = dragOverSlot === slot;
            const override = selectedObj.materials ? selectedObj.materials[slot] : undefined;
            const matText = selectedObj.materialTexts ? selectedObj.materialTexts[slot] : undefined;

            return (
              <div
                key={slot}
                draggable={!!override}
                onDragStart={(e) => {
                  if (override) {
                    e.dataTransfer.effectAllowed = 'copy';
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify({
                        type: 'material_slot',
                        slot,
                        sourceObjUuid: selectedObj.uuid,
                        override
                      })
                    );
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (dragOverSlot !== slot) setDragOverSlot(slot);
                }}
                onDragLeave={() => {
                  if (dragOverSlot === slot) setDragOverSlot(null);
                }}
                onDrop={(e) => handleSlotDrop(slot, e)}
                onClick={() => setSelectedMaterialSlot(slot)}
                style={{
                  background: isHoveredSlot
                    ? 'rgba(76, 175, 80, 0.2)'
                    : isSelectedSlot
                      ? 'rgba(0, 122, 204, 0.15)'
                      : 'var(--bg-panel)',
                  border: isHoveredSlot
                    ? '2px dashed var(--accent-green)'
                    : isSelectedSlot
                      ? '1px solid var(--accent-blue)'
                      : '1px solid var(--border-color)',
                  boxShadow: isHoveredSlot ? '0 0 8px rgba(76, 175, 80, 0.4)' : undefined,
                  borderRadius: '4px',
                  padding: '8px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  cursor: override ? 'grab' : 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '11px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        background: `hsl(${(slot * 40) % 360}, 70%, 50%)`,
                        color: '#fff',
                        padding: '1px 5px',
                        borderRadius: '3px',
                        fontWeight: 700,
                        fontSize: '10px'
                      }}
                    >
                      Slot {slot}
                    </span>

                    {matText ? (
                      <span
                        style={{ color: 'var(--accent-cyan)', fontWeight: 600, fontSize: '10px' }}
                      >
                        Text (&quot;{matText.text.slice(0, 12)}&quot;)
                      </span>
                    ) : override ? (
                      <span
                        style={{
                          color: 'var(--accent-green)',
                          fontWeight: 600,
                          fontSize: '10px'
                        }}
                      >
                        Retextured ({override.txdName})
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                        Default Material
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    {override || matText ? (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopySlot(slot);
                          }}
                          title="Copy Material"
                          style={{ padding: '2px 4px', fontSize: '10px' }}
                        >
                          Copy
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (override) removeMaterialOverride(selectedObj.uuid, slot);
                            if (matText) removeMaterialText(selectedObj.uuid, slot);
                          }}
                          title="Remove Override / Revert"
                          style={{
                            padding: '2px 4px',
                            fontSize: '10px',
                            color: 'var(--accent-red)'
                          }}
                        >
                          <RotateCcw size={11} /> Revert
                        </button>
                      </>
                    ) : (
                      <>
                        {copiedSlotOverride && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePasteSlot(slot);
                            }}
                            title="Paste Material"
                            style={{
                              padding: '2px 4px',
                              fontSize: '10px',
                              color: 'var(--accent-cyan)'
                            }}
                          >
                            Paste
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApplyQuickOverride(slot);
                          }}
                          className="btn-primary"
                          style={{ padding: '2px 6px', fontSize: '10px' }}
                        >
                          + Override
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Material Text Configuration Panel */}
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
            justifyContent: 'space-between',
            marginBottom: '10px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--accent-cyan)'
            }}
          >
            <Type size={14} />
            <span style={{ fontWeight: 600, fontSize: '11px', textTransform: 'uppercase' }}>
              Slot {activeSlot} Material Text (SA-MP)
            </span>
          </div>

          {activeMatText ? (
            <button
              onClick={() => removeMaterialText(selectedObj.uuid, activeSlot)}
              style={{ padding: '2px 6px', fontSize: '10px', color: 'var(--accent-red)' }}
            >
              Remove Text
            </button>
          ) : (
            <button
              onClick={() => handleUpdateMaterialText({})}
              className="btn-primary"
              style={{ padding: '2px 6px', fontSize: '10px' }}
            >
              + Add Text
            </button>
          )}
        </div>

        {activeMatText && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '11px' }}>
            <div>
              <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Text Content
              </label>
              <textarea
                value={activeMatText.text}
                onChange={(e) => handleUpdateMaterialText({ text: e.target.value })}
                style={{
                  width: '100%',
                  height: '50px',
                  resize: 'vertical',
                  fontFamily: 'var(--font-mono)'
                }}
              />
              <span style={{ color: 'var(--text-dim)', fontSize: '10px' }}>
                Inline color: <code>{'{RRGGBB}'}</code>, e.g. Blast <code>{'{0094C8}'}</code>Academy
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Material Size
                </label>
                <select
                  value={activeMatText.materialSize}
                  onChange={(e) =>
                    handleUpdateMaterialText({ materialSize: parseInt(e.target.value, 10) })
                  }
                  style={{ width: '100%' }}
                >
                  {SAMP_MATERIAL_SIZE_OPTIONS.map(({ value, width, height }) => (
                    <option key={value} value={value}>
                      {width}x{height} ({value})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Font Face
                </label>
                <select
                  value={activeMatText.fontFace}
                  onChange={(e) => handleUpdateMaterialText({ fontFace: e.target.value })}
                  style={{ width: '100%' }}
                >
                  <option value="Arial">Arial</option>
                  <option value="Impact">Impact</option>
                  <option value="Courier New">Courier New</option>
                  <option value="Verdana">Verdana</option>
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Trebuchet MS">Trebuchet MS</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Font Size
                </label>
                <input
                  type="number"
                  value={activeMatText.fontSize}
                  onChange={(e) =>
                    handleUpdateMaterialText({ fontSize: parseInt(e.target.value, 10) || 24 })
                  }
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>

              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Alignment
                </label>
                <select
                  value={activeMatText.alignment}
                  onChange={(e) =>
                    handleUpdateMaterialText({
                      alignment: parseInt(e.target.value, 10) as 0 | 1 | 2
                    })
                  }
                  style={{ width: '100%' }}
                >
                  <option value={0}>Left (0)</option>
                  <option value={1}>Center (1)</option>
                  <option value={2}>Right (2)</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', marginTop: '16px' }}>
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={activeMatText.bold}
                    onChange={(e) => handleUpdateMaterialText({ bold: e.target.checked })}
                  />
                  Bold
                </label>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {renderMaterialTextColorControl('fontColor', 'Font Color', activeMatText.fontColor)}
              {renderMaterialTextColorControl(
                'backgroundColor',
                'Background Color',
                activeMatText.backgroundColor
              )}
            </div>

            <div>
              <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Live Canvas Preview
              </label>
              <div
                style={{
                  background: '#000',
                  border: '1px solid var(--border-color)',
                  borderRadius: '4px',
                  padding: '4px',
                  textAlign: 'center'
                }}
              >
                <canvas
                  ref={canvasPreviewRef}
                  style={{ maxWidth: '100%', maxHeight: '80px', objectFit: 'contain' }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Material Color Controls (0xAARRGGBB) */}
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
            justifyContent: 'space-between',
            marginBottom: '10px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--accent-amber)'
            }}
          >
            <Palette size={14} />
            <span style={{ fontWeight: 600, fontSize: '11px', textTransform: 'uppercase' }}>
              Slot {activeSlot} {activeMatText ? 'Material Text Background' : 'Color Tint'}{' '}
              (0xAARRGGBB)
            </span>
          </div>

          <button
            onClick={handleResetColor}
            title="Reset active slot color to 0xFFFFFFFF (Opaque White)"
            style={{ padding: '2px 6px', fontSize: '10px' }}
          >
            <RefreshCw size={11} /> Reset 0xFFFFFFFF
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="color"
              value={hexColorPickerVal}
              onChange={(e) => handleColorPickerChange(e.target.value)}
              style={{
                width: '36px',
                height: '28px',
                padding: 0,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer'
              }}
            />

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '10px', color: 'var(--text-dim)' }}>Hex Value:</span>
              <input
                type="text"
                value={argbToHex(currentColorArgb)}
                onChange={(e) => handleHexInputChange(e.target.value)}
                style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '11px' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>A</span>
              <input
                type="range"
                min="0"
                max="255"
                value={a}
                onChange={(e) => handleColorChannelChange('a', parseInt(e.target.value, 10))}
                style={{ flex: 1 }}
              />
              <input
                type="number"
                min="0"
                max="255"
                value={a}
                onChange={(e) => handleColorChannelChange('a', parseInt(e.target.value, 10) || 0)}
                style={{ width: '50px', fontFamily: 'var(--font-mono)' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '12px', fontWeight: 700, color: 'var(--accent-red)' }}>R</span>
              <input
                type="range"
                min="0"
                max="255"
                value={r}
                onChange={(e) => handleColorChannelChange('r', parseInt(e.target.value, 10))}
                style={{ flex: 1 }}
              />
              <input
                type="number"
                min="0"
                max="255"
                value={r}
                onChange={(e) => handleColorChannelChange('r', parseInt(e.target.value, 10) || 0)}
                style={{ width: '50px', fontFamily: 'var(--font-mono)' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '12px', fontWeight: 700, color: 'var(--accent-green)' }}>
                G
              </span>
              <input
                type="range"
                min="0"
                max="255"
                value={g}
                onChange={(e) => handleColorChannelChange('g', parseInt(e.target.value, 10))}
                style={{ flex: 1 }}
              />
              <input
                type="number"
                min="0"
                max="255"
                value={g}
                onChange={(e) => handleColorChannelChange('g', parseInt(e.target.value, 10) || 0)}
                style={{ width: '50px', fontFamily: 'var(--font-mono)' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ width: '12px', fontWeight: 700, color: 'var(--accent-cyan)' }}>B</span>
              <input
                type="range"
                min="0"
                max="255"
                value={b}
                onChange={(e) => handleColorChannelChange('b', parseInt(e.target.value, 10))}
                style={{ flex: 1 }}
              />
              <input
                type="number"
                min="0"
                max="255"
                value={b}
                onChange={(e) => handleColorChannelChange('b', parseInt(e.target.value, 10) || 0)}
                style={{ width: '50px', fontFamily: 'var(--font-mono)' }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
