'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Palette, Clock, Check } from 'lucide-react';
import { SmartFloatingPopover } from './SmartFloatingPopover';
import {
  HsvColor,
  clamp,
  getSavedCustomColors,
  hexToRgb,
  hexWithAlpha,
  hsvToHex,
  normalizeHex,
  recordSavedCustomColor,
  rgbToHsv,
  subscribeRecentColors,
} from '../utils/colorUtils';

export interface ColorPresetOption {
  value: string;
  label?: string;
  swatchColor?: string;
}

interface ColorPickerPopoverProps {
  value?: string;
  onChange: (nextColor: string) => void;
  presets: ColorPresetOption[];
  allowClear?: boolean;
  clearLabel?: string;
  clearValue?: string;
  /** Quando definido (ex.: 0.36 para marca-texto), converte a cor do mapa RGB para rgba(r,g,b,alpha) */
  outputAlpha?: number;
  label?: string;
  title?: string;
  icon?: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  compact?: boolean;
  active?: boolean;
  /** Permite exibir o mapa RGB como quadrado ou botão colorido */
  swatchShape?: 'circle' | 'square';
}

export function ColorPickerPopover({
  value = '',
  onChange,
  presets,
  allowClear = false,
  clearLabel = 'Auto',
  clearValue = '',
  outputAlpha,
  label,
  title = 'Personalizar cor',
  icon,
  align = 'left',
  compact = false,
  active = false,
  swatchShape = 'circle',
}: ColorPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const initialHex = normalizeHex(value) ?? '#6366f1';
  const [hsv, setHsv] = useState<HsvColor>(() => {
    const rgb = hexToRgb(initialHex) ?? { r: 99, g: 102, b: 241 };
    return rgbToHsv(rgb.r, rgb.g, rgb.b);
  });
  const [hexInput, setHexInput] = useState(initialHex);
  const [recentColors, setRecentColors] = useState<string[]>(() => getSavedCustomColors());

  const draggingSatRef = useRef(false);
  const draggingHueRef = useRef(false);
  const lastPickedHexRef = useRef<string>(initialHex);

  // Mantém lista de recentes/mais usadas sincronizada entre todos os pickers do app
  useEffect(() => {
    setRecentColors(getSavedCustomColors());
    return subscribeRecentColors(() => {
      setRecentColors(getSavedCustomColors());
    });
  }, []);

  // Sincroniza cor externa quando o popover abre
  useEffect(() => {
    if (!open) return;
    const norm = normalizeHex(value);
    if (norm) {
      const rgb = hexToRgb(norm);
      if (rgb) {
        setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
        setHexInput(norm);
        lastPickedHexRef.current = norm;
      }
    }
  }, [open, value]);

  const formatForOutput = (hex: string): string => {
    if (outputAlpha !== undefined) {
      return hexWithAlpha(hex, outputAlpha);
    }
    return hex;
  };

  const applyHsvLive = (nextHsv: HsvColor) => {
    setHsv(nextHsv);
    const hex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexInput(hex);
    lastPickedHexRef.current = hex;
    onChange(formatForOutput(hex));
  };

  const updateSatValFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const v = clamp(1 - (e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    applyHsvLive({ h: hsv.h, s, v });
  };

  const updateHueFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    applyHsvLive({ h: Math.round(ratio * 360), s: hsv.s, v: hsv.v });
  };

  const commitRecentFromMap = () => {
    const saved = recordSavedCustomColor(lastPickedHexRef.current);
    setRecentColors(saved);
  };

  const handleHexInputChange = (raw: string) => {
    setHexInput(raw);
    const candidate = raw.startsWith('#') ? raw : `#${raw}`;
    const norm = normalizeHex(candidate);
    if (norm) {
      const rgb = hexToRgb(norm);
      if (rgb) {
        setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
        lastPickedHexRef.current = norm;
        onChange(formatForOutput(norm));
      }
    }
  };

  const activeHex = normalizeHex(value);
  const currentMapHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const shapeClass = swatchShape === 'square' ? 'rounded-md' : 'rounded-full';

  return (
    <div
      className="relative"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded-lg border transition ${
          compact ? 'px-1.5 py-1 text-[11px]' : 'px-2 py-1 text-[11px]'
        } ${
          open || active
            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
            : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
        }`}
        title={title}
      >
        {icon ?? <Palette className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
        {label && <span className="font-medium">{label}</span>}
        <span
          className={`h-3 w-3 shrink-0 border border-zinc-600/80 ${shapeClass}`}
          style={{
            backgroundColor: value || 'transparent',
            backgroundImage: !value
              ? 'linear-gradient(135deg, transparent 45%, #ef4444 45%, #ef4444 55%, transparent 55%)'
              : undefined,
          }}
        />
      </button>

      <SmartFloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        width={268}
        estimatedHeight={320}
        align={align}
        preferSideWhenCramped
        className="space-y-3 rounded-2xl border border-zinc-800 bg-[#161920]/98 p-3 text-left shadow-2xl backdrop-blur-xl"
      >
        {/* 1. Cores Pré-definidas do Campo */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {title}
            </span>
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  onChange(clearValue);
                  setOpen(false);
                }}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition ${
                  value === clearValue
                    ? 'bg-indigo-600/25 text-indigo-200'
                    : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {clearLabel}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => {
              const visual = preset.swatchColor ?? preset.value;
              const isSelected =
                value === preset.value ||
                (Boolean(activeHex) && activeHex === normalizeHex(preset.value));
              return (
                <button
                  key={`${preset.value || 'clear'}-${preset.label ?? ''}`}
                  type="button"
                  title={preset.label || preset.value || clearLabel}
                  onClick={() => {
                    onChange(preset.value);
                    if (preset.value) {
                      const norm = normalizeHex(preset.value);
                      if (norm) {
                        const rgb = hexToRgb(norm);
                        if (rgb) setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
                        setHexInput(norm);
                        lastPickedHexRef.current = norm;
                      }
                    }
                    setOpen(false);
                  }}
                  className={`flex h-6 w-6 items-center justify-center border text-[9px] font-bold text-zinc-400 transition hover:scale-110 ${shapeClass} ${
                    isSelected ? 'scale-110 border-white ring-2 ring-indigo-500/60' : 'border-zinc-700'
                  }`}
                  style={visual ? { backgroundColor: visual } : undefined}
                >
                  {!visual && 'A'}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Cores Recentes & Mais Usadas */}
        {recentColors.length > 0 && (
          <div className="space-y-1.5 border-t border-zinc-800/80 pt-2">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              <Clock className="h-3 w-3" /> Recentes & Mais Usadas
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {recentColors.map((hex) => {
                const isSelected = activeHex === hex;
                return (
                  <button
                    key={`rc-${hex}`}
                    type="button"
                    title={`Usar ${hex.toUpperCase()}`}
                    onClick={() => {
                      const rgb = hexToRgb(hex);
                      if (rgb) setHsv(rgbToHsv(rgb.r, rgb.g, rgb.b));
                      setHexInput(hex);
                      lastPickedHexRef.current = hex;
                      recordSavedCustomColor(hex);
                      onChange(formatForOutput(hex));
                      setOpen(false);
                    }}
                    className={`h-5 w-5 border transition hover:scale-115 ${shapeClass} ${
                      isSelected ? 'scale-110 border-white ring-2 ring-indigo-500/60' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Mapa de Cores RGB Arrastável (Saturação × Brilho + Matiz Hue + HEX) */}
        <div className="space-y-2 border-t border-zinc-800/80 pt-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Mapa de Cores RGB
          </span>

          {/* Plano 2D Saturação × Luminosidade */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingSatRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSatValFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (!draggingSatRef.current) return;
              e.stopPropagation();
              updateSatValFromPointer(e);
            }}
            onPointerUp={(e) => {
              if (!draggingSatRef.current) return;
              draggingSatRef.current = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignora
              }
              commitRecentFromMap();
            }}
            style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
            className="relative h-28 w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-zinc-700/90 touch-none"
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: 'linear-gradient(to right, #ffffff, transparent)' }}
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: 'linear-gradient(to bottom, transparent, #000000)' }}
            />
            {/* Cursor circular arrastável */}
            <div
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                backgroundColor: currentMapHex,
              }}
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_6px_rgba(0,0,0,0.85)]"
            />
          </div>

          {/* Barra deslizante de Matiz (Hue 0°–360°) */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingHueRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateHueFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (!draggingHueRef.current) return;
              e.stopPropagation();
              updateHueFromPointer(e);
            }}
            onPointerUp={(e) => {
              if (!draggingHueRef.current) return;
              draggingHueRef.current = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignora
              }
              commitRecentFromMap();
            }}
            style={{
              background:
                'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
            className="relative h-3.5 w-full cursor-pointer select-none rounded-full border border-zinc-700/80 touch-none"
          >
            <div
              style={{ left: `${(hsv.h / 360) * 100}%` }}
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-zinc-900 shadow"
            />
          </div>

          {/* Prévia + HEX + Salvar */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <span
              className={`h-7 w-7 shrink-0 border border-zinc-600 ${shapeClass}`}
              style={{ backgroundColor: currentMapHex }}
            />
            <input
              value={hexInput}
              onChange={(e) => handleHexInputChange(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  commitRecentFromMap();
                  setOpen(false);
                }
              }}
              placeholder="#6366f1"
              className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1 font-mono text-[11px] uppercase text-zinc-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                commitRecentFromMap();
                onChange(formatForOutput(currentMapHex));
                setOpen(false);
              }}
              className="flex items-center gap-0.5 rounded-lg bg-indigo-600 px-2 py-1 text-[10.5px] font-semibold text-white transition hover:bg-indigo-500"
              title="Salvar cor nas recentes e aplicar"
            >
              <Check className="h-3 w-3" /> OK
            </button>
          </div>
        </div>
      </SmartFloatingPopover>
    </div>
  );
}