'use client';

import React, { useMemo } from 'react';
import { Edge, Node } from '@xyflow/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Group,
  Italic,
  Trash2,
  Underline as UnderlineIcon,
  Wand2,
} from 'lucide-react';
import {
  CanvasEdgePathType,
  CanvasNodePosition,
  CardTitleStyle,
  EdgeArrowType,
  EdgeLineStyle,
  KnowledgeCardMeta,
  StudyFontId,
  TextTypographyConfig,
  TopicShape,
} from '@/domains/knowledge/types';
import {
  DEFAULT_CARD_TYPOGRAPHY,
  DEFAULT_TEXT_TYPOGRAPHY,
  DEFAULT_TOPIC_TYPOGRAPHY,
  resolveCardTitleStyle,
  resolveTypography,
} from '@/domains/knowledge/utils/defaults';
import { useKnowledgeStore } from '@/domains/knowledge/store/useKnowledgeStore';
import { TypographyPopover } from './TypographyPopover';
import { StudyFontPicker } from './StudyFontPicker';
import { StudyUnderlinePicker } from './StudyUnderlinePicker';

const BLOCK_PALETTE = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#71717a'];
const TEXT_COLOR_SWATCHES = ['', '#ffffff', '#18181b', '#818cf8', '#38bdf8', '#34d399', '#fbbf24', '#fb7185'];
const EDGE_COLORS = ['#6366f1', '#818cf8', '#38bdf8', '#10b981', '#f59e0b', '#f43f5e', '#a1a1aa'];

function hexToCardColor(hex: string): KnowledgeCardMeta['color'] {
  switch (hex.toLowerCase()) {
    case '#6366f1':
    case '#a855f7':
      return 'violet';
    case '#0ea5e9':
      return 'sky';
    case '#10b981':
      return 'emerald';
    case '#f59e0b':
      return 'amber';
    case '#f43f5e':
      return 'rose';
    default:
      return 'default';
  }
}

interface MultiSelectionToolbarProps {
  selectedCardNodes: Node[];
  selectedTopicNodes: Node[];
  selectedTextNodes: Node[];
  selectedImageNodes: Node[];
  selectedGroupNodes: Node[];
  selectedGroupableNodes: Node[];
  selectedEdges: Edge[];
  onGroupSelected: () => Promise<void>;
  onAfterDelete: (message: string) => void;
}

