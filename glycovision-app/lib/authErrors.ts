// lib/authErrors.ts
//
// Sign-in and sign-up problems from Supabase, in plain words.

import { plainMessage } from "@/lib/errors";

export const ALREADY_REGISTERED =
  "This email already has an account. Please log in instead.";

export function authMessage(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number } | null;
  const text = `${err?.code ?? ""} ${err?.message ?? ""}`.toLowerCase();
  if (
    /user_already_exists|already registered|already been registered/.test(text)
  )
    return ALREADY_REGISTERED;
  if (/invalid_credentials|invalid login credentials/.test(text))
    return "The email or password is wrong. Please check them and try again.";
  if (
    /rate.?limit|over_email_send_rate_limit|too many/.test(text) ||
    err?.status === 429
  )
    return "Too many emails were sent in a short time. Please wait a few minutes, then try again.";
  if (/otp_expired|token has expired|invalid.*token|token.*invalid/.test(text))
    return "That code is wrong or has expired. Check it, or send a new code.";
  if (/error sending|unexpected_failure.*email|smtp/.test(text))
    return "We couldn't send the email with your code right now. Please try again in a few minutes.";
  if (/same_password|different from the old/.test(text))
    return "Choose a password different from your old one.";
  if (/weak_password|password should be|at least 6/.test(text))
    return "Use a password with at least 6 characters.";
  if (
    /email_address_invalid|invalid email|unable to validate email|invalid format/.test(
      text,
    )
  )
    return "Enter a valid email address.";
  if (/network request failed|failed to fetch|network/.test(text))
    return "No internet connection. Connect and try again.";
  if (/email not confirmed|email_not_confirmed/.test(text))
    return "Confirm your email first: enter the code we sent you.";
  return plainMessage(e, "Something went wrong. Please try again.");
}

export function isUnconfirmed(e: unknown): boolean {
  const err = e as { message?: string; code?: string } | null;
  return /email not confirmed|email_not_confirmed/i.test(
    `${err?.code ?? ""} ${err?.message ?? ""}`,
  );
}

/**
 * Supabase hides whether an email is taken: signing up again with a
 * confirmed email "succeeds" but returns a user with no identities.
 */
export function signUpWasDuplicate(
  data: { user?: { identities?: unknown[] | null } | null } | null,
): boolean {
  const ids = data?.user?.identities;
  return Array.isArray(ids) && ids.length === 0;
}

/** A new password's problem in plain words, or null when it is good enough. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters for your password.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Use at least one letter and one number in your password.";
  return null;
}

/** Set when the app signed someone out because their sign-in could not be renewed. */
export const SIGNED_OUT_KEY = "gv.signedOutReason";
