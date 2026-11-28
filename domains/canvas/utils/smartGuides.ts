import { Node } from '@xyflow/react';

export interface AlignmentGuideLine {
  orientation: 'vertical' | 'horizontal';
  pos: number;
  start: number;
  end: number;
  kind: 'center' | 'edge';
  anchors: Array<{ x: number; y: number }>;
}

export interface SpacingGuideSegment {
  orientation: 'vertical' | 'horizontal';
  crossPos: number;
  from: number;
  to: number;
  gap: number;
}

export interface AxisSnapLock {
  mode: 'alignment' | 'spacing';
  dragAnchor: 'min' | 'center' | 'max';
  targetPos: number;
  kind: 'center' | 'edge';
  targetId: string;
  spacingSegments?: SpacingGuideSegment[];
}

export interface SmartGuidesLockState {
  x: AxisSnapLock | null;
  y: AxisSnapLock | null;
}

export interface SmartGuidesResult {
  snapDx: number;
  snapDy: number;
  alignments: AlignmentGuideLine[];
  spacings: SpacingGuideSegment[];
  nextLock: SmartGuidesLockState;
}

interface NodeBox {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

const IGNORED_TYPES = new Set([
  'panoramaSection',
  'hierarchyFolder',
  'hierarchySlide',
]);

export function getFlowNodeBox(
  node: Node,
  overridePos?: { x: number; y: number }
): NodeBox {
  const x = overridePos ? overridePos.x : node.position.x;
  const y = overridePos ? overridePos.y : node.position.y;
  const width =
    node.measured?.width ??
    (typeof node.style?.width === 'number' && node.style.width > 0 ? node.style.width : 220);
  const height =
    node.measured?.height ??
    (typeof node.style?.height === 'number' && node.style.height > 0 ? node.style.height : 80);

  return {
    id: node.id,
    left: x,
    right: x + width,
    top: y,
    bottom: y + height,
    cx: x + width / 2,
    cy: y + height / 2,
    width,
    height,
  };
}

function unionBoxes(boxes: NodeBox[]): NodeBox {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (const b of boxes) {
    left = Math.min(left, b.left);
    top = Math.min(top, b.top);
    right = Math.max(right, b.right);
    bottom = Math.max(bottom, b.bottom);
  }

  return {
    id: '__drag_union__',
    left,
    top,
    right,
    bottom,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
    width: right - left,
    height: bottom - top,
  };
}

function getBoxAnchorValue(
  box: NodeBox,
  axis: 'x' | 'y',
  anchor: 'min' | 'center' | 'max'
): number {
  if (axis === 'x') {
    return anchor === 'min' ? box.left : anchor === 'center' ? box.cx : box.right;
  }
  return anchor === 'min' ? box.top : anchor === 'center' ? box.cy : box.bottom;
}

interface AxisSnapCandidate {
  delta: number;
  absDelta: number;
  score: number;
  pos: number;
  dragAnchor: 'min' | 'center' | 'max';
  kind: 'center' | 'edge';
  target: NodeBox;
}

interface SpacingSnapCandidate {
  delta: number;
  absDelta: number;
  targetPos: number;
  targetId: string;
  segments: SpacingGuideSegment[];
}

function findVerticalSpacingSnap(
  dragBox: NodeBox,
  candidates: NodeBox[],
  threshold: number
): SpacingSnapCandidate | null {
  // Exige sobreposição horizontal real para não misturar colunas vizinhas
  const overlapping = candidates
    .filter((c) => Math.min(c.right, dragBox.right) - Math.max(c.left, dragBox.left) > 12)
    .sort((a, b) => a.top - b.top);

  if (overlapping.length < 2) return null;

  const above = overlapping.filter((c) => c.bottom <= dragBox.top + threshold);
  const below = overlapping.filter((c) => c.top >= dragBox.bottom - threshold);

  let best: SpacingSnapCandidate | null = null;
  const consider = (cand: SpacingSnapCandidate) => {
    if (!best || cand.absDelta < best.absDelta) best = cand;
  };

  if (above.length >= 2) {
    const prev1 = above[above.length - 1];
    const prev2 = above[above.length - 2];
    const refGap = prev1.top - prev2.bottom;
    if (refGap > 8 && refGap < 480) {
      const currentGap = dragBox.top - prev1.bottom;
      const delta = refGap - currentGap;
      if (Math.abs(delta) <= threshold) {
        const snappedTop = dragBox.top + delta;
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedTop,
          targetId: prev1.id,
          segments: [
            {
              orientation: 'vertical',
              crossPos: Math.round((prev1.cx + prev2.cx) / 2),
              from: prev2.bottom,
              to: prev1.top,
              gap: Math.round(refGap),
            },
            {
              orientation: 'vertical',
              crossPos: Math.round((dragBox.cx + prev1.cx) / 2),
              from: prev1.bottom,
              to: snappedTop,
              gap: Math.round(refGap),
            },
          ],
        });
      }
    }
  }

  if (below.length >= 2) {
    const next1 = below[0];
    const next2 = below[1];
    const refGap = next2.top - next1.bottom;
    if (refGap > 8 && refGap < 480) {
      const currentGap = next1.top - dragBox.bottom;
      const delta = currentGap - refGap;
      if (Math.abs(delta) <= threshold) {
        const snappedTop = dragBox.top + delta;
        const snappedBottom = snappedTop + dragBox.height;
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedTop,
          targetId: next1.id,
          segments: [
            {
              orientation: 'vertical',
              crossPos: Math.round((dragBox.cx + next1.cx) / 2),
              from: snappedBottom,
              to: next1.top,
              gap: Math.round(refGap),
            },
            {
              orientation: 'vertical',
              crossPos: Math.round((next1.cx + next2.cx) / 2),
              from: next1.bottom,
              to: next2.top,
              gap: Math.round(refGap),
            },
          ],
        });
      }
    }
  }

  if (above.length >= 1 && below.length >= 1) {
    const prev1 = above[above.length - 1];
    const next1 = below[0];
    const freeSpace = next1.top - prev1.bottom - dragBox.height;
    if (freeSpace > 16 && freeSpace < 960) {
      const halfGap = freeSpace / 2;
      const idealTop = prev1.bottom + halfGap;
      const delta = idealTop - dragBox.top;
      if (Math.abs(delta) <= threshold) {
        const snappedTop = dragBox.top + delta;
        const snappedBottom = snappedTop + dragBox.height;
        const crossX = Math.round(dragBox.cx);
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedTop,
          targetId: prev1.id,
          segments: [
            {
              orientation: 'vertical',
              crossPos: crossX,
              from: prev1.bottom,
              to: snappedTop,
              gap: Math.round(halfGap),
            },
            {
              orientation: 'vertical',
              crossPos: crossX,
              from: snappedBottom,
              to: next1.top,
              gap: Math.round(halfGap),
            },
          ],
        });
      }
    }
  }

  return best;
}