export function MultiSelectionToolbar({
  selectedCardNodes,
  selectedTopicNodes,
  selectedTextNodes,
  selectedImageNodes,
  selectedGroupNodes,
  selectedGroupableNodes,
  selectedEdges,
  onGroupSelected,
  onAfterDelete,
}: MultiSelectionToolbarProps) {
  const {
    cardsById,
    canvasNodes,
    canvasEdges,
    updateCardsMetaEntries,
    updateCanvasNodesBulk,
    updateCanvasEdgesBulk,
    duplicateCanvasNodes,
    deleteCanvasSelection,
    beginHistoryBatch,
    endHistoryBatch,
  } = useKnowledgeStore();

  const nodeById = useMemo(
    () => new Map(canvasNodes.map((n) => [n.id, n])),
    [canvasNodes]
  );

  const selectedCardIds = useMemo(
    () =>
      selectedCardNodes
        .map((n) => (n.data as { card?: KnowledgeCardMeta } | undefined)?.card?.id)
        .filter((id): id is string => Boolean(id)),
    [selectedCardNodes]
  );

  const topicRecords = useMemo(
    () =>
      selectedTopicNodes
        .map((n) => nodeById.get(n.id))
        .filter((r): r is CanvasNodePosition => Boolean(r)),
    [selectedTopicNodes, nodeById]
  );

  const textRecords = useMemo(
    () =>
      selectedTextNodes
        .map((n) => nodeById.get(n.id))
        .filter((r): r is CanvasNodePosition => Boolean(r)),
    [selectedTextNodes, nodeById]
  );

  const imageRecords = useMemo(
    () =>
      selectedImageNodes
        .map((n) => nodeById.get(n.id))
        .filter((r): r is CanvasNodePosition => Boolean(r)),
    [selectedImageNodes, nodeById]
  );

  const groupRecords = useMemo(
    () =>
      selectedGroupNodes
        .map((n) => nodeById.get(n.id))
        .filter((r): r is CanvasNodePosition => Boolean(r)),
    [selectedGroupNodes, nodeById]
  );

  const allSelectedNodeIds = useMemo(
    () => [
      ...selectedCardNodes.map((n) => n.id),
      ...selectedTopicNodes.map((n) => n.id),
      ...selectedTextNodes.map((n) => n.id),
      ...selectedImageNodes.map((n) => n.id),
      ...selectedGroupNodes.map((n) => n.id),
    ],
    [
      selectedCardNodes,
      selectedTopicNodes,
      selectedTextNodes,
      selectedImageNodes,
      selectedGroupNodes,
    ]
  );

  const totalNodes = allSelectedNodeIds.length;

  // MODO A: MÚLTIPLAS CONEXÕES / SETAS SELECIONADAS (0 NÓS)
  if (totalNodes === 0 && selectedEdges.length >= 2) {
    const selectedEdgeIdSet = new Set(selectedEdges.map((e) => e.id));
    const edgeRecords = canvasEdges.filter((e) => selectedEdgeIdSet.has(e.id));
    const firstEdge = edgeRecords[0];

    const patchAllEdges = async (patch: Partial<(typeof canvasEdges)[number]>) => {
      const now = Date.now();
      const updated = canvasEdges.map((ce) =>
        selectedEdgeIdSet.has(ce.id)
          ? { ...ce, ...patch, updatedAt: now, version: ce.version + 1, syncStatus: 'pending_push' as const }
          : ce
      );
      await updateCanvasEdgesBulk(updated);
    };

    return (
      <div className="flex w-max max-w-[95vw] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-indigo-500/40 bg-[#161920]/95 px-3 py-1.5 shadow-2xl backdrop-blur-xl">
        <span className="rounded-lg bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-300">
          {selectedEdges.length} conexões
        </span>

        <div className="flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-[#0F1115] p-0.5">
          {(
            [
              { id: 'smoothstep', label: 'Ortogonal' },
              { id: 'default', label: 'Curva' },
              { id: 'straight', label: 'Reta' },
              { id: 'organic', label: 'Orgânica' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => patchAllEdges({ edgeType: opt.id as CanvasEdgePathType })}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                (firstEdge?.edgeType ?? 'smoothstep') === opt.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <select
          value={
            firstEdge?.lineStyle ?? (firstEdge?.style === 'dashed' ? 'dashed' : 'solid')
          }
          onChange={(e) => {
            const nextLine = e.target.value as EdgeLineStyle;
            patchAllEdges({
              lineStyle: nextLine,
              style:
                firstEdge?.style === 'animated'
                  ? 'animated'
                  : nextLine === 'dashed'
                  ? 'dashed'
                  : 'solid',
            });
          }}
          className="rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1 text-[11px] text-zinc-200 focus:outline-none"
        >
          <option value="solid">Contínua</option>
          <option value="dashed">Tracejada</option>
          <option value="dotted">Pontilhada</option>
        </select>

        <button
          type="button"
          onClick={() =>
            patchAllEdges({
              style: firstEdge?.style === 'animated' ? 'solid' : 'animated',
            })
          }
          className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            firstEdge?.style === 'animated'
              ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
              : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Animada
        </button>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1">
          <span className="text-[10px] text-zinc-500">Esp.</span>
          <input
            type="range"
            min={1}
            max={6}
            step={0.5}
            value={firstEdge?.strokeWidth ?? 2}
            onChange={(e) => patchAllEdges({ strokeWidth: parseFloat(e.target.value) })}
            className="w-14 accent-indigo-500"
          />
        </div>

        <select
          value={firstEdge?.arrowEnd ?? 'arrowclosed'}
          onChange={(e) => patchAllEdges({ arrowEnd: e.target.value as EdgeArrowType })}
          className="rounded-lg border border-zinc-800 bg-[#0F1115] px-1.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
        >
          <option value="arrowclosed">Fim: Cheia</option>
          <option value="arrow">Fim: Seta</option>
          <option value="hand">Fim: À Mão</option>
          <option value="dot">Fim: Ponto</option>
          <option value="none">Fim: Sem</option>
        </select>

        <div className="flex items-center gap-1">
          {EDGE_COLORS.map((hex) => (
            <button
              key={`mec-${hex}`}
              type="button"
              onClick={() => patchAllEdges({ color: hex })}
              className={`h-4 w-4 rounded-full border transition hover:scale-125 ${
                (firstEdge?.color ?? '#6366f1') === hex ? 'scale-110 border-white' : 'border-zinc-700'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => patchAllEdges({ routingMode: 'auto', waypoints: [] })}
          className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1 text-[11px] text-zinc-300 hover:border-indigo-500/60 hover:text-white"
          title="Restaurar trajeto automático de todas as conexões selecionadas"
        >
          <Wand2 className="h-3 w-3" /> Auto
        </button>

        <button
          type="button"
          onClick={async () => {
            await deleteCanvasSelection([], selectedEdges.map((e) => e.id));
            onAfterDelete(`${selectedEdges.length} conexões removidas`);
          }}
          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15"
          title="Excluir conexões selecionadas"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // MODO B: MÚLTIPLOS NÓS (MESMO TIPO OU MISTO)
  const hasCards = selectedCardIds.length > 0;
  const hasTopics = topicRecords.length > 0;
  const hasTexts = textRecords.length > 0;
  const hasImages = imageRecords.length > 0;
  const hasGroups = groupRecords.length > 0;

  const allTopics = hasTopics && !hasCards && !hasTexts && !hasImages && !hasGroups;
  const allTexts = hasTexts && !hasCards && !hasTopics && !hasImages && !hasGroups;
  const allImages = hasImages && !hasCards && !hasTopics && !hasTexts && !hasGroups;
  const allGroups = hasGroups && !hasCards && !hasTopics && !hasTexts && !hasImages;

  const hasTypographic = hasCards || hasTopics || hasTexts;
  const hasTitleStyled = hasCards || hasTopics;
  const hasAlignable = hasCards || hasTopics || hasTexts || hasImages;
  const hasBgOpacity = hasTopics || hasTexts || hasGroups || hasCards;
  const hasSketch = hasTopics || hasTexts;

  const selectionLabel = allTopics
    ? `${topicRecords.length} tópicos`
    : allTexts
    ? `${textRecords.length} textos`
    : allImages
    ? `${imageRecords.length} imagens`
    : allGroups
    ? `${groupRecords.length} grupos`
    : `${totalNodes} itens`;

  const firstCard = selectedCardIds[0] ? cardsById[selectedCardIds[0]] : undefined;
  const firstTopic = topicRecords[0];
  const firstText = textRecords[0];

  const sampleTypo: TextTypographyConfig | undefined =
    firstTopic?.typography ?? firstText?.typography ?? firstCard?.typography;
  const sampleFontId: StudyFontId =
    firstTopic?.topicConfig?.textStyle?.fontFamily ??
    firstTopic?.typography?.fontFamily ??
    firstText?.typography?.fontFamily ??
    firstCard?.titleStyle?.fontFamily ??
    firstCard?.typography?.fontFamily ??
    'default';

  const firstTopicTitleStyle: CardTitleStyle | undefined = firstTopic
    ? {
        fontFamily:
          firstTopic.topicConfig?.textStyle?.fontFamily ?? firstTopic.typography?.fontFamily,
        fontSize:
          firstTopic.topicConfig?.textStyle?.fontSize ??
          firstTopic.typography?.fontSize ??
          firstTopic.fontSize ??
          DEFAULT_TOPIC_TYPOGRAPHY.fontSize,
        color: firstTopic.topicConfig?.textStyle?.color ?? firstTopic.textColor,
        textAlign:
          firstTopic.topicConfig?.textStyle?.textAlign ?? firstTopic.textAlign ?? 'center',
        textEffect:
          firstTopic.topicConfig?.textStyle?.textEffect ?? firstTopic.typography?.textEffect,
        effectColor:
          firstTopic.topicConfig?.textStyle?.effectColor ?? firstTopic.typography?.effectColor,
        fontWeight: firstTopic.topicConfig?.textStyle?.fontWeight ?? 'semibold',
        italic: firstTopic.topicConfig?.textStyle?.italic,
        underline: firstTopic.topicConfig?.textStyle?.underline,
        underlineStyle: firstTopic.topicConfig?.textStyle?.underlineStyle,
        underlineColor: firstTopic.topicConfig?.textStyle?.underlineColor,
        strikethrough: firstTopic.topicConfig?.textStyle?.strikethrough,
        textTransform: firstTopic.topicConfig?.textStyle?.textTransform,
        letterSpacing: firstTopic.topicConfig?.textStyle?.letterSpacing,
        highlightColor: firstTopic.topicConfig?.textStyle?.highlightColor,
      }
    : undefined;

  const sampleTitleStyle = firstTopic
    ? resolveCardTitleStyle({ titleStyle: firstTopicTitleStyle, typography: firstTopic.typography })
    : firstCard
    ? resolveCardTitleStyle(firstCard)
    : null;

  const runBulkAtomic = async (fn: () => Promise<void>) => {
    beginHistoryBatch();
    try {
      await fn();
    } finally {
      endHistoryBatch();
    }
  };

  // 1. Trocar Fonte em 1 clique para todos os itens de texto/título/card
  const handleBulkFont = async (fontId: StudyFontId) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => {
            const c = cardsById[cardId];
            const typo = resolveTypography(c?.typography, DEFAULT_CARD_TYPOGRAPHY);
            const ts = resolveCardTitleStyle(c);
            return {
              cardId,
              patch: {
                typography: { ...typo, fontFamily: fontId },
                titleStyle: {
                  ...ts,
                  color: ts.color || undefined,
                  bgColor: ts.bgColor || undefined,
                  underlineColor: ts.underlineColor || undefined,
                  highlightColor: ts.highlightColor || undefined,
                  fontFamily: fontId,
                },
              },
            };
          })
        );
      }

      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) {
        const typo = resolveTypography(t.typography, DEFAULT_TOPIC_TYPOGRAPHY, t.fontSize);
        nodeUpdates.push({
          id: t.id,
          patch: {
            typography: { ...typo, fontFamily: fontId },
            topicConfig: {
              ...(t.topicConfig ?? { shape: 'rounded' }),
              textStyle: { ...(t.topicConfig?.textStyle ?? {}), fontFamily: fontId },
            },
          },
        });
      }
      for (const tx of textRecords) {
        const typo = resolveTypography(tx.typography, DEFAULT_TEXT_TYPOGRAPHY, tx.fontSize);
        nodeUpdates.push({
          id: tx.id,
          patch: { typography: { ...typo, fontFamily: fontId } },
        });
      }
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 2. Tipografia completa (Fonte, Tamanho, Entrelinha, Parágrafos, Lettering)
  const handleBulkTypography = async (next: Required<TextTypographyConfig>) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => ({
            cardId,
            patch: { typography: { ...next } },
          }))
        );
      }

      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) {
        nodeUpdates.push({
          id: t.id,
          patch: {
            fontSize: next.fontSize,
            typography: { ...next },
            topicConfig: {
              ...(t.topicConfig ?? { shape: 'rounded' }),
              textStyle: {
                ...(t.topicConfig?.textStyle ?? {}),
                fontFamily: next.fontFamily,
                fontSize: next.fontSize,
                textEffect: next.textEffect,
                effectColor: next.effectColor,
              },
            },
          },
        });
      }
      for (const tx of textRecords) {
        nodeUpdates.push({
          id: tx.id,
          patch: { fontSize: next.fontSize, typography: { ...next } },
        });
      }
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  const handleBulkTypographyReset = async () => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => ({
            cardId,
            patch: { typography: undefined },
          }))
        );
      }
      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) {
        nodeUpdates.push({
          id: t.id,
          patch: {
            typography: undefined,
            fontSize: DEFAULT_TOPIC_TYPOGRAPHY.fontSize,
            topicConfig: {
              ...(t.topicConfig ?? { shape: 'rounded' }),
              textStyle: undefined,
            },
          },
        });
      }
      for (const tx of textRecords) {
        nodeUpdates.push({
          id: tx.id,
          patch: { typography: undefined, fontSize: DEFAULT_TEXT_TYPOGRAPHY.fontSize },
        });
      }
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 3. Patch parcial de TitleStyle para Cards (título) + Tópicos (texto)
  const patchTitleStyledItems = async (patch: Partial<CardTitleStyle>) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => {
            const c = cardsById[cardId];
            const ts = resolveCardTitleStyle(c);
            return {
              cardId,
              patch: {
                titleStyle: {
                  ...ts,
                  color: ts.color || undefined,
                  bgColor: ts.bgColor || undefined,
                  underlineColor: ts.underlineColor || undefined,
                  highlightColor: ts.highlightColor || undefined,
                  ...patch,
                },
              },
            };
          })
        );
      }
      if (hasTopics) {
        await updateCanvasNodesBulk(
          topicRecords.map((t) => {
            const typo = resolveTypography(t.typography, DEFAULT_TOPIC_TYPOGRAPHY, t.fontSize);
            return {
              id: t.id,
              patch: {
                ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
                ...(patch.color !== undefined ? { textColor: patch.color || undefined } : {}),
                ...(patch.textAlign !== undefined ? { textAlign: patch.textAlign } : {}),
                typography: {
                  ...typo,
                  ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
                  ...(patch.fontFamily !== undefined ? { fontFamily: patch.fontFamily } : {}),
                  ...(patch.textEffect !== undefined ? { textEffect: patch.textEffect } : {}),
                  ...(patch.effectColor !== undefined ? { effectColor: patch.effectColor } : {}),
                },
                topicConfig: {
                  ...(t.topicConfig ?? { shape: 'rounded' }),
                  textStyle: {
                    ...(t.topicConfig?.textStyle ?? {}),
                    ...patch,
                  },
                },
              },
            };
          })
        );
      }
    });
  };

  // 4. Alinhamento unificado
  const handleBulkAlign = async (align: 'left' | 'center' | 'right' | 'justify') => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => {
            const c = cardsById[cardId];
            const ts = resolveCardTitleStyle(c);
            return {
              cardId,
              patch: {
                titleStyle: {
                  ...ts,
                  color: ts.color || undefined,
                  bgColor: ts.bgColor || undefined,
                  underlineColor: ts.underlineColor || undefined,
                  highlightColor: ts.highlightColor || undefined,
                  textAlign: align,
                },
              },
            };
          })
        );
      }
      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) {
        nodeUpdates.push({
          id: t.id,
          patch: {
            textAlign: align,
            topicConfig: {
              ...(t.topicConfig ?? { shape: 'rounded' }),
              textStyle: { ...(t.topicConfig?.textStyle ?? {}), textAlign: align },
            },
          },
        });
      }
      for (const tx of textRecords) nodeUpdates.push({ id: tx.id, patch: { textAlign: align } });
      for (const img of imageRecords) nodeUpdates.push({ id: img.id, patch: { textAlign: align } });
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 5. Cor do Texto
  const handleBulkTextColor = async (hex: string) => {
    await runBulkAtomic(async () => {
      await patchTitleStyledItems({ color: hex || undefined });
      if (hasTexts) {
        await updateCanvasNodesBulk(
          textRecords.map((tx) => ({ id: tx.id, patch: { textColor: hex || undefined } }))
        );
      }
    });
  };

  // 6. Cor de Destaque / Bloco (compatível com todos os tipos!)
  const handleBulkAccentColor = async (hex: string) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        const mappedColor = hexToCardColor(hex);
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => ({ cardId, patch: { color: mappedColor } }))
        );
      }
      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) {
        nodeUpdates.push({
          id: t.id,
          patch: {
            color: hex,
            bgColor: hex,
            topicConfig: {
              ...(t.topicConfig ?? { shape: 'rounded' }),
              defaultEdgeStyle: { ...(t.topicConfig?.defaultEdgeStyle ?? {}), color: hex },
            },
          },
        });
      }
      for (const tx of textRecords) {
        nodeUpdates.push({
          id: tx.id,
          patch: {
            color: hex,
            bgColor: hex,
            bgOpacity: (tx.bgOpacity ?? 'transparent') === 'transparent' ? 'tinted' : tx.bgOpacity,
          },
        });
      }
      for (const g of groupRecords) {
        nodeUpdates.push({ id: g.id, patch: { color: hex, bgColor: hex } });
      }
      for (const img of imageRecords) {
        nodeUpdates.push({ id: img.id, patch: { color: hex, borderStyle: 'solid' } });
      }
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 7. Fundo (Opacidade / Sem fundo)
  const handleBulkBgOpacity = async (bgOpacity: NonNullable<CanvasNodePosition['bgOpacity']>) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => ({
            cardId,
            patch: { paperStyle: bgOpacity === 'transparent' ? 'transparent' : 'plain' },
          }))
        );
      }
      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const t of topicRecords) nodeUpdates.push({ id: t.id, patch: { bgOpacity } });
      for (const tx of textRecords) nodeUpdates.push({ id: tx.id, patch: { bgOpacity } });
      for (const g of groupRecords) nodeUpdates.push({ id: g.id, patch: { bgOpacity } });
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 8. Borda unificada
  const handleBulkBorderStyle = async (
    borderStyle: NonNullable<CanvasNodePosition['borderStyle']>
  ) => {
    await runBulkAtomic(async () => {
      if (hasCards) {
        const cardBorder: KnowledgeCardMeta['borderStyle'] =
          borderStyle === 'dotted' ? 'dashed' : borderStyle;
        await updateCardsMetaEntries(
          selectedCardIds.map((cardId) => ({ cardId, patch: { borderStyle: cardBorder } }))
        );
      }
      const nodeUpdates: Array<{ id: string; patch: Partial<CanvasNodePosition> }> = [];
      for (const r of [...topicRecords, ...textRecords, ...groupRecords, ...imageRecords]) {
        nodeUpdates.push({ id: r.id, patch: { borderStyle } });
      }
      if (nodeUpdates.length > 0) await updateCanvasNodesBulk(nodeUpdates);
    });
  };

  // 9. Traço À Mão (Tópicos e Textos)
  const allSketchActive =
    hasSketch && [...topicRecords, ...textRecords].every((r) => Boolean(r.sketch));
  const handleBulkSketch = async () => {
    const nextSketch = !allSketchActive;
    await updateCanvasNodesBulk(
      [...topicRecords, ...textRecords].map((r) => ({
        id: r.id,
        patch: {
          sketch: nextSketch,
          ...(r.nodeType === 'text' && nextSketch && (r.borderStyle ?? 'none') === 'none'
            ? { borderStyle: 'solid' }
            : {}),
        },
      }))
    );
  };

  // 10. Formato (quando todos os selecionados são Tópicos)
  const handleBulkTopicShape = async (nextShape: TopicShape) => {
    await updateCanvasNodesBulk(
      topicRecords.map((t) => {
        const patch: Partial<CanvasNodePosition> = {
          topicConfig: {
            ...(t.topicConfig ?? { shape: nextShape }),
            shape: nextShape,
            ...(nextShape === 'cloud' ? { doubleBorder: true } : {}),
          },
        };
        if (nextShape === 'square' || nextShape === 'circle') {
          const side = Math.max(120, Math.min(240, t.width || 150));
          patch.width = side;
          patch.height = side;
        }
        return { id: t.id, patch };
      })
    );
  };

  return (
    <div className="flex w-max max-w-[95vw] flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-indigo-500/45 bg-[#161920]/95 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl">
      <span className="rounded-lg bg-indigo-500/20 px-2 py-1 text-[11px] font-semibold text-indigo-200">
        {selectionLabel}
      </span>

      {/* Formato exclusivo quando só Tópicos estão selecionados */}
      {allTopics && firstTopic && (
        <select
          value={firstTopic.topicConfig?.shape ?? 'rounded'}
          onChange={(e) => handleBulkTopicShape(e.target.value as TopicShape)}
          title="Alterar formato de todos os tópicos selecionados"
          className="rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1 text-[11px] font-medium text-zinc-200 focus:border-indigo-500 focus:outline-none"
        >
          <option value="rounded">Arredondado</option>
          <option value="rect">Retângulo</option>
          <option value="capsule">Cápsula</option>
          <option value="cloud">Nuvem</option>
          <option value="banner">Faixa / Banner</option>
          <option value="speech">Balão de Fala</option>
          <option value="sticky-tape">Post-it c/ Fita</option>
          <option value="square">Quadrado</option>
          <option value="circle">Círculo</option>
          <option value="ellipse">Elipse</option>
          <option value="diamond">Losango</option>
          <option value="hexagon">Hexágono</option>
        </select>
      )}

      {/* Tipografia, Fonte, Estilo de Texto e Pincel Verde */}
      {hasTypographic && (
        <>
          <div className="h-4 w-px bg-zinc-800" />

          <StudyFontPicker valueFontId={sampleFontId} onSelectFont={handleBulkFont} />

          {allTopics && firstTopic ? (
            <TypographyPopover
              singleTitleMode
              hideBannerBg
              value={firstTopic.typography}
              legacyFontSize={firstTopic.fontSize}
              defaults={DEFAULT_TOPIC_TYPOGRAPHY}
              onChange={() => {}}
              onReset={handleBulkTypographyReset}
              titleStyle={firstTopicTitleStyle}
              onTitleStyleChange={(next) => patchTitleStyledItems(next)}
              onTitleStyleReset={handleBulkTypographyReset}
            />
          ) : (
            <TypographyPopover
              value={sampleTypo}
              defaults={hasTexts && !hasCards ? DEFAULT_TEXT_TYPOGRAPHY : DEFAULT_CARD_TYPOGRAPHY}
              onChange={handleBulkTypography}
              onReset={handleBulkTypographyReset}
              titleStyle={hasTitleStyled ? sampleTitleStyle ?? undefined : undefined}
              onTitleStyleChange={hasTitleStyled ? (next) => patchTitleStyledItems(next) : undefined}
              onTitleStyleReset={
                hasTitleStyled ? () => patchTitleStyledItems({ fontFamily: 'default', textEffect: 'none' }) : undefined
              }
            />
          )}

          {hasTitleStyled && (
            <>
              <button
                type="button"
                onClick={() =>
                  patchTitleStyledItems({
                    fontWeight: sampleTitleStyle?.fontWeight === 'bold' ? 'normal' : 'bold',
                  })
                }
                className={`rounded-lg border p-1.5 transition ${
                  sampleTitleStyle?.fontWeight === 'bold'
                    ? 'border-indigo-500 bg-indigo-600/25 text-indigo-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-white'
                }`}
                title="Negrito em lote"
              >
                <Bold className="h-3 w-3" />
              </button>

              <button
                type="button"
                onClick={() => patchTitleStyledItems({ italic: !sampleTitleStyle?.italic })}
                className={`rounded-lg border p-1.5 transition ${
                  sampleTitleStyle?.italic
                    ? 'border-indigo-500 bg-indigo-600/25 text-indigo-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-white'
                }`}
                title="Itálico em lote"
              >
                <Italic className="h-3 w-3" />
              </button>

              <button
                type="button"
                onClick={() => patchTitleStyledItems({ underline: !sampleTitleStyle?.underline })}
                className={`rounded-lg border p-1.5 transition ${
                  sampleTitleStyle?.underline
                    ? 'border-indigo-500 bg-indigo-600/25 text-indigo-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-white'
                }`}
                title="Sublinhado em lote"
              >
                <UnderlineIcon className="h-3 w-3" />
              </button>

              <StudyUnderlinePicker
                active={Boolean(
                  sampleTitleStyle?.underline && sampleTitleStyle.underlineStyle !== 'solid'
                )}
                valueVariant={
                  sampleTitleStyle?.underlineStyle && sampleTitleStyle.underlineStyle !== 'solid'
                    ? sampleTitleStyle.underlineStyle
                    : 'brush'
                }
                valueColor={sampleTitleStyle?.underlineColor || undefined}
                onApplyStyle={(variant, color) =>
                  patchTitleStyledItems({
                    underline: true,
                    underlineStyle: variant,
                    underlineColor: color,
                  })
                }
                onClearStyle={() =>
                  patchTitleStyledItems({
                    underline: false,
                    underlineStyle: 'solid',
                    underlineColor: undefined,
                  })
                }
              />
            </>
          )}
        </>
      )}

      {/* Alinhamento em lote */}
      {hasAlignable && (
        <div className="flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-[#0F1115] p-0.5">
          {(
            [
              { id: 'left', icon: AlignLeft, title: 'Alinhar à esquerda' },
              { id: 'center', icon: AlignCenter, title: 'Centralizar' },
              { id: 'right', icon: AlignRight, title: 'Alinhar à direita' },
              { id: 'justify', icon: AlignJustify, title: 'Justificar' },
            ] as const
          ).map(({ id, icon: Icon, title }) => (
            <button
              key={`ma-${id}`}
              type="button"
              title={title}
              onClick={() => handleBulkAlign(id)}
              className="rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Icon className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}

      {/* Cor do Texto */}
      {hasTypographic && (
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-semibold uppercase text-zinc-500">Txt</span>
          {TEXT_COLOR_SWATCHES.map((hex) => (
            <button
              key={`mtc-${hex || 'auto'}`}
              type="button"
              onClick={() => handleBulkTextColor(hex)}
              title={hex ? `Cor do texto ${hex}` : 'Cor automática'}
              className="flex h-4 w-4 items-center justify-center rounded-full border border-zinc-700 text-[8px] font-bold text-zinc-400 transition hover:scale-125"
              style={hex ? { backgroundColor: hex } : undefined}
            >
              {!hex && 'A'}
            </button>
          ))}
        </div>
      )}

      <div className="h-4 w-px bg-zinc-800" />

      {/* Cor do Bloco / Destaque */}
      <div className="flex items-center gap-1">
        <span className="text-[10px] font-semibold uppercase text-zinc-500">Cor</span>
        {BLOCK_PALETTE.map((hex) => (
          <button
            key={`mbc-${hex}`}
            type="button"
            onClick={() => handleBulkAccentColor(hex)}
            title="Aplicar cor a todos os selecionados"
            className="h-4 w-4 rounded-full border border-zinc-700 transition hover:scale-125"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>

      {/* Fundo (inclui Sem fundo) */}
      {hasBgOpacity && (
        <select
          defaultValue=""
          onChange={(e) => {
            if (!e.target.value) return;
            handleBulkBgOpacity(e.target.value as NonNullable<CanvasNodePosition['bgOpacity']>);
            e.target.value = '';
          }}
          title="Aplicar estilo de fundo em lote"
          className="rounded-lg border border-zinc-800 bg-[#0F1115] px-1.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
        >
          <option value="">Fundo...</option>
          <option value="transparent">Sem fundo (0%)</option>
          <option value="subtle">Suave</option>
          <option value="tinted">Destaque / Médio</option>
          <option value="solid">Sólido</option>
        </select>
      )}

      {/* Borda em lote */}
      <select
        defaultValue=""
        onChange={(e) => {
          if (!e.target.value) return;
          handleBulkBorderStyle(e.target.value as NonNullable<CanvasNodePosition['borderStyle']>);
          e.target.value = '';
        }}
        title="Aplicar estilo de borda em lote"
        className="rounded-lg border border-zinc-800 bg-[#0F1115] px-1.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
      >
        <option value="">Borda...</option>
        <option value="solid">Sólida</option>
        <option value="dashed">Tracejada</option>
        <option value="dotted">Pontilhada</option>
        <option value="none">Sem borda</option>
      </select>

      {/* Traço À Mão */}
      {hasSketch && (
        <button
          type="button"
          onClick={handleBulkSketch}
          className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            allSketchActive
              ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
              : 'border-zinc-800 bg-[#0F1115] text-zinc-400 hover:text-zinc-100'
          }`}
          title="Ativar ou desativar efeito desenhado à mão em lote"
        >
          À Mão
        </button>
      )}

      <div className="h-4 w-px bg-zinc-800" />

      {/* Agrupar, Duplicar e Excluir */}
      {selectedGroupableNodes.length >= 2 && (
        <button
          type="button"
          onClick={onGroupSelected}
          className="flex items-center gap-1 rounded-lg bg-violet-500/15 px-2 py-1 text-[11px] font-semibold text-violet-300 transition hover:bg-violet-600 hover:text-white"
          title="Envolver todos os itens selecionados em um Grupo"
        >
          <Group className="h-3.5 w-3.5" /> Agrupar
        </button>
      )}

      <button
        type="button"
        onClick={() => duplicateCanvasNodes(allSelectedNodeIds)}
        className="rounded-lg p-1.5 text-indigo-400 transition hover:bg-zinc-800"
        title="Duplicar todos os itens selecionados"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={async () => {
          await deleteCanvasSelection(
            allSelectedNodeIds,
            selectedEdges.map((e) => e.id)
          );
          onAfterDelete(`${totalNodes} itens removidos do canvas`);
        }}
        className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-500/15"
        title="Excluir seleção (Delete)"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}