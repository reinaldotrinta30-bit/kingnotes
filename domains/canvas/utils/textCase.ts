import { Editor } from '@tiptap/react';

export type TextCaseMode = 'upper' | 'lower' | 'capitalize';

export function transformStringCase(text: string, mode: TextCaseMode): string {
  if (!text) return text;
  if (mode === 'upper') return text.toLocaleUpperCase('pt-BR');
  if (mode === 'lower') return text.toLocaleLowerCase('pt-BR');
  return text
    .toLocaleLowerCase('pt-BR')
    .replace(/(^|[\s\-/(["'“‘\n])([\p{L}])/gu, (_, sep: string, ch: string) => {
      return `${sep}${ch.toLocaleUpperCase('pt-BR')}`;
    });
}

/**
 * Transforma a caixa APENAS do trecho selecionado no TipTap preservando todas as
 * formatações (negrito, cor, fonte, marca-texto, sublinhado colorido).
 * Se não houver texto selecionado, aplica no documento inteiro em 1 passo de undo.
 */
export function transformTipTapSelectionCase(editor: Editor, mode: TextCaseMode): boolean {
  const { state, view } = editor;
  const { from, to, empty } = state.selection;

  const rangeFrom = empty ? 0 : from;
  const rangeTo = empty ? state.doc.content.size : to;
  if (rangeFrom >= rangeTo) return false;

  const tr = state.tr;
  let changed = false;

  state.doc.nodesBetween(rangeFrom, rangeTo, (node, pos) => {
    if (!node.isText || !node.text) return;

    const start = Math.max(pos, rangeFrom);
    const end = Math.min(pos + node.nodeSize, rangeTo);
    if (start >= end) return;

    const sliceStart = start - pos;
    const sliceEnd = end - pos;
    const original = node.text.slice(sliceStart, sliceEnd);
    const transformed = transformStringCase(original, mode);

    if (transformed !== original) {
      const mappedStart = tr.mapping.map(start);
      const mappedEnd = tr.mapping.map(end);
      tr.replaceWith(mappedStart, mappedEnd, state.schema.text(transformed, node.marks));
      changed = true;
    }
  });

  if (changed) {
    view.dispatch(tr);
    editor.commands.focus();
  }
  return changed;
}

/**
 * Transforma apenas o trecho selecionado dentro de um <input> ou <textarea>,
 * ou o texto inteiro caso não haja seleção parcial.
 */
export function transformInputElementCase(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  currentValue: string,
  mode: TextCaseMode
): { nextValue: string; selStart: number; selEnd: number } {
  if (!el) {
    const nextValue = transformStringCase(currentValue, mode);
    return { nextValue, selStart: nextValue.length, selEnd: nextValue.length };
  }

  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;

  if (start !== end) {
    const before = currentValue.slice(0, start);
    const selected = currentValue.slice(start, end);
    const after = currentValue.slice(end);
    const transformed = transformStringCase(selected, mode);
    return {
      nextValue: `${before}${transformed}${after}`,
      selStart: start,
      selEnd: start + transformed.length,
    };
  }

  const nextValue = transformStringCase(currentValue, mode);
  return { nextValue, selStart: 0, selEnd: nextValue.length };
}