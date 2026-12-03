'use client';

import React, { useEffect, useState } from 'react';
import Image from '@tiptap/extension-image';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Image as ImageIcon } from 'lucide-react';
import {
  getCachedInlineImageSrc,
  resolveInlineImageSrc,
} from '../utils/inlineImageStorage';

function StudyImageNodeView({ node, selected }: NodeViewProps) {
  const rawSrc = (node.attrs.src as string | undefined) ?? '';
  const alt = (node.attrs.alt as string | undefined) ?? '';
  const title = (node.attrs.title as string | undefined) ?? undefined;

  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() =>
    getCachedInlineImageSrc(rawSrc)
  );

  useEffect(() => {
    const immediate = getCachedInlineImageSrc(rawSrc);
    if (immediate) {
      setResolvedSrc(immediate);
      return;
    }

    let active = true;
    resolveInlineImageSrc(rawSrc).then((url) => {
      if (active) setResolvedSrc(url);
    });
    return () => {
      active = false;
    };
  }, [rawSrc]);

  return (
    <NodeViewWrapper as="div" className="my-2 block">
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={alt}
          title={title}
          draggable={false}
          className={`max-h-[480px] max-w-full rounded-xl object-contain transition ${
            selected ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#13161C]' : ''
          }`}
        />
      ) : (
        <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs text-zinc-400">
          <ImageIcon className="h-4 w-4 text-zinc-500" />
          <span>Carregando imagem...</span>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const StudyImage = Image.extend({
  addNodeView() {
    return ReactNodeViewRenderer(StudyImageNodeView);
  },
});