'use client';

import React, { useRef, useState } from 'react';
import { SmartFloatingPopover } from './SmartFloatingPopover';
import { TextCaseMode } from '../utils/textCase';

interface TextCasePickerProps {
  onSelect: (mode: TextCaseMode) => void;
  title?: string;
  align?: 'left' | 'right' | 'center';
}

export function TextCasePicker({
  onSelect,
  title = 'Alterar caixa do texto (MAIÚSCULAS / minúsculas)',
  align = 'left',
}: TextCasePickerProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const options: Array<{ id: TextCaseMode; badge: string; label: string }> = [
    { id: 'upper', badge: 'AA', label: 'MAIÚSCULAS' },
    { id: 'lower', badge: 'aa', label: 'minúsculas' },
    { id: 'capitalize', badge: 'Ab', label: 'Iniciais Maiúsculas' },
  ];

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
        className={`rounded-lg px-1.5 py-1 text-[11px] font-bold tracking-tight transition ${
          open
            ? 'bg-indigo-600/30 text-indigo-200'
            : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
        }`}
        title={title}
      >
        Aa
      </button>

      <SmartFloatingPopover
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        width={186}
        estimatedHeight={118}
        align={align}
        className="space-y-1 rounded-xl border border-zinc-800 bg-[#161920]/98 p-1.5 shadow-2xl backdrop-blur-xl"
      >
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              onSelect(opt.id);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-200 transition hover:bg-indigo-600/20 hover:text-white"
          >
            <span className="flex h-5 w-6 shrink-0 items-center justify-center rounded bg-zinc-800 font-mono text-[10px] font-bold text-indigo-300">
              {opt.badge}
            </span>
            <span>{opt.label}</span>
          </button>
        ))}
      </SmartFloatingPopover>
    </div>
  );
}