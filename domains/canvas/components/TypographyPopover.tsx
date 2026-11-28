'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Type, RotateCcw, Minus, Plus, Sparkles } from 'lucide-react';
import {
  CardTitleStyle,
  StudyFontId,
  TextEffectId,
  TextTypographyConfig,
} from '@/domains/knowledge/types';
import {
  DEFAULT_CARD_TYPOGRAPHY,
  TYPOGRAPHY_LIMITS,
  resolveTypography,
} from '@/domains/knowledge/utils/defaults';
import {
  EFFECT_COLOR_SWATCHES,
  STUDY_FONT_OPTIONS,
  TEXT_EFFECT_OPTIONS,
} from '../utils/studyFonts';
import { CardTitleStyleControls } from './CardTitleStyleControls';
import { SmartFloatingPopover } from './SmartFloatingPopover';
import { ColorPickerPopover } from './ColorPickerPopover';

interface TypographyPopoverProps {
  value?: TextTypographyConfig;
  legacyFontSize?: number;
  defaults?: Required<TextTypographyConfig>;
  onChange: (next: Required<TextTypographyConfig>) => void;
  onReset: () => void;
  titleStyle?: CardTitleStyle;
  onTitleStyleChange?: (next: CardTitleStyle) => void;
  onTitleStyleReset?: () => void;
  defaultTab?: 'title' | 'body';
  singleTitleMode?: boolean;
  hideBannerBg?: boolean;
  hideSpacingControls?: boolean;
  align?: 'left' | 'right';
  compact?: boolean;
}

