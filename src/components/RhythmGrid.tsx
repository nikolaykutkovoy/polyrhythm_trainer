import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { TRACK_LABELS } from '../lib/types';
import type { LayerTimeline, TimelineModel } from '../lib/types';

interface RhythmGridProps {
  timeline: TimelineModel | null;
  playheadStepFloat: number;
}

interface GridMetrics {
  labelWidth: number;
  laneHeight: number;
  stepWidth: number;
  width: number;
  height: number;
  subdivisionOffset: number;
}

const COLORS = {
  layers: ['#1f9c9c', '#d36b3b', '#3e7cb1', '#c08a1f', '#c65353'],
  subdivision: '#6e7788',
  panel: '#f8fbfd',
  panelAlt: '#eff4f7',
  line: '#d7e0e6',
  pulse: '#b0bec7',
  playhead: '#0e1116',
};

function getLayerColor(index: number): string {
  return COLORS.layers[index % COLORS.layers.length];
}

function getGridMetrics(timeline: TimelineModel, containerWidth: number): GridMetrics {
  const labelWidth = containerWidth > 0 && containerWidth < 720 ? 112 : 140;
  const laneHeight = 112;
  const naturalStepWidth =
    timeline.totalSteps <= 24
      ? 34
      : timeline.totalSteps <= 48
        ? 24
        : timeline.totalSteps <= 96
          ? 18
          : 14;
  const minimumStepWidth =
    timeline.totalSteps <= 24
      ? 28
      : timeline.totalSteps <= 48
        ? 18
        : timeline.totalSteps <= 96
          ? 12
          : 9;
  const availableTimelineWidth = Math.max(containerWidth - labelWidth - 28, 320);
  const stepWidth =
    containerWidth > 0
      ? Math.max(minimumStepWidth, availableTimelineWidth / Math.max(timeline.totalSteps, 1))
      : naturalStepWidth;
  const width = labelWidth + timeline.totalSteps * stepWidth + 28;
  const height = laneHeight * (timeline.layers.length + 1) + 76;
  const subdivisionOffset = 44 + timeline.layers.length * laneHeight;

  return {
    labelWidth,
    laneHeight,
    stepWidth,
    width,
    height,
    subdivisionOffset,
  };
}

function renderLayer(
  layer: LayerTimeline,
  index: number,
  totalSteps: number,
  metrics: GridMetrics,
  color: string,
  complexMode: boolean,
) {
  const y = 44 + index * metrics.laneHeight;
  const laneTop = y + 12;
  const laneBodyHeight = metrics.laneHeight - 24;
  const markerY = laneTop + laneBodyHeight * 0.4;
  const barStepSet = new Set(layer.barSteps);

  return (
    <g key={layer.id}>
      {Array.from({ length: layer.measureCount }, (_, measureIndex) => {
        const x = metrics.labelWidth + measureIndex * layer.measureSteps * metrics.stepWidth;

        return (
          <rect
            key={`${layer.id}-measure-${measureIndex}`}
            x={x}
            y={laneTop}
            width={layer.measureSteps * metrics.stepWidth}
            height={laneBodyHeight}
            fill={color}
            fillOpacity={measureIndex % 2 === 0 ? 0.08 : 0.14}
            rx={14}
          />
        );
      })}

      <text x={24} y={y + 28} className="svg-lane-title">
        {TRACK_LABELS[layer.id]}
      </text>
      <text x={24} y={y + 48} className="svg-lane-subtitle">
        {layer.measureCount} x {layer.timeSignatureLabel}
      </text>

      {layer.barSteps.map((stepIndex) => {
        const x = metrics.labelWidth + stepIndex * metrics.stepWidth;

        return (
          <line
            key={`${layer.id}-bar-${stepIndex}`}
            x1={x}
            x2={x}
            y1={laneTop}
            y2={laneTop + laneBodyHeight}
            stroke={color}
            strokeWidth={3}
            strokeOpacity={0.9}
          />
        );
      })}

      {layer.beatSteps.map((stepIndex) => {
        const x = metrics.labelWidth + stepIndex * metrics.stepWidth;

        return (
          <line
            key={`${layer.id}-beat-${stepIndex}`}
            x1={x}
            x2={x}
            y1={laneTop + 10}
            y2={laneTop + laneBodyHeight - 10}
            stroke={color}
            strokeWidth={1.4}
            strokeOpacity={0.28}
          />
        );
      })}

      {layer.activeSteps.map((stepIndex, activeIndex) => {
        const x = metrics.labelWidth + stepIndex * metrics.stepWidth;
        const isBarStart = barStepSet.has(stepIndex);

        return complexMode ? (
          <circle
            key={`${layer.id}-active-${activeIndex}`}
            cx={x}
            cy={markerY}
            r={isBarStart ? 8 : 6}
            fill={color}
          />
        ) : (
          <rect
            key={`${layer.id}-active-${activeIndex}`}
            x={x - (isBarStart ? 6 : 4)}
            y={markerY - (isBarStart ? 12 : 9)}
            width={isBarStart ? 12 : 8}
            height={isBarStart ? 24 : 18}
            rx={4}
            fill={color}
          />
        );
      })}

      <line
        x1={metrics.labelWidth}
        x2={metrics.labelWidth + totalSteps * metrics.stepWidth}
        y1={laneTop + laneBodyHeight}
        y2={laneTop + laneBodyHeight}
        stroke={color}
        strokeWidth={1.4}
        strokeOpacity={0.28}
      />
    </g>
  );
}

