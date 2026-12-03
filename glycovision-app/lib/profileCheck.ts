// lib/profileCheck.ts
// When the profile step (components/ProfileGate.tsx) is needed.

import type { Profile } from '@/services/api';

export const NO_DIABETES = 'No diabetes';

/** What is still missing. Empty = the profile is complete. Pure, for tests. */
export function missingProfile(p: Partial<Profile> | null | undefined): string[] {
  if (!p) return ['all'];
  const out: string[] = [];
  if (!p.full_name?.trim()) out.push('name');
  if (!p.height_cm || !p.weight_kg || !p.birth_year || !p.sex) out.push('body');
  if (!p.diabetes_type) out.push('type');
  else if (p.diabetes_type !== NO_DIABETES && p.mealtime_insulin == null) out.push('insulin');
  return out;
}
