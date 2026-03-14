import { useEffect, useRef, useState } from 'react';
import type { LayerTimeline, TimelineModel } from '../lib/types';

interface RhythmGridProps {
  timeline: TimelineModel | null;
  playheadStepFloat: number;
}

const COLORS = {
  A: '#1f9c9c',
  B: '#d36b3b',
  subdivision: '#6e7788',
  panel: '#f8fbfd',
  panelAlt: '#eff4f7',
  line: '#d7e0e6',
  pulse: '#b0bec7',
  playhead: '#0e1116',
};

function renderLayer(
  layer: LayerTimeline,
  index: number,
  totalSteps: number,
  stepWidth: number,
  labelWidth: number,
  laneHeight: number,
  color: string,
  complexMode: boolean,
) {
  const y = 44 + index * laneHeight;
  const laneTop = y + 12;
  const laneBodyHeight = laneHeight - 24;
  const markerY = laneTop + laneBodyHeight * 0.4;

  return (
    <g key={layer.id}>
      {Array.from({ length: layer.measureCount }, (_, measureIndex) => {
        const x = labelWidth + measureIndex * layer.measureSteps * stepWidth;

        return (
          <rect
            key={`${layer.id}-measure-${measureIndex}`}
            x={x}
            y={laneTop}
            width={layer.measureSteps * stepWidth}
            height={laneBodyHeight}
            fill={color}
            fillOpacity={measureIndex % 2 === 0 ? 0.08 : 0.14}
            rx={14}
          />
        );
      })}

      <text x={24} y={y + 28} className="svg-lane-title">
        {layer.id === 'A' ? 'Layer A' : 'Layer B'}
      </text>
      <text x={24} y={y + 48} className="svg-lane-subtitle">
        {layer.measureCount} x {layer.timeSignatureLabel}
      </text>

      {layer.barSteps.map((stepIndex) => {
        const x = labelWidth + stepIndex * stepWidth;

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
        const x = labelWidth + stepIndex * stepWidth;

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
        const x = labelWidth + stepIndex * stepWidth;
        const isBarStart = layer.barSteps.includes(stepIndex);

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
        x1={labelWidth}
        x2={labelWidth + totalSteps * stepWidth}
        y1={laneTop + laneBodyHeight}
        y2={laneTop + laneBodyHeight}
        stroke={color}
        strokeWidth={1.4}
        strokeOpacity={0.28}
      />
    </g>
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

  if (!timeline) {
    return (
      <div className="grid-empty">
        <p>Resolve the validation errors to render the shared cycle and enable playback.</p>
      </div>
    );
  }

  const labelWidth = containerWidth > 0 && containerWidth < 720 ? 112 : 140;
  const laneHeight = 112;
  const naturalStepWidth =
    timeline.totalSteps <= 24 ? 34 : timeline.totalSteps <= 48 ? 24 : timeline.totalSteps <= 96 ? 18 : 14;
  const minimumStepWidth =
    timeline.totalSteps <= 24 ? 28 : timeline.totalSteps <= 48 ? 18 : timeline.totalSteps <= 96 ? 12 : 9;
  const availableTimelineWidth = Math.max(containerWidth - labelWidth - 28, 320);
  const stepWidth =
    containerWidth > 0
      ? Math.max(minimumStepWidth, availableTimelineWidth / Math.max(timeline.totalSteps, 1))
      : naturalStepWidth;
  const width = labelWidth + timeline.totalSteps * stepWidth + 28;
  const height = laneHeight * 3 + 76;
  const currentStep = Math.floor(playheadStepFloat) % timeline.totalSteps;
  const playheadX = labelWidth + playheadStepFloat * stepWidth;

  return (
    <div className="grid-shell">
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
          <span className="meta-label">Layer alignment</span>
          <strong>{timeline.alignmentSteps.length} shared onsets</strong>
        </div>
      </div>

      <div className="grid-scroll" ref={scrollRef}>
        <svg
          className="rhythm-svg"
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          role="img"
          aria-label="Shared cycle grid"
        >
          <rect x={0} y={0} width={width} height={height} fill={COLORS.panel} rx={24} />

          <rect
            x={labelWidth + currentStep * stepWidth}
            y={28}
            width={stepWidth}
            height={height - 44}
            fill={COLORS.playhead}
            fillOpacity={0.045}
          />

          {Array.from({ length: timeline.totalSteps + 1 }, (_, stepIndex) => {
            const x = labelWidth + stepIndex * stepWidth;
            const isPulseBoundary = stepIndex % timeline.stepsPerPulse === 0;

            return (
              <line
                key={`grid-line-${stepIndex}`}
                x1={x}
                x2={x}
                y1={24}
                y2={height - 20}
                stroke={isPulseBoundary ? COLORS.pulse : COLORS.line}
                strokeWidth={isPulseBoundary ? 1.8 : 1}
                strokeOpacity={isPulseBoundary ? 0.7 : 0.62}
              />
            );
          })}

          <text x={24} y={32} className="svg-heading">
            Shared cycle
          </text>
          <text x={labelWidth} y={32} className="svg-heading subtle">
            {timeline.cyclePulses} pulses / {timeline.totalSteps} master steps
          </text>

          {renderLayer(
            timeline.layerA,
            0,
            timeline.totalSteps,
            stepWidth,
            labelWidth,
            laneHeight,
            COLORS.A,
            timeline.mode === 'complex',
          )}
          {renderLayer(
            timeline.layerB,
            1,
            timeline.totalSteps,
            stepWidth,
            labelWidth,
            laneHeight,
            COLORS.B,
            timeline.mode === 'complex',
          )}

          <g>
            <text x={24} y={44 + 2 * laneHeight + 28} className="svg-lane-title">
              Subdivision
            </text>
            <text x={24} y={44 + 2 * laneHeight + 48} className="svg-lane-subtitle">
              Master timeline resolution
            </text>

            <rect
              x={labelWidth}
              y={44 + 2 * laneHeight + 12}
              width={timeline.totalSteps * stepWidth}
              height={laneHeight - 24}
              fill={COLORS.panelAlt}
              rx={14}
            />

            {timeline.subdivisionSteps.map((stepIndex) => {
              const x = labelWidth + stepIndex * stepWidth;
              const isPulseBoundary = stepIndex % timeline.stepsPerPulse === 0;

              return (
                <circle
                  key={`sub-step-${stepIndex}`}
                  cx={x}
                  cy={44 + 2 * laneHeight + laneHeight / 2}
                  r={isPulseBoundary ? 5.5 : 3}
                  fill={COLORS.subdivision}
                  fillOpacity={isPulseBoundary ? 0.9 : 0.45}
                />
              );
            })}
          </g>

          <line
            x1={playheadX}
            x2={playheadX}
            y1={20}
            y2={height - 16}
            stroke={COLORS.playhead}
            strokeWidth={3.2}
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}
