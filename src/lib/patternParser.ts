import { addFractions, compareFractions, formatFraction, reduceFraction } from './math';
import type {
  ParsedPattern,
  PatternSegment,
  PatternValidationResult,
  Rational,
} from './types';

const TERM_PATTERN = /^(\d+)\s*\/\s*(\d+)$/;

function parseTerm(token: string): PatternSegment | null {
  const match = token.match(TERM_PATTERN);

  if (!match) {
    return null;
  }

  const numerator = Number.parseInt(match[1], 10);
  const denominator = Number.parseInt(match[2], 10);

  if (numerator <= 0 || denominator <= 0) {
    return null;
  }

  return {
    numerator,
    denominator,
    token: `${numerator}/${denominator}`,
  };
}

export function parsePattern(input: string): PatternValidationResult {
  const trimmed = input.trim();

  if (!trimmed) {
    return {
      ok: false,
      error: 'Enter a pattern such as 3/8+3/8+2/8.',
    };
  }

  const rawSegments = trimmed.split('+');

  if (rawSegments.some((segment) => segment.trim().length === 0)) {
    return {
      ok: false,
      error: 'Pattern contains an empty segment. Remove repeated or trailing + signs.',
    };
  }

  const segments: PatternSegment[] = [];

  for (const rawSegment of rawSegments) {
    const segment = parseTerm(rawSegment.trim());

    if (!segment) {
      return {
        ok: false,
        error: `Malformed segment "${rawSegment.trim()}". Use additive note values like 3/8+3/8+2/8.`,
      };
    }

    segments.push(segment);
  }

  const onsetFractions: Rational[] = [];
  let total = reduceFraction(0, 1);

  for (const segment of segments) {
    onsetFractions.push(total);
    total = addFractions(total, segment);
  }

  const parsed: ParsedPattern = {
    input: trimmed,
    segments,
    onsetFractions,
    total,
    normalized: segments.map((segment) => segment.token).join('+'),
  };

  return {
    ok: true,
    parsed,
  };
}

export function validatePatternForMeasure(
  input: string,
  baseBeats: number,
  subdivisionDenominator: number,
): PatternValidationResult {
  const parsedResult = parsePattern(input);

  if (!parsedResult.ok || !parsedResult.parsed) {
    return parsedResult;
  }

  const expected = reduceFraction(baseBeats, subdivisionDenominator);
  const comparison = compareFractions(parsedResult.parsed.total, expected);

  if (comparison !== 0) {
    return {
      ok: false,
      expected,
      error: `Pattern totals ${formatFraction(
        parsedResult.parsed.total,
      )}, but the measure requires ${baseBeats}/${subdivisionDenominator}.`,
    };
  }

  return {
    ok: true,
    parsed: parsedResult.parsed,
    expected,
  };
}

export function createUniformPattern(
  baseBeats: number,
  subdivisionDenominator: number,
): string {
  return Array.from({ length: Math.max(baseBeats, 1) }, () => `1/${subdivisionDenominator}`).join(
    '+',
  );
}