const GridSummary = memo(function GridSummary({
  timeline,
}: {
  timeline: TimelineModel;
}) {
  return (
    <div className="grid-summary">
      <div>
        <span className="meta-label">Shared cycle</span>
        <strong>{timeline.cyclePulses} pulses</strong>
      </div>
      <div>
        <span className="meta-label">Master grid</span>
        <strong>
          {timeline.totalSteps} steps @ 1/{timeline.masterDenominator}
        </strong>
      </div>
      <div>
        <span className="meta-label">Layer overlap</span>
        <strong>{timeline.alignmentSteps.length} steps with 2+ onsets</strong>
      </div>
    </div>
  );
});

const StaticGridContent = memo(function StaticGridContent({
  timeline,
  metrics,
}: {
  timeline: TimelineModel;
  metrics: GridMetrics;
}) {
  return (
    <>
      <rect x={0} y={0} width={metrics.width} height={metrics.height} fill={COLORS.panel} rx={24} />

      {Array.from({ length: timeline.totalSteps + 1 }, (_, stepIndex) => {
        const x = metrics.labelWidth + stepIndex * metrics.stepWidth;
        const isPulseBoundary = stepIndex % timeline.stepsPerPulse === 0;

        return (
          <line
            key={`grid-line-${stepIndex}`}
            x1={x}
            x2={x}
            y1={24}
            y2={metrics.height - 20}
            stroke={isPulseBoundary ? COLORS.pulse : COLORS.line}
            strokeWidth={isPulseBoundary ? 1.8 : 1}
            strokeOpacity={isPulseBoundary ? 0.7 : 0.62}
          />
        );
      })}

      <text x={24} y={32} className="svg-heading">
        Shared cycle
      </text>
      <text x={metrics.labelWidth} y={32} className="svg-heading subtle">
        {timeline.cyclePulses} pulses / {timeline.totalSteps} master steps
      </text>

      {timeline.layers.map((layer, index) =>
        renderLayer(
          layer,
          index,
          timeline.totalSteps,
          metrics,
          getLayerColor(index),
          timeline.mode === 'complex',
        ),
      )}

      <g>
        <text x={24} y={metrics.subdivisionOffset + 28} className="svg-lane-title">
          Subdivision
        </text>
        <text x={24} y={metrics.subdivisionOffset + 48} className="svg-lane-subtitle">
          Master timeline resolution
        </text>

        <rect
          x={metrics.labelWidth}
          y={metrics.subdivisionOffset + 12}
          width={timeline.totalSteps * metrics.stepWidth}
          height={metrics.laneHeight - 24}
          fill={COLORS.panelAlt}
          rx={14}
        />

        {timeline.subdivisionSteps.map((stepIndex) => {
          const x = metrics.labelWidth + stepIndex * metrics.stepWidth;
          const isPulseBoundary = stepIndex % timeline.stepsPerPulse === 0;

          return (
            <circle
              key={`sub-step-${stepIndex}`}
              cx={x}
              cy={metrics.subdivisionOffset + metrics.laneHeight / 2}
              r={isPulseBoundary ? 5.5 : 3}
              fill={COLORS.subdivision}
              fillOpacity={isPulseBoundary ? 0.9 : 0.45}
            />
          );
        })}
      </g>
    </>
  );
});

function PlayheadOverlay({
  totalSteps,
  playheadStepFloat,
  metrics,
}: {
  totalSteps: number;
  playheadStepFloat: number;
  metrics: GridMetrics;
}) {
  const currentStep = totalSteps > 0 ? Math.floor(playheadStepFloat) % totalSteps : 0;
  const playheadX = metrics.labelWidth + playheadStepFloat * metrics.stepWidth;

  return (
    <>
      <rect
        x={metrics.labelWidth + currentStep * metrics.stepWidth}
        y={28}
        width={metrics.stepWidth}
        height={metrics.height - 44}
        fill={COLORS.playhead}
        fillOpacity={0.045}
      />
      <line
        x1={playheadX}
        x2={playheadX}
        y1={20}
        y2={metrics.height - 16}
        stroke={COLORS.playhead}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
    </>
  );
}

export function RhythmGrid({ timeline, playheadStepFloat }: RhythmGridProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const element = scrollRef.current;

    if (!element) {
      return;
    }

    const measureWidth = () => {
      setContainerWidth(element.clientWidth);
    };

    measureWidth();

    const observer = new ResizeObserver(() => {
      measureWidth();
    });

    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const metrics = useMemo(
    () => (timeline ? getGridMetrics(timeline, containerWidth) : null),
    [containerWidth, timeline],
  );

  if (!timeline || !metrics) {
    return (
      <div className="grid-empty">
        <p>Resolve the validation errors to render the shared cycle and enable playback.</p>
      </div>
    );
  }

  return (
    <div className="grid-shell">
      <GridSummary timeline={timeline} />

      <div className="grid-scroll" ref={scrollRef}>
        <svg
          className="rhythm-svg"
          viewBox={`0 0 ${metrics.width} ${metrics.height}`}
          width={metrics.width}
          height={metrics.height}
          role="img"
          aria-label="Shared cycle grid"
        >
          <StaticGridContent timeline={timeline} metrics={metrics} />
          <PlayheadOverlay
            totalSteps={timeline.totalSteps}
            playheadStepFloat={playheadStepFloat}
            metrics={metrics}
          />
        </svg>
      </div>
    </div>
  );
}
