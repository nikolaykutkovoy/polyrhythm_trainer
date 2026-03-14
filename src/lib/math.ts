import type { Rational } from './types';

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);

  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }

  return x || 1;
}

export function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

export function lcmMany(values: number[]): number {
  return values.reduce((accumulator, value) => lcm(accumulator, value), 1);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

export function reduceFraction(
  numerator: number,
  denominator: number,
): Rational {
  const divisor = gcd(numerator, denominator);

  return {
    numerator: numerator / divisor,
    denominator: denominator / divisor,
  };
}

export function addFractions(left: Rational, right: Rational): Rational {
  const denominator = lcm(left.denominator, right.denominator);
  const numerator =
    left.numerator * (denominator / left.denominator) +
    right.numerator * (denominator / right.denominator);

  return reduceFraction(numerator, denominator);
}

export function compareFractions(left: Rational, right: Rational): number {
  const leftValue = left.numerator * right.denominator;
  const rightValue = right.numerator * left.denominator;

  if (leftValue === rightValue) {
    return 0;
  }

  return leftValue > rightValue ? 1 : -1;
}

export function fractionToIntegerSteps(
  fraction: Rational,
  masterDenominator: number,
): number {
  const multiplier = masterDenominator / fraction.denominator;

  if (!Number.isInteger(multiplier)) {
    throw new Error('Master denominator does not align with fraction.');
  }

  return fraction.numerator * multiplier;
}

export function formatFraction(fraction: Rational): string {
  const reduced = reduceFraction(fraction.numerator, fraction.denominator);
  return `${reduced.numerator}/${reduced.denominator}`;
}

export function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}
