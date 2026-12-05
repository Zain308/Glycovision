// lib/body.ts
// BMI and BMR, matching glycovision-backend/services/body_metrics.py.

export function bmiFrom(heightCm: number, weightKg: number): number | null {
  if (!(heightCm >= 80 && heightCm <= 250) || !(weightKg >= 15 && weightKg <= 350)) return null;
  return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}

/** WHO action points for Asian adults (23 and 27.5). */
export function bmiLabel(bmi: number): string {
  if (bmi < 18.5) return 'underweight';
  if (bmi < 23) return 'healthy weight';
  if (bmi < 27.5) return 'overweight';
  return 'obese';
}

/** Mifflin-St Jeor, adults only. */
export function bmrFrom(sex: 'male' | 'female' | null, age: number | null, heightCm: number, weightKg: number): number | null {
  if (!sex || age === null || age < 18 || age > 120 || bmiFrom(heightCm, weightKg) === null) return null;
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161));
}

export function validateBody(v: { height: number; weight: number; year: number; sex: string | null }): string | null {
  if (!(v.height >= 80 && v.height <= 250)) return 'Enter your height: between 2 ft 8 in and 8 ft 2 in (80–250 cm).';
  if (!(v.weight >= 15 && v.weight <= 350)) return 'Enter your weight in kg, between 15 and 350.';
  const age = new Date().getFullYear() - v.year;
  if (!(age >= 1 && age <= 120)) return 'Choose your date of birth (the year is what counts).';
  if (!v.sex) return 'Choose male or female, used for the BMR calculation.';
  return null;
}

/** 5 ft 10 in → 177.8 cm. Null when it isn't a real height. */
export function cmFromFeet(feet: number, inches: number): number | null {
  const f = Number.isFinite(feet) ? feet : NaN;
  const i = Number.isFinite(inches) ? inches : 0;
  if (!(f >= 2 && f <= 8) || !(i >= 0 && i < 12)) return null;
  return Math.round((f * 12 + i) * 2.54 * 10) / 10;
}

/** 177.8 cm → 5 ft 10 in (inches rounded; 12 rolls over to the next foot). */
export function feetFromCm(cm: number): { feet: number; inches: number } | null {
  if (!(cm > 0)) return null;
  const total = Math.round(cm / 2.54);
  const feet = Math.floor(total / 12);
  return { feet, inches: total - feet * 12 };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "15 Mar 2001" */
export function dateLabel(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
