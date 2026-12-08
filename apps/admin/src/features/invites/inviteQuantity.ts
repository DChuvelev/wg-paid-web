import type { AdminPlanSummary } from '@wg-paid/api';

export type QuantityBounds =
  | { kind: 'commercial'; min: number; max: number }
  | { kind: 'noncommercial'; min: 0; max?: undefined }
  | { kind: 'invalid'; message: string };

export function quantityBounds(plan: AdminPlanSummary | undefined): QuantityBounds {
  if (!plan) return { kind: 'invalid', message: 'Plan quantity rules are unavailable.' };
  const min = plan.commercial_min_quantity;
  const max = plan.commercial_max_quantity;
  if (min === null && max === null) return { kind: 'noncommercial', min: 0 };
  if (!Number.isInteger(min) || !Number.isInteger(max) || min! < 1 || max! < min!) {
    return { kind: 'invalid', message: 'This plan has invalid Commercial quantity bounds.' };
  }
  return { kind: 'commercial', min: min!, max: max! };
}

export function defaultQuantity(plan: AdminPlanSummary) {
  const bounds = quantityBounds(plan);
  return bounds.kind === 'commercial'
    ? Math.min(bounds.max, Math.max(bounds.min, plan.default_wireguard_limit))
    : plan.default_wireguard_limit;
}

export function quantityIsValid(value: number, bounds: QuantityBounds) {
  return bounds.kind !== 'invalid' && Number.isInteger(value) && value >= bounds.min
    && (bounds.kind !== 'commercial' || value <= bounds.max);
}