export function TypographyPopover({
  value,
  legacyFontSize,
  defaults = DEFAULT_CARD_TYPOGRAPHY,
  onChange,
  onReset,
  titleStyle,
  onTitleStyleChange,
  onTitleStyleReset,
  defaultTab,
  singleTitleMode = false,
  hideBannerBg = false,
  hideSpacingControls = false,
  align = 'left',
  compact = false,
}: TypographyPopoverProps) {
  const [open, setOpen] = useState(false);
  const [targetTab, setTargetTab] = useState<'body' | 'title'>(defaultTab ?? 'title');
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open && defaultTab) {
      setTargetTab(defaultTab);
    }
  }, [open, defaultTab]);

  const supportsTitleTab = Boolean(onTitleStyleChange) && !singleTitleMode;
  const effectiveTab =
    singleTitleMode && onTitleStyleChange
      ? 'title'
      : supportsTitleTab
      ? targetTab
      : 'body';
  const current = resolveTypography(value, defaults, legacyFontSize);

  const isBodyCustomized =
    current.fontSize !== defaults.fontSize ||
    current.lineHeight !== defaults.lineHeight ||
    current.paragraphSpacing !== defaults.paragraphSpacing ||
    current.fontFamily !== defaults.fontFamily ||
    current.textEffect !== defaults.textEffect ||
    current.textTransform !== defaults.textTransform;

  const isTitleCustomized = Boolean(titleStyle && Object.keys(titleStyle).length > 0);

  const displayFontId =
    singleTitleMode || defaultTab === 'title'
      ? titleStyle?.fontFamily ?? current.fontFamily
      : current.fontFamily;
  const displayFontSize =
    singleTitleMode || defaultTab === 'title'
      ? titleStyle?.fontSize ?? current.fontSize
      : current.fontSize;
  const activeFontLabel =
    STUDY_FONT_OPTIONS.find((f) => f.id === displayFontId)?.label ?? 'Padrão';

  const updateBodyField = (patch: Partial<TextTypographyConfig>) => {
    onChange(resolveTypography({ ...current, ...patch }, defaults));
  };

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded-lg border transition ${
          compact ? 'px-1.5 py-1 text-[11px]' : 'px-2 py-1 text-[11px]'
        } ${
          open || isBodyCustomized || isTitleCustomized
            ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
            : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700 hover:text-zinc-100'
        }`}
        title="Personalizar fonte, alinhamento, lettering, tamanho e espaçamentos"
      >
        <Type className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        {!compact && displayFontId !== 'default' && (
          <span className="max-w-[66px] truncate font-medium">{activeFontLabel}</span>
        )}
        <span className="font-mono text-[10.5px]">{displayFontSize}px</span>
      </button>

      <SmartFloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        width={324}
        estimatedHeight={520}
        align={align}
        preferSideWhenCramped
        className="space-y-3.5 rounded-2xl border border-zinc-800 bg-[#161920]/98 p-4 text-left shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
            Fonte & Lettering
          </span>
          <button
            type="button"
            onClick={() => {
              if (effectiveTab === 'title' && onTitleStyleReset) onTitleStyleReset();
              else onReset();
            }}
            disabled={effectiveTab === 'title' ? !isTitleCustomized : !isBodyCustomized}
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-35"
            title="Restaurar padrão"
          >
            <RotateCcw className="h-3 w-3" /> Padrão
          </button>
        </div>

        {supportsTitleTab && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-[#0F1115] p-1">
            <button
              type="button"
              onClick={() => setTargetTab('title')}
              className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                effectiveTab === 'title'
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Título do Card
            </button>
            <button
              type="button"
              onClick={() => setTargetTab('body')}
              className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                effectiveTab === 'body'
                  ? 'bg-indigo-600/25 text-indigo-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Corpo do Texto
            </button>
          </div>
        )}

        {effectiveTab === 'title' && onTitleStyleChange ? (
          <CardTitleStyleControls
            value={titleStyle}
            fallbackTypography={value}
            onChange={onTitleStyleChange}
            hideBannerBg={hideBannerBg}
          />
        ) : (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Caixa do Texto
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-zinc-800 bg-[#0F1115] p-0.5">
                {(
                  [
                    { id: 'none', label: 'Aa', title: 'Normal' },
                    { id: 'uppercase', label: 'AA', title: 'MAIÚSCULAS' },
                    { id: 'lowercase', label: 'aa', title: 'minúsculas' },
                    { id: 'capitalize', label: 'Ab', title: 'Iniciais Maiúsculas' },
                  ] as const
                ).map((tc) => (
                  <button
                    key={`btc-${tc.id}`}
                    type="button"
                    title={tc.title}
                    onClick={() => updateBodyField({ textTransform: tc.id })}
                    className={`rounded-md py-1 text-[11px] font-semibold transition ${
                      current.textTransform === tc.id
                        ? 'bg-indigo-600/30 text-indigo-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Estilo de Fonte
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {STUDY_FONT_OPTIONS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() => updateBodyField({ fontFamily: font.id as StudyFontId })}
                    style={{ fontFamily: font.cssFamily }}
                    className={`rounded-lg border px-2 py-1.5 text-xs transition ${
                      current.fontFamily === font.id
                        ? 'border-indigo-500 bg-indigo-600/20 text-indigo-100'
                        : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700 hover:text-white'
                    }`}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                <Sparkles className="h-3 w-3 text-amber-400" /> Efeito Lettering
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {TEXT_EFFECT_OPTIONS.map((fx) => (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => updateBodyField({ textEffect: fx.id as TextEffectId })}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      current.textEffect === fx.id
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                        : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {fx.label}
                  </button>
                ))}
              </div>

              {current.textEffect !== 'none' && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0F1115] px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-500">Cor do efeito</span>
                  <ColorPickerPopover
                    compact
                    title="Cor do efeito lettering"
                    label={current.effectColor.toUpperCase()}
                    value={current.effectColor}
                    active
                    presets={EFFECT_COLOR_SWATCHES.map((sw) => ({
                      value: sw.hex,
                      label: sw.label,
                    }))}
                    onChange={(next) => updateBodyField({ effectColor: next || '#0f172a' })}
                  />
                </div>
              )}
            </div>

            <div className="h-px bg-zinc-800/80" />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400">Tamanho da fonte</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => updateBodyField({ fontSize: current.fontSize - 1 })}
                    className="rounded bg-zinc-800/90 p-0.5 text-zinc-300 hover:bg-zinc-700"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-10 text-center font-mono text-[11px] font-semibold text-zinc-100">
                    {current.fontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() => updateBodyField({ fontSize: current.fontSize + 1 })}
                    className="rounded bg-zinc-800/90 p-0.5 text-zinc-300 hover:bg-zinc-700"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={TYPOGRAPHY_LIMITS.fontSize.min}
                max={TYPOGRAPHY_LIMITS.fontSize.max}
                step={1}
                value={current.fontSize}
                onChange={(e) => updateBodyField({ fontSize: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>

            {!hideSpacingControls && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">Espaço entre linhas</span>
                    <span className="font-mono text-[11px] font-semibold text-zinc-100">
                      {current.lineHeight.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={TYPOGRAPHY_LIMITS.lineHeight.min}
                    max={TYPOGRAPHY_LIMITS.lineHeight.max}
                    step={0.05}
                    value={current.lineHeight}
                    onChange={(e) => updateBodyField({ lineHeight: Number(e.target.value) })}
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">Espaço entre parágrafos</span>
                    <span className="font-mono text-[11px] font-semibold text-zinc-100">
                      {current.paragraphSpacing}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={TYPOGRAPHY_LIMITS.paragraphSpacing.min}
                    max={TYPOGRAPHY_LIMITS.paragraphSpacing.max}
                    step={1}
                    value={current.paragraphSpacing}
                    onChange={(e) =>
                      updateBodyField({ paragraphSpacing: Number(e.target.value) })
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </SmartFloatingPopover>
    </div>
  );
}