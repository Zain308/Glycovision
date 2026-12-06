import { ALREADY_REGISTERED, authMessage, isUnconfirmed, passwordProblem, signUpWasDuplicate } from '@/lib/authErrors';
import { cmFromFeet, dateLabel, feetFromCm, validateBody } from '@/lib/body';

describe('sign-up and sign-in messages', () => {
  it('says plainly when an email already has an account', () => {
    expect(signUpWasDuplicate({ user: { identities: [] } })).toBe(true);
    expect(signUpWasDuplicate({ user: { identities: [{}] } })).toBe(false);
    expect(signUpWasDuplicate({ user: null })).toBe(false);
    expect(authMessage({ code: 'user_already_exists', message: 'User already registered' })).toBe(ALREADY_REGISTERED);
  });

  it.each([
    [{ code: 'invalid_credentials', message: 'Invalid login credentials' }, /email or password is wrong/],
    [{ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded', status: 429 }, /wait a few minutes/],
    [{ code: 'otp_expired', message: 'Token has expired or is invalid' }, /code is wrong or has expired/],
    [{ code: 'weak_password', message: 'Password should be at least 6 characters.' }, /at least 6/],
    [{ message: 'Unable to validate email address: invalid format' }, /valid email/],
    [new TypeError('Network request failed'), /No internet/],
    [{ code: 'unexpected_failure', message: 'Error sending confirmation email', status: 500 }, /couldn't send the email/],
    [{ message: 'Error sending recovery email' }, /couldn't send the email/],
    [{ message: '{"detail":"boom"} (500)' }, /boom|Something went wrong/],
  ])('%o', (e, re) => {
    const m = authMessage(e);
    expect(m).toMatch(re);
    expect(m).not.toMatch(/[{}]/);
  });

  it('spots an unconfirmed email', () => {
    expect(isUnconfirmed({ code: 'email_not_confirmed', message: 'Email not confirmed' })).toBe(true);
    expect(isUnconfirmed({ message: 'Invalid login credentials' })).toBe(false);
  });
});

describe('new passwords', () => {
  it.each([
    ['', /8 characters/],
    ['abc123', /8 characters/],
    ['abcdefgh', /letter and one number/],
    ['12345678', /letter and one number/],
  ])('%s is refused', (pw, re) => {
    expect(passwordProblem(pw)).toMatch(re);
  });

  it.each(['glyco2026', 'Karachi 1990', 'aaaaaaa1'])('%s is accepted', (pw) => {
    expect(passwordProblem(pw)).toBeNull();
  });

  it('explains a reused password and a wrong reset code plainly', () => {
    expect(authMessage({ code: 'same_password', message: 'New password should be different from the old password.' })).toMatch(/different from your old/);
    expect(authMessage({ code: 'otp_expired', message: 'Token has expired or is invalid' })).toMatch(/send a new code/);
  });
});

describe('height in feet and the date of birth', () => {
  it.each([
    [5, 10, 177.8],
    [5, 0, 152.4],
    [6, 2, 188],
    [5, 11.5, 181.6],
  ])('%i ft %i in = %f cm', (ft, inch, cm) => {
    expect(cmFromFeet(ft, inch)).toBeCloseTo(cm, 1);
  });

  it('rejects heights that are not real', () => {
    expect(cmFromFeet(510, 0)).toBeNull(); // typed 5'10" into one box
    expect(cmFromFeet(5, 12)).toBeNull();
    expect(cmFromFeet(NaN, 3)).toBeNull();
    expect(cmFromFeet(1, 0)).toBeNull();
  });

  it('treats empty inches as 0', () => {
    expect(cmFromFeet(6, NaN)).toBeCloseTo(182.9, 1);
  });

  it('round-trips through centimetres', () => {
    for (let ft = 3; ft <= 7; ft++)
      for (let i = 0; i < 12; i++) expect(feetFromCm(cmFromFeet(ft, i)!)).toEqual({ feet: ft, inches: i });
    expect(feetFromCm(182.5)).toEqual({ feet: 6, inches: 0 }); // 71.85 in rounds to 72
    expect(feetFromCm(0)).toBeNull();
  });

  it('every height from the feet boxes passes the body check', () => {
    const ok = { weight: 70, year: 1990, sex: 'male' };
    expect(validateBody({ ...ok, height: cmFromFeet(2, 8)! })).toBeNull();
    expect(validateBody({ ...ok, height: cmFromFeet(8, 2)! })).toBeNull();
    expect(validateBody({ ...ok, height: 510 })).toMatch(/ft/);
  });

  it('shows a picked date in words', () => {
    expect(dateLabel(new Date(2001, 2, 15))).toBe('15 Mar 2001');
  });
});