function findHorizontalSpacingSnap(
  dragBox: NodeBox,
  candidates: NodeBox[],
  threshold: number
): SpacingSnapCandidate | null {
  // Exige sobreposição vertical real para não misturar linhas vizinhas
  const overlapping = candidates
    .filter((c) => Math.min(c.bottom, dragBox.bottom) - Math.max(c.top, dragBox.top) > 12)
    .sort((a, b) => a.left - b.left);

  if (overlapping.length < 2) return null;

  const leftSide = overlapping.filter((c) => c.right <= dragBox.left + threshold);
  const rightSide = overlapping.filter((c) => c.left >= dragBox.right - threshold);

  let best: SpacingSnapCandidate | null = null;
  const consider = (cand: SpacingSnapCandidate) => {
    if (!best || cand.absDelta < best.absDelta) best = cand;
  };

  if (leftSide.length >= 2) {
    const prev1 = leftSide[leftSide.length - 1];
    const prev2 = leftSide[leftSide.length - 2];
    const refGap = prev1.left - prev2.right;
    if (refGap > 8 && refGap < 480) {
      const currentGap = dragBox.left - prev1.right;
      const delta = refGap - currentGap;
      if (Math.abs(delta) <= threshold) {
        const snappedLeft = dragBox.left + delta;
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedLeft,
          targetId: prev1.id,
          segments: [
            {
              orientation: 'horizontal',
              crossPos: Math.round((prev1.cy + prev2.cy) / 2),
              from: prev2.right,
              to: prev1.left,
              gap: Math.round(refGap),
            },
            {
              orientation: 'horizontal',
              crossPos: Math.round((dragBox.cy + prev1.cy) / 2),
              from: prev1.right,
              to: snappedLeft,
              gap: Math.round(refGap),
            },
          ],
        });
      }
    }
  }

  if (rightSide.length >= 2) {
    const next1 = rightSide[0];
    const next2 = rightSide[1];
    const refGap = next2.left - next1.right;
    if (refGap > 8 && refGap < 480) {
      const currentGap = next1.left - dragBox.right;
      const delta = currentGap - refGap;
      if (Math.abs(delta) <= threshold) {
        const snappedLeft = dragBox.left + delta;
        const snappedRight = snappedLeft + dragBox.width;
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedLeft,
          targetId: next1.id,
          segments: [
            {
              orientation: 'horizontal',
              crossPos: Math.round((dragBox.cy + next1.cy) / 2),
              from: snappedRight,
              to: next1.left,
              gap: Math.round(refGap),
            },
            {
              orientation: 'horizontal',
              crossPos: Math.round((next1.cy + next2.cy) / 2),
              from: next1.right,
              to: next2.left,
              gap: Math.round(refGap),
            },
          ],
        });
      }
    }
  }

  if (leftSide.length >= 1 && rightSide.length >= 1) {
    const prev1 = leftSide[leftSide.length - 1];
    const next1 = rightSide[0];
    const freeSpace = next1.left - prev1.right - dragBox.width;
    if (freeSpace > 16 && freeSpace < 960) {
      const halfGap = freeSpace / 2;
      const idealLeft = prev1.right + halfGap;
      const delta = idealLeft - dragBox.left;
      if (Math.abs(delta) <= threshold) {
        const snappedLeft = dragBox.left + delta;
        const snappedRight = snappedLeft + dragBox.width;
        const crossY = Math.round(dragBox.cy);
        consider({
          delta,
          absDelta: Math.abs(delta),
          targetPos: snappedLeft,
          targetId: prev1.id,
          segments: [
            {
              orientation: 'horizontal',
              crossPos: crossY,
              from: prev1.right,
              to: snappedLeft,
              gap: Math.round(halfGap),
            },
            {
              orientation: 'horizontal',
              crossPos: crossY,
              from: snappedRight,
              to: next1.left,
              gap: Math.round(halfGap),
            },
          ],
        });
      }
    }
  }

  return best;
}

/**
 * Calcula guias magnéticas com trava de histerese por eixo:
 * - Entra no ímã com ~5px na tela (preciso)
 * - Permanece travado na mesma guia até puxar ~11px (elimina tremor entre múltiplos itens)
 */
export function computeSmartGuides(params: {
  allNodes: Node[];
  draggingPositions: Map<string, { x: number; y: number }>;
  zoom: number;
  previousLock?: SmartGuidesLockState;
}): SmartGuidesResult {
  const { allNodes, draggingPositions, zoom, previousLock } = params;
  const emptyLock: SmartGuidesLockState = { x: null, y: null };

  if (draggingPositions.size === 0) {
    return { snapDx: 0, snapDy: 0, alignments: [], spacings: [], nextLock: emptyLock };
  }

  const draggingNodes: Node[] = [];
  const draggedBoxes: NodeBox[] = [];
  let draggingOnlyGroups = true;

  for (const n of allNodes) {
    const pos = draggingPositions.get(n.id);
    if (!pos) continue;
    draggingNodes.push(n);
    draggedBoxes.push(getFlowNodeBox(n, pos));
    if (n.type !== 'canvasGroup') draggingOnlyGroups = false;
  }

  if (draggedBoxes.length === 0) {
    return { snapDx: 0, snapDy: 0, alignments: [], spacings: [], nextLock: emptyLock };
  }

  const dragBox = draggedBoxes.length === 1 ? draggedBoxes[0] : unionBoxes(draggedBoxes);

  const draggedGroupBoxes = draggingNodes
    .filter((n) => n.type === 'canvasGroup')
    .map((n) => getFlowNodeBox(n, draggingPositions.get(n.id)));

  // Histerese proporcional ao zoom: entra com ~5px, solta apenas após ~11px
  const safeZoom = Math.max(0.35, zoom);
  const enterThreshold = Math.max(3.5, Math.min(8.5, 5 / safeZoom));
  const releaseThreshold = Math.max(7.5, Math.min(17, 11 / safeZoom));
  const maxReach = 780;

  const candidates: NodeBox[] = [];
  const candidateById = new Map<string, NodeBox>();

  for (const n of allNodes) {
    if (n.hidden || draggingPositions.has(n.id)) continue;
    if (n.type && IGNORED_TYPES.has(n.type)) continue;
    if (!draggingOnlyGroups && n.type === 'canvasGroup') continue;

    const box = getFlowNodeBox(n);

    if (draggedGroupBoxes.length > 0) {
      const insideDraggedGroup = draggedGroupBoxes.some(
        (gb) => box.cx >= gb.left && box.cx <= gb.right && box.cy >= gb.top && box.cy <= gb.bottom
      );
      if (insideDraggedGroup) continue;
    }

    if (Math.abs(box.cx - dragBox.cx) > maxReach || Math.abs(box.cy - dragBox.cy) > maxReach) {
      continue;
    }

    candidates.push(box);
    candidateById.set(box.id, box);
  }

  if (candidates.length === 0) {
    return { snapDx: 0, snapDy: 0, alignments: [], spacings: [], nextLock: emptyLock };
  }

  // 1) Tenta manter as travas ativas de X e Y (impede troca frenética de alvo a cada pixel)
  let nextLockX: AxisSnapLock | null = null;
  let snapDx = 0;

  if (previousLock?.x && candidateById.has(previousLock.x.targetId)) {
    const currentVal = getBoxAnchorValue(dragBox, 'x', previousLock.x.dragAnchor);
    const delta = previousLock.x.targetPos - currentVal;
    if (Math.abs(delta) <= releaseThreshold) {
      nextLockX = previousLock.x;
      snapDx = delta;
    }
  }

  let nextLockY: AxisSnapLock | null = null;
  let snapDy = 0;

  if (previousLock?.y && candidateById.has(previousLock.y.targetId)) {
    const currentVal = getBoxAnchorValue(dragBox, 'y', previousLock.y.dragAnchor);
    const delta = previousLock.y.targetPos - currentVal;
    if (Math.abs(delta) <= releaseThreshold) {
      nextLockY = previousLock.y;
      snapDy = delta;
    }
  }

  // 2) Se algum eixo não estiver travado, busca o melhor único alvo dentro do enterThreshold
  if (!nextLockX || !nextLockY) {
    let bestX: AxisSnapCandidate | null = null;
    let bestY: AxisSnapCandidate | null = null;

    for (const c of candidates) {
      const dist = Math.hypot(c.cx - dragBox.cx, c.cy - dragBox.cy);
      const distPenalty = dist / 420;

      if (!nextLockX) {
        // Apenas Centro-Centro e Mesma Borda (Esquerda-Esquerda / Direita-Direita)
        const xChecks: Array<{
          dragAnchor: 'min' | 'center' | 'max';
          dVal: number;
          cVal: number;
          kind: 'center' | 'edge';
        }> = [
          { dragAnchor: 'center', dVal: dragBox.cx, cVal: c.cx, kind: 'center' },
          { dragAnchor: 'min', dVal: dragBox.left, cVal: c.left, kind: 'edge' },
          { dragAnchor: 'max', dVal: dragBox.right, cVal: c.right, kind: 'edge' },
        ];

        for (const chk of xChecks) {
          const delta = chk.cVal - chk.dVal;
          const absDelta = Math.abs(delta);
          if (absDelta <= enterThreshold) {
            const score = absDelta + (chk.kind === 'edge' ? 1.3 : 0) + distPenalty;
            if (!bestX || score < bestX.score) {
              bestX = {
                delta,
                absDelta,
                score,
                pos: chk.cVal,
                dragAnchor: chk.dragAnchor,
                kind: chk.kind,
                target: c,
              };
            }
          }
        }
      }

      if (!nextLockY) {
        // Apenas Centro-Centro e Mesma Borda (Topo-Topo / Base-Base)
        const yChecks: Array<{
          dragAnchor: 'min' | 'center' | 'max';
          dVal: number;
          cVal: number;
          kind: 'center' | 'edge';
        }> = [
          { dragAnchor: 'center', dVal: dragBox.cy, cVal: c.cy, kind: 'center' },
          { dragAnchor: 'min', dVal: dragBox.top, cVal: c.top, kind: 'edge' },
          { dragAnchor: 'max', dVal: dragBox.bottom, cVal: c.bottom, kind: 'edge' },
        ];

        for (const chk of yChecks) {
          const delta = chk.cVal - chk.dVal;
          const absDelta = Math.abs(delta);
          if (absDelta <= enterThreshold) {
            const score = absDelta + (chk.kind === 'edge' ? 1.3 : 0) + distPenalty;
            if (!bestY || score < bestY.score) {
              bestY = {
                delta,
                absDelta,
                score,
                pos: chk.cVal,
                dragAnchor: chk.dragAnchor,
                kind: chk.kind,
                target: c,
              };
            }
          }
        }
      }
    }

    if (!nextLockX) {
      const spaceX = findHorizontalSpacingSnap(dragBox, candidates, enterThreshold);
      if (bestX && (!spaceX || bestX.absDelta <= spaceX.absDelta + 1.2)) {
        snapDx = bestX.delta;
        nextLockX = {
          mode: 'alignment',
          dragAnchor: bestX.dragAnchor,
          targetPos: bestX.pos,
          kind: bestX.kind,
          targetId: bestX.target.id,
        };
      } else if (spaceX) {
        snapDx = spaceX.delta;
        nextLockX = {
          mode: 'spacing',
          dragAnchor: 'min',
          targetPos: spaceX.targetPos,
          kind: 'edge',
          targetId: spaceX.targetId,
          spacingSegments: spaceX.segments,
        };
      }
    }

    if (!nextLockY) {
      const spaceY = findVerticalSpacingSnap(dragBox, candidates, enterThreshold);
      if (bestY && (!spaceY || bestY.absDelta <= spaceY.absDelta + 1.2)) {
        snapDy = bestY.delta;
        nextLockY = {
          mode: 'alignment',
          dragAnchor: bestY.dragAnchor,
          targetPos: bestY.pos,
          kind: bestY.kind,
          targetId: bestY.target.id,
        };
      } else if (spaceY) {
        snapDy = spaceY.delta;
        nextLockY = {
          mode: 'spacing',
          dragAnchor: 'min',
          targetPos: spaceY.targetPos,
          kind: 'edge',
          targetId: spaceY.targetId,
          spacingSegments: spaceY.segments,
        };
      }
    }
  }

  // 3) Monta apenas as linhas limpas das travas ativas (no máximo 1 vertical e 1 horizontal)
  const snappedDrag: NodeBox = {
    ...dragBox,
    left: dragBox.left + snapDx,
    right: dragBox.right + snapDx,
    top: dragBox.top + snapDy,
    bottom: dragBox.bottom + snapDy,
    cx: dragBox.cx + snapDx,
    cy: dragBox.cy + snapDy,
  };

  const alignments: AlignmentGuideLine[] = [];
  const spacings: SpacingGuideSegment[] = [];

  if (nextLockX) {
    if (nextLockX.mode === 'alignment') {
      const target = candidateById.get(nextLockX.targetId);
      if (target) {
        alignments.push({
          orientation: 'vertical',
          pos: nextLockX.targetPos,
          start: Math.min(snappedDrag.top, target.top) - 16,
          end: Math.max(snappedDrag.bottom, target.bottom) + 16,
          kind: nextLockX.kind,
          anchors: [
            { x: nextLockX.targetPos, y: snappedDrag.cy },
            { x: nextLockX.targetPos, y: target.cy },
          ],
        });
      }
    } else if (nextLockX.spacingSegments) {
      spacings.push(...nextLockX.spacingSegments);
    }
  }

  if (nextLockY) {
    if (nextLockY.mode === 'alignment') {
      const target = candidateById.get(nextLockY.targetId);
      if (target) {
        alignments.push({
          orientation: 'horizontal',
          pos: nextLockY.targetPos,
          start: Math.min(snappedDrag.left, target.left) - 16,
          end: Math.max(snappedDrag.right, target.right) + 16,
          kind: nextLockY.kind,
          anchors: [
            { x: snappedDrag.cx, y: nextLockY.targetPos },
            { x: target.cx, y: nextLockY.targetPos },
          ],
        });
      }
    } else if (nextLockY.spacingSegments) {
      spacings.push(...nextLockY.spacingSegments);
    }
  }

  return {
    snapDx: Math.round(snapDx * 10) / 10,
    snapDy: Math.round(snapDy * 10) / 10,
    alignments,
    spacings,
    nextLock: { x: nextLockX, y: nextLockY },
  };
}