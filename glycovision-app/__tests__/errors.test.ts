/// <reference types="jest" />
// People see one plain sentence, never a status code or JSON.
import { friendly, plainMessage } from '@/lib/errors';

describe('error messages', () => {
  test('the server explanation is used, without JSON', () => {
    const body = '{"detail":"The recording is too short for a reliable acoustic sample. Speak naturally for at least 4 seconds."}';
    expect(friendly(400, body, 'The voice check')).toBe('The recording is too short for a reliable acoustic sample. Speak naturally for at least 4 seconds.');
  });
  test('server failures and odd bodies get a plain sentence', () => {
    expect(friendly(500, 'Traceback ...', 'The voice check')).toBe("The voice check isn't working right now. Please try again in a minute.");
    expect(friendly(502, '<html>Bad gateway</html>', 'Saving')).not.toMatch(/[<>{}]/);
    expect(friendly(404, '', 'Loading')).toBe("Loading didn't work. Please try again.");
    expect(friendly(422, '{"detail":[{"loc":["body","value"],"msg":"too big"}]}')).toMatch(/not valid/);
    expect(friendly(401, '{"detail":"Invalid token"}')).toMatch(/sign in again/);
    expect(friendly(429, '')).toMatch(/wait a minute/);
  });
  test('old technical messages never reach a pop-up', () => {
    expect(plainMessage(new Error('Voice analysis failed (400): {"detail":"Too short."}'))).toBe('Too short.');
    expect(plainMessage(new Error('Log meal failed (500): <html>'), 'Fallback')).toBe('Fallback');
    expect(plainMessage(new TypeError("Cannot read properties of undefined"), 'Fallback')).toBe('Fallback');
    expect(plainMessage(new Error('Check your internet and try again.'))).toBe('Check your internet and try again.');
    expect(plainMessage(null, 'Fallback')).toBe('Fallback');
  });
});

import { missingProfile } from '@/lib/profileCheck';

describe('profile step', () => {
  const full = { full_name: 'Ayesha', height_cm: 160, weight_kg: 62, birth_year: 1990, sex: 'female' as const, diabetes_type: 'Type 2', mealtime_insulin: false };
  test('a new account is asked everything', () => {
    expect(missingProfile({ diabetes_type: 'Type 1' })).toEqual(['name', 'body', 'insulin']);
    expect(missingProfile(null)).toEqual(['all']);
  });
  test('complete profiles pass', () => {
    expect(missingProfile(full)).toEqual([]);
    expect(missingProfile({ ...full, diabetes_type: 'No diabetes', mealtime_insulin: null })).toEqual([]);
  });
  test('people with diabetes must answer the insulin question', () => {
    expect(missingProfile({ ...full, mealtime_insulin: null })).toEqual(['insulin']);
    expect(missingProfile({ ...full, full_name: '  ' })).toEqual(['name']);
  });
});
