import { fractionToIntegerSteps, lcmMany } from './math';
import type {
  LayerTimeline,
  ParsedPattern,
  TimelineBuildInput,
  TimelineEvent,
  TimelineModel,
  TrackId,
} from './types';

function getEventLayerOrder(trackId: TrackId, layerIds: string[]): number {
  if (trackId === 'subdivision') {
    return 0;
  }

  return layerIds.indexOf(trackId) + 1;
}

function buildLayerTimeline(
  id: LayerTimeline['id'],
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

function buildSubdivisionEvents(totalSteps: number, stepsPerPulse: number): TimelineEvent[] {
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

function buildAlignmentSteps(layers: LayerTimeline[]): number[] {
  const hitCounts = new Map<number, number>();

  for (const layer of layers) {
    for (const stepIndex of new Set(layer.activeSteps)) {
      hitCounts.set(stepIndex, (hitCounts.get(stepIndex) ?? 0) + 1);
    }
  }

  return [...hitCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([stepIndex]) => stepIndex)
    .sort((left, right) => left - right);
}

export function buildTimeline(input: TimelineBuildInput): TimelineModel {
  const cyclePulses = lcmMany(input.layers.map((layer) => layer.base));
  const patternDenominators = input.layers.flatMap(
    (layer) => layer.pattern?.segments.map((segment) => segment.denominator) ?? [],
  );
  const masterDenominator = lcmMany([input.subdivisionDenominator, ...patternDenominators]);
  const stepsPerPulse = masterDenominator / input.subdivisionDenominator;
  const totalSteps = cyclePulses * stepsPerPulse;
  const stepDurationSeconds = (60 / input.bpm) / stepsPerPulse;
  const totalDurationSeconds = totalSteps * stepDurationSeconds;

  const layers = input.layers.map((layer) =>
    buildLayerTimeline(
      layer.id,
      layer.base,
      cyclePulses,
      stepsPerPulse,
      masterDenominator,
      input.subdivisionDenominator,
      input.mode === 'complex' ? layer.pattern : undefined,
    ),
  );

  const subdivisionSteps = Array.from({ length: totalSteps }, (_, step) => step);
  const alignmentSteps = buildAlignmentSteps(layers);
  const layerIds = layers.map((layer) => layer.id);
  const audioEvents = [
    ...buildSubdivisionEvents(totalSteps, stepsPerPulse),
    ...layers.flatMap((layer) => buildLayerEvents(layer, stepsPerPulse, input.mode === 'complex')),
  ].sort((left, right) => {
    if (left.stepIndex !== right.stepIndex) {
      return left.stepIndex - right.stepIndex;
    }

    return getEventLayerOrder(left.layer, layerIds) - getEventLayerOrder(right.layer, layerIds);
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
    layers,
    subdivisionSteps,
    alignmentSteps,
    audioEvents,
  };
}
