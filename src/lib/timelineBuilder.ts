import { fractionToIntegerSteps, lcm, lcmMany } from './math';
import type {
  LayerTimeline,
  ParsedPattern,
  TimelineBuildInput,
  TimelineEvent,
  TimelineModel,
} from './types';

const EVENT_LAYER_ORDER = {
  subdivision: 0,
  A: 1,
  B: 2,
} as const;

function buildLayerTimeline(
  id: 'A' | 'B',
  base: number,
  cyclePulses: number,
  stepsPerPulse: number,
  masterDenominator: number,
  subdivisionDenominator: number,
  parsedPattern?: ParsedPattern,
): LayerTimeline {
  const measureSteps = base * stepsPerPulse;
  const measureCount = cyclePulses / base;
  const beatSteps = Array.from(
    { length: cyclePulses },
    (_, pulseIndex) => pulseIndex * stepsPerPulse,
  );
  const barSteps = Array.from(
    { length: measureCount },
    (_, measureIndex) => measureIndex * measureSteps,
  );

  const patternSteps =
    parsedPattern === undefined
      ? []
      : Array.from({ length: measureCount }, (_, measureIndex) => {
          const measureOffset = measureIndex * measureSteps;

          return parsedPattern.onsetFractions.map((onset) => {
            const onsetSteps = fractionToIntegerSteps(onset, masterDenominator);
            return measureOffset + onsetSteps;
          });
        }).flat();

  return {
    id,
    base,
    measureCount,
    measureSteps,
    beatSteps,
    barSteps,
    patternSteps,
    activeSteps: parsedPattern ? patternSteps : barSteps,
    timeSignatureLabel: `${base}/${subdivisionDenominator}`,
  };
}

function buildLayerEvents(
  layer: LayerTimeline,
  stepsPerPulse: number,
  complexMode: boolean,
): TimelineEvent[] {
  const barStepSet = new Set(layer.barSteps);

  return layer.activeSteps.map((stepIndex, eventIndex) => ({
    id: `${layer.id}-${stepIndex}-${eventIndex}`,
    stepIndex,
    layer: layer.id,
    type: complexMode ? 'pattern' : 'beat',
    accent: barStepSet.has(stepIndex) ? 1 : complexMode ? 0.78 : 0.68,
    isBarStart: barStepSet.has(stepIndex),
    pulseIndex: Math.floor(stepIndex / stepsPerPulse),
    measureIndex: Math.floor(stepIndex / layer.measureSteps),
  }));
}

function buildSubdivisionEvents(
  totalSteps: number,
  stepsPerPulse: number,
): TimelineEvent[] {
  return Array.from({ length: totalSteps }, (_, stepIndex) => ({
    id: `subdivision-${stepIndex}`,
    stepIndex,
    layer: 'subdivision' as const,
    type: 'subdivision' as const,
    accent: stepIndex % stepsPerPulse === 0 ? 0.38 : 0.22,
    isBarStart: false,
    pulseIndex: Math.floor(stepIndex / stepsPerPulse),
    measureIndex: 0,
  }));
}

export function buildTimeline(input: TimelineBuildInput): TimelineModel {
  const cyclePulses = lcm(input.baseA, input.baseB);
  const patternDenominators = [
    ...(input.patternA?.segments.map((segment) => segment.denominator) ?? []),
    ...(input.patternB?.segments.map((segment) => segment.denominator) ?? []),
  ];
  const masterDenominator = lcmMany([
    input.subdivisionDenominator,
    ...patternDenominators,
  ]);
  const stepsPerPulse = masterDenominator / input.subdivisionDenominator;
  const totalSteps = cyclePulses * stepsPerPulse;
  const stepDurationSeconds = (60 / input.bpm) / stepsPerPulse;
  const totalDurationSeconds = totalSteps * stepDurationSeconds;

  const layerA = buildLayerTimeline(
    'A',
    input.baseA,
    cyclePulses,
    stepsPerPulse,
    masterDenominator,
    input.subdivisionDenominator,
    input.mode === 'complex' ? input.patternA : undefined,
  );
  const layerB = buildLayerTimeline(
    'B',
    input.baseB,
    cyclePulses,
    stepsPerPulse,
    masterDenominator,
    input.subdivisionDenominator,
    input.mode === 'complex' ? input.patternB : undefined,
  );

  const subdivisionSteps = Array.from({ length: totalSteps }, (_, step) => step);
  const layerBActiveSet = new Set(layerB.activeSteps);
  const alignmentSteps = layerA.activeSteps.filter((step) => layerBActiveSet.has(step));
  const audioEvents = [
    ...buildSubdivisionEvents(totalSteps, stepsPerPulse),
    ...buildLayerEvents(layerA, stepsPerPulse, input.mode === 'complex'),
    ...buildLayerEvents(layerB, stepsPerPulse, input.mode === 'complex'),
  ].sort((left, right) => {
    if (left.stepIndex !== right.stepIndex) {
      return left.stepIndex - right.stepIndex;
    }

    return EVENT_LAYER_ORDER[left.layer] - EVENT_LAYER_ORDER[right.layer];
  });

  return {
    mode: input.mode,
    bpm: input.bpm,
    subdivision: input.subdivision,
    subdivisionDenominator: input.subdivisionDenominator,
    masterDenominator,
    cyclePulses,
    stepsPerPulse,
    totalSteps,
    totalDurationSeconds,
    stepDurationSeconds,
    layerA,
    layerB,
    subdivisionSteps,
    alignmentSteps,
    audioEvents,
  };
}
