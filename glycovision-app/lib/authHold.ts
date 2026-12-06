// lib/authHold.ts
//
// A password-reset code signs the person in for a moment, so the new
// password can be saved. While that happens the app must not open: the
// reset ends on the login screen. The root layout ignores sign-ins while held.

let held = false;

export function holdSignIn(on: boolean) {
  held = on;
}

export function signInHeld(): boolean {
  return held;
}
