'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Columns2, Rows2, Trash2, Grid2x2 } from 'lucide-react';
import { computePartition, countCompartments } from '@/bento/geometry/compartments/partition';
import { TRAY_LIMITS, clamp } from '@/bento/features/tray/utilities/constraints';
import { useTrayStore } from '@/bento/stores/tray-store';
import { useEditorStore } from '@/bento/stores/editor-store';
import { useHistoryStore } from '@/bento/stores/history-store';
import type { ComputedDivider } from '@/bento/features/tray/types/tray';

const GRID_PRESETS: Array<{ label: string; rows: number; cols: number }> = [
  { label: '1×1', rows: 1, cols: 1 },
  { label: '1×2', rows: 1, cols: 2 },
  { label: '2×2', rows: 2, cols: 2 },
  { label: '2×3', rows: 2, cols: 3 },
  { label: '3×3', rows: 3, cols: 3 },
];

interface DragState {
  divider: ComputedDivider;
  startClientX: number;
  startClientY: number;
  scaleX: number;
  scaleY: number;
}

export function CompartmentEditor() {
  const dimensions = useTrayStore((s) => s.config.dimensions);
  const walls = useTrayStore((s) => s.config.walls);
  const layout = useTrayStore((s) => s.config.layout);
  const setGridPreset = useTrayStore((s) => s.setGridPreset);
  const splitCell = useTrayStore((s) => s.splitCell);
  const removeCell = useTrayStore((s) => s.removeCell);
  const setSplitRatio = useTrayStore((s) => s.setSplitRatio);

  const selectedCellId = useEditorStore((s) => s.selectedCellId);
  const hoveredCellId = useEditorStore((s) => s.hoveredCellId);
  const setSelectedCellId = useEditorStore((s) => s.setSelectedCellId);
  const setHoveredCellId = useEditorStore((s) => s.setHoveredCellId);

  const beginTransaction = useHistoryStore((s) => s.beginTransaction);
  const commitTransaction = useHistoryStore((s) => s.commitTransaction);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [activeSplitId, setActiveSplitId] = useState<string | null>(null);

  const innerWidth = Math.max(10, dimensions.width - 2 * walls.wallThickness);
  const innerDepth = Math.max(10, dimensions.depth - 2 * walls.wallThickness);

  const { compartments, dividers, hasUndersizedCompartment } = useMemo(
    () => computePartition(layout, innerWidth, innerDepth, walls.dividerThickness),
    [layout, innerWidth, innerDepth, walls.dividerThickness],
  );

  const totalCells = useMemo(() => countCompartments(layout), [layout]);

  const activeCell = useMemo(
    () => compartments.find((c) => c.id === selectedCellId) ?? compartments[0] ?? null,
    [compartments, selectedCellId],
  );

  const handleDividerPointerDown = (
    e: React.PointerEvent<SVGRectElement>,
    divider: ComputedDivider,
  ) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const transform = svg.getScreenCTM();
    if (!transform || !transform.a || !transform.d) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    beginTransaction(useTrayStore.getState().config);
    setActiveSplitId(divider.splitId);
    setDragState({
      divider,
      startClientX: e.clientX,
      startClientY: e.clientY,
      scaleX: 1 / transform.a,
      scaleY: 1 / transform.d,
    });
  };

  const handleDividerPointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!dragState) return;
    e.stopPropagation();
    const { divider, startClientX, startClientY, scaleX, scaleY } = dragState;

    if (divider.axis === 'vertical') {
      const usableWidth = Math.max(1, divider.parentWidth - walls.dividerThickness);
      const deltaMm = (e.clientX - startClientX) * scaleX;
      const initialFirst = usableWidth * divider.ratio;
      const rawFirst = initialFirst + deltaMm;
      const snappedFirst = Math.round(rawFirst * 2) / 2;
      const minSize = Math.min(TRAY_LIMITS.minCompartmentSize, usableWidth * 0.4);
      const clampedFirst = clamp(snappedFirst, minSize, usableWidth - minSize);
      setSplitRatio(divider.splitId, clampedFirst / usableWidth, false);
    } else {
      const usableDepth = Math.max(1, divider.parentDepth - walls.dividerThickness);
      // Note: SVG Y goes top-to-bottom, matching our inner Y layout
      const deltaMm = (e.clientY - startClientY) * scaleY;
      const initialFirst = usableDepth * divider.ratio;
      const rawFirst = initialFirst + deltaMm;
      const snappedFirst = Math.round(rawFirst * 2) / 2;
      const minSize = Math.min(TRAY_LIMITS.minCompartmentSize, usableDepth * 0.4);
      const clampedFirst = clamp(snappedFirst, minSize, usableDepth - minSize);
      setSplitRatio(divider.splitId, clampedFirst / usableDepth, false);
    }
  };

  const handleDividerPointerUp = (e: React.PointerEvent<SVGRectElement>) => {
    if (!dragState) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }
    commitTransaction();
    setDragState(null);
    setActiveSplitId(null);
  };

  const handleSplit = (axis: 'horizontal' | 'vertical') => {
    if (!activeCell) return;
    const newId = splitCell(activeCell.id, axis);
    if (newId) setSelectedCellId(activeCell.id);
  };

  const handleRemove = () => {
    if (!activeCell || totalCells <= 1) return;
    const fallbackId = removeCell(activeCell.id);
    if (fallbackId) setSelectedCellId(fallbackId);
  };

  // Compute SVG viewBox with a small padding so borders stay crisp
  const unit = Math.min(dimensions.width, dimensions.depth) / 100;
  const pad = 9 * unit;
  const vbWidth = dimensions.width + pad * 2;
  const vbHeight = dimensions.depth + pad * 2;

  return (
    <section aria-labelledby="layout-editor-heading" className="space-y-3">
      <div className="sr-only">
        <h2
          id="layout-editor-heading"
          className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] flex items-center gap-1.5"
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          Compartment Layout
        </h2>
        <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
          {totalCells} {totalCells === 1 ? 'cell' : 'cells'}
        </span>
      </div>

      {/* Interactive 2D Planar Editor */}
      <div className="compartment-stage">
        <svg
          ref={svgRef}
          viewBox={`${-pad} ${-pad} ${vbWidth} ${vbHeight}`}
          className="compartment-svg w-full select-none touch-none"
          role="group"
          aria-label="2D tray compartment layout editor"
        >
          <defs>
            <linearGradient id="grid-cavity" x2="0%" y2="100%">
              <stop stopColor="var(--line)" />
              <stop offset="12%" stopColor="#f2efe8" />
              <stop offset="38%" stopColor="var(--tint)" />
              <stop offset="100%" stopColor="#f2efe8" />
            </linearGradient>
            <linearGradient id="grid-cavity-side" x2="100%" y2="0%">
              <stop stopColor="var(--charcoal)" stopOpacity=".10" />
              <stop offset="12%" stopColor="var(--charcoal)" stopOpacity=".025" />
              <stop offset="36%" stopColor="var(--charcoal)" stopOpacity="0" />
              <stop offset="93%" stopColor="var(--charcoal)" stopOpacity="0" />
              <stop offset="100%" stopColor="var(--charcoal)" stopOpacity=".04" />
            </linearGradient>
          </defs>
          {/* Outer Tray Shell */}
          <rect
            x={0}
            y={0}
            width={dimensions.width}
            height={dimensions.depth}
            rx={2.5}
            fill="#ffffff"
            stroke="#ffffff"
            strokeWidth={14}
            vectorEffect="non-scaling-stroke"
            className="compartment-rim"
          />

          {/* Inner Cavity Background */}
          <rect
            x={walls.wallThickness}
            y={walls.wallThickness}
            width={innerWidth}
            height={innerDepth}
            fill="#ffffff"
          />

          {/* Compartment Cells */}
          {compartments.map((cell) => {
            const isSelected = activeCell?.id === cell.id;
            const isHovered = hoveredCellId === cell.id;
            const cx = walls.wallThickness + cell.x;
            const cy = walls.wallThickness + cell.y;
            const showLabel = cell.width >= 16 * unit && cell.depth >= 16 * unit;
            const radius = Math.min(2.15 * unit, cell.width / 4, cell.depth / 4);

            return (
              <g key={cell.id}>
                <rect
                  x={cx}
                  y={cy}
                  width={cell.width}
                  height={cell.depth}
                  rx={radius}
                  fill="url(#grid-cavity)"
                  stroke={
                    isSelected && totalCells > 1
                      ? 'var(--accent)'
                      : isHovered
                        ? '#a49a86'
                        : '#cdc3af'
                  }
                  strokeWidth={isSelected && totalCells > 1 ? 1.5 : 1}
                  vectorEffect="non-scaling-stroke"
                  className="cursor-pointer transition-colors"
                  onPointerEnter={() => {
                    if (!dragState) setHoveredCellId(cell.id);
                  }}
                  onPointerLeave={() => {
                    if (!dragState) setHoveredCellId(null);
                  }}
                  onClick={() => {
                    if (!dragState) setSelectedCellId(cell.id);
                  }}
                />
                <rect
                  x={cx}
                  y={cy}
                  width={cell.width}
                  height={cell.depth}
                  rx={radius}
                  fill="url(#grid-cavity-side)"
                  pointerEvents="none"
                />
                {showLabel && !isSelected && (
                  <g
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={2.3 * unit}
                    fill="var(--muted)"
                    fontFamily="var(--font-mono)"
                    fontWeight="500"
                    pointerEvents="none"
                  >
                    <text x={cx + cell.width / 2} y={cy + 3 * unit}>
                      {cell.width.toFixed(1)} mm
                    </text>
                    <text
                      transform={`translate(${cx + 3 * unit} ${cy + cell.depth / 2}) rotate(-90)`}
                    >
                      {cell.depth.toFixed(1)} mm
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Draggable Physical Divider Handles */}
          {dividers.map((div) => {
            const isDragging = activeSplitId === div.splitId;
            const dx = walls.wallThickness + div.x;
            const dy = walls.wallThickness + div.y;
            // Expand hit area slightly for touch-friendly dragging
            const hitPad = 2.5;
            const hitX = div.axis === 'vertical' ? dx - hitPad : dx;
            const hitY = div.axis === 'horizontal' ? dy - hitPad : dy;
            const hitW = div.axis === 'vertical' ? div.width + hitPad * 2 : div.width;
            const hitH = div.axis === 'horizontal' ? div.depth + hitPad * 2 : div.depth;

            return (
              <g key={div.splitId}>
                <rect
                  x={dx}
                  y={dy}
                  width={div.width}
                  height={div.depth}
                  fill={isDragging ? 'var(--accent-on-dark)' : '#ffffff'}
                  pointerEvents="none"
                />
                <rect
                  x={hitX}
                  y={hitY}
                  width={hitW}
                  height={hitH}
                  fill="transparent"
                  className={div.axis === 'vertical' ? 'cursor-col-resize' : 'cursor-row-resize'}
                  onPointerDown={(e) => handleDividerPointerDown(e, div)}
                  onPointerMove={handleDividerPointerMove}
                  onPointerUp={handleDividerPointerUp}
                  onPointerCancel={handleDividerPointerUp}
                />
              </g>
            );
          })}
          {activeCell &&
            (() => {
              const x = walls.wallThickness + activeCell.x;
              const y = walls.wallThickness + activeCell.y;
              const right = x + activeCell.width;
              const bottom = y + activeCell.depth;
              const midX = (x + right) / 2;
              const midY = (y + bottom) / 2;
              const btnRadius = 3.8 * unit;
              const plusArm = 1.45 * unit;
              const splitButtons = [
                { axis: 'vertical', x: midX, y: bottom },
                { axis: 'horizontal', x: right, y: midY },
              ] as const;
              const onActivate = (fn: () => void) => (e: React.KeyboardEvent<SVGGElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fn();
                }
              };
              return (
                <g>
                  <g
                    fill="#fff"
                    fontSize={2.65 * unit}
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                    textAnchor="middle"
                    dominantBaseline="central"
                    pointerEvents="none"
                  >
                    {[
                      { x: midX, y, angle: 0, value: activeCell.width },
                      { x, y: midY, angle: -90, value: activeCell.depth },
                    ].map((measurement) => (
                      <g
                        key={measurement.angle}
                        transform={`translate(${measurement.x} ${measurement.y}) rotate(${measurement.angle})`}
                      >
                        <rect
                          x={-9 * unit}
                          y={-2.6 * unit}
                          width={18 * unit}
                          height={5.2 * unit}
                          rx={2.6 * unit}
                          fill="var(--charcoal)"
                        />
                        <text>{measurement.value.toFixed(1)} mm</text>
                      </g>
                    ))}
                  </g>
                  {splitButtons.map((button) => (
                    <g
                      key={button.axis}
                      role="button"
                      tabIndex={0}
                      className="grid-svg-split"
                      aria-label={`Split selected compartment ${button.axis === 'vertical' ? 'vertically' : 'horizontally'}`}
                      transform={`translate(${button.x} ${button.y})`}
                      onClick={() => handleSplit(button.axis)}
                      onKeyDown={onActivate(() => handleSplit(button.axis))}
                    >
                      <circle
                        r={btnRadius}
                        className="grid-svg-split-bg"
                        stroke="#ffffff"
                        strokeWidth={0.9 * unit}
                      />
                      <line
                        x1={-plusArm}
                        y1={0}
                        x2={plusArm}
                        y2={0}
                        stroke="#ffffff"
                        strokeWidth={0.75 * unit}
                        strokeLinecap="round"
                      />
                      <line
                        x1={0}
                        y1={-plusArm}
                        x2={0}
                        y2={plusArm}
                        stroke="#ffffff"
                        strokeWidth={0.75 * unit}
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                  {totalCells > 1 && (
                    <g
                      role="button"
                      tabIndex={0}
                      className="grid-svg-remove"
                      aria-label="Merge selected compartment"
                      transform={`translate(${midX} ${midY})`}
                      onClick={handleRemove}
                      onKeyDown={onActivate(handleRemove)}
                    >
                      <circle
                        r={btnRadius}
                        className="grid-svg-remove-bg"
                        stroke="#cdc3af"
                        strokeWidth={0.5 * unit}
                      />
                      <g
                        transform={`scale(${0.155 * unit}) translate(-12 -12)`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 6h18" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </g>
                    </g>
                  )}
                </g>
              );
            })()}
        </svg>
      </div>

      <div className="grid-editor-footer">
        <button
          className="reset-grid"
          onClick={() => {
            setGridPreset(1, 1);
            setSelectedCellId('cell-0-0');
          }}
        >
          Reset Grid
        </button>
        <details className="grid-edit-options">
          <summary>Layout options</summary>
          <div className="grid-options-panel">
            <div className="grid-presets" aria-label="Grid presets">
              {GRID_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setGridPreset(preset.rows, preset.cols);
                    setSelectedCellId('cell-0-0');
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Contextual Cell Actions */}
            <div className="grid-panel-actions">
              <button
                type="button"
                onClick={() => handleSplit('vertical')}
                disabled={!activeCell}
                className="cad-btn-secondary"
              >
                <Columns2 aria-hidden="true" />
                <span>Split V</span>
              </button>
              <button
                type="button"
                onClick={() => handleSplit('horizontal')}
                disabled={!activeCell}
                className="cad-btn-secondary"
              >
                <Rows2 aria-hidden="true" />
                <span>Split H</span>
              </button>
              <button
                type="button"
                onClick={handleRemove}
                disabled={!activeCell || totalCells <= 1}
                title="Merge / Remove selected compartment"
                aria-label="Remove compartment"
                className="cad-btn-danger-icon"
              >
                <Trash2 aria-hidden="true" />
              </button>
            </div>
          </div>
        </details>
      </div>

      {hasUndersizedCompartment && (
        <p className="grid-warning">
          One or more compartments are smaller than {TRAY_LIMITS.minCompartmentSize}mm. Consider
          fewer splits or larger dimensions.
        </p>
      )}
    </section>
  );
}
