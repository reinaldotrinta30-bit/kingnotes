'use client';

import React, { memo } from 'react';
import { useViewport } from '@xyflow/react';
import { useUiStore } from '@/domains/ui/store/useUiStore';
import { SmartGuidesResult } from '../utils/smartGuides';

interface SmartGuidesOverlayProps {
  guides: SmartGuidesResult | null;
}

export const SmartGuidesOverlay = memo(function SmartGuidesOverlay({
  guides,
}: SmartGuidesOverlayProps) {
  const { x: vx, y: vy, zoom } = useViewport();
  const theme = useUiStore((s) => s.theme);

  if (!guides || (guides.alignments.length === 0 && guides.spacings.length === 0)) {
    return null;
  }

  const isPaper = theme === 'paper';
  const toScreenX = (fx: number) => fx * zoom + vx;
  const toScreenY = (fy: number) => fy * zoom + vy;

  const centerStroke = isPaper ? 'rgba(124, 58, 237, 0.58)' : 'rgba(167, 139, 250, 0.68)';
  const edgeStroke = isPaper ? 'rgba(124, 58, 237, 0.44)' : 'rgba(167, 139, 250, 0.50)';
  const spacingStroke = isPaper ? 'rgba(2, 132, 199, 0.55)' : 'rgba(56, 189, 248, 0.62)';
  const pillBg = isPaper ? 'rgba(255, 255, 255, 0.90)' : 'rgba(15, 17, 21, 0.88)';
  const pillText = isPaper ? '#0369a1' : '#7dd3fc';

  return (
    <svg
      className="pointer-events-none absolute inset-0 z-[4] h-full w-full overflow-hidden"
      aria-hidden="true"
    >
      {/* Linhas sutis de alinhamento (Centro = contínua fina • Borda = tracejada delicada) */}
      {guides.alignments.map((line, idx) => {
        const stroke = line.kind === 'center' ? centerStroke : edgeStroke;
        const dash = line.kind === 'center' ? undefined : '4 4';

        if (line.orientation === 'vertical') {
          const sx = Math.round(toScreenX(line.pos)) + 0.5;
          const sy1 = Math.round(toScreenY(line.start));
          const sy2 = Math.round(toScreenY(line.end));
          return (
            <g key={`al-v-${idx}`}>
              <line
                x1={sx}
                y1={sy1}
                x2={sx}
                y2={sy2}
                stroke={stroke}
                strokeWidth={1}
                strokeDasharray={dash}
              />
              {line.anchors.map((pt, aIdx) => (
                <circle
                  key={`av-${idx}-${aIdx}`}
                  cx={sx}
                  cy={Math.round(toScreenY(pt.y))}
                  r={2.2}
                  fill={centerStroke}
                />
              ))}
            </g>
          );
        }

        const sy = Math.round(toScreenY(line.pos)) + 0.5;
        const sx1 = Math.round(toScreenX(line.start));
        const sx2 = Math.round(toScreenX(line.end));
        return (
          <g key={`al-h-${idx}`}>
            <line
              x1={sx1}
              y1={sy}
              x2={sx2}
              y2={sy}
              stroke={stroke}
              strokeWidth={1}
              strokeDasharray={dash}
            />
            {line.anchors.map((pt, aIdx) => (
              <circle
                key={`ah-${idx}-${aIdx}`}
                cx={Math.round(toScreenX(pt.x))}
                cy={sy}
                r={2.2}
                fill={centerStroke}
              />
            ))}
          </g>
        );
      })}

      {/* Guias sutis de espaçamento igual */}
      {guides.spacings.map((seg, idx) => {
        if (seg.orientation === 'vertical') {
          const sx = Math.round(toScreenX(seg.crossPos)) + 0.5;
          const sy1 = Math.round(toScreenY(seg.from));
          const sy2 = Math.round(toScreenY(seg.to));
          const screenLen = Math.abs(sy2 - sy1);
          const midY = Math.round((sy1 + sy2) / 2);

          return (
            <g key={`sp-v-${idx}`}>
              <line x1={sx} y1={sy1} x2={sx} y2={sy2} stroke={spacingStroke} strokeWidth={1} />
              <line x1={sx - 4} y1={sy1} x2={sx + 4} y2={sy1} stroke={spacingStroke} strokeWidth={1} />
              <line x1={sx - 4} y1={sy2} x2={sx + 4} y2={sy2} stroke={spacingStroke} strokeWidth={1} />
              {screenLen >= 22 && (
                <g transform={`translate(${sx}, ${midY})`}>
                  <rect
                    x={-15}
                    y={-8}
                    width={30}
                    height={16}
                    rx={5}
                    fill={pillBg}
                    stroke={spacingStroke}
                    strokeWidth={0.8}
                  />
                  <text
                    x={0}
                    y={3.2}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="ui-monospace, monospace"
                    fontWeight={600}
                    fill={pillText}
                  >
                    {seg.gap}
                  </text>
                </g>
              )}
            </g>
          );
        }

        const sy = Math.round(toScreenY(seg.crossPos)) + 0.5;
        const sx1 = Math.round(toScreenX(seg.from));
        const sx2 = Math.round(toScreenX(seg.to));
        const screenLen = Math.abs(sx2 - sx1);
        const midX = Math.round((sx1 + sx2) / 2);

        return (
          <g key={`sp-h-${idx}`}>
            <line x1={sx1} y1={sy} x2={sx2} y2={sy} stroke={spacingStroke} strokeWidth={1} />
            <line x1={sx1} y1={sy - 4} x2={sx1} y2={sy + 4} stroke={spacingStroke} strokeWidth={1} />
            <line x1={sx2} y1={sy - 4} x2={sx2} y2={sy + 4} stroke={spacingStroke} strokeWidth={1} />
            {screenLen >= 30 && (
              <g transform={`translate(${midX}, ${sy})`}>
                <rect
                  x={-15}
                  y={-8}
                  width={30}
                  height={16}
                  rx={5}
                  fill={pillBg}
                  stroke={spacingStroke}
                  strokeWidth={0.8}
                />
                <text
                  x={0}
                  y={3.2}
                  textAnchor="middle"
                  fontSize={9}
                  fontFamily="ui-monospace, monospace"
                  fontWeight={600}
                  fill={pillText}
                >
                  {seg.gap}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
});