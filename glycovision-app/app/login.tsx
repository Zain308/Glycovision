// app/login.tsx
import React, { useEffect, useState } from "react";
import {
  AppState,
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";

import { Text, TextInput } from "@/components/ui/Typography";
import { Button } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { colors, radius, shadow } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { API_URL } from "@/lib/config";
import { googleEnabled, signInWithGoogle } from "@/lib/googleSignIn";
import {
  ALREADY_REGISTERED,
  authMessage,
  isUnconfirmed,
  passwordProblem,
  SIGNED_OUT_KEY,
  signUpWasDuplicate,
} from "@/lib/authErrors";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { holdSignIn } from "@/lib/authHold";

// The email waiting for its code, so leaving for the mail app and coming
// back (even if Android closed GlycoVision meanwhile) opens the code screen.
const PENDING = "gv.pendingSignup";
const RESEND_AFTER = 60;

function Field({
  icon,
  right,
  ...props
}: React.ComponentProps<typeof TextInput> & {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Ionicons name={icon} size={20} color={colors.textFaint} />
      <TextInput
        style={styles.input}
        placeholderTextColor={colors.textFaint}
        {...props}
      />
      {right}
    </View>
  );
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Shown only when Google is switched on in Supabase.
  const [google, setGoogle] = useState(false);
  // The code step: the email the code went to.
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  // Forgot password: asking for the email, then the code and a new password.
  const [forgot, setForgot] = useState(false);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    googleEnabled().then(setGoogle);
    AsyncStorage.getItem(SIGNED_OUT_KEY)
      .then((why) => {
        if (why === "deleted")
          setNotice("Your account and all its data were deleted. You can create a new account with the same email any time.");
        else if (why === "expired") setNotice("Your sign-in expired. Please log in again.");
        else return;
        AsyncStorage.removeItem(SIGNED_OUT_KEY).catch(() => {});
      })
      .catch(() => {});
    AsyncStorage.getItem(PENDING)
      .then((raw) => {
        const p = raw ? JSON.parse(raw) : null;
        if (p?.email && Date.now() - p.at < 24 * 3600 * 1000) {
          setEmail(p.email);
          setCodeFor(p.email);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // The email may still hold a link instead of a code. Tapping it confirms
  // the account in the browser; back in the app, log in with the password
  // typed a moment ago, so nobody is stuck on the code screen.
  const continueAfterLink = async (quiet: boolean) => {
    if (!codeFor) return;
    if (!password) {
      const address = codeFor;
      leaveCode(false);
      setEmail(address);
      if (!quiet) setNotice("If you confirmed with the link in the email, log in with your password.");
      return;
    }
    if (!quiet) {
      setError(null);
      setLoading(true);
    }
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: codeFor, password });
      if (!error) {
        AsyncStorage.removeItem(PENDING).catch(() => {});
        return; // signed in: _layout.tsx opens the app
      }
      if (quiet) return;
      setError(
        isUnconfirmed(error)
          ? "Your email isn't confirmed yet. Enter the code, or tap the link in the email first."
          : authMessage(error),
      );
    } catch (e) {
      if (!quiet) setError(authMessage(e));
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    if (!codeFor) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") continueAfterLink(true);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeFor, password]);

  // ---- forgot password
  const openForgot = () => {
    setForgot(true);
    setResetFor(null);
    setCode("");
    setNewPassword("");
    setError(null);
    setNotice(null);
  };

  const closeForgot = () => {
    setForgot(false);
    setResetFor(null);
    setCode("");
    setNewPassword("");
    setError(null);
  };

  const sendResetCode = async () => {
    const address = (resetFor ?? email).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setError("Enter the email you signed up with.");
      return;
    }
    if (resetFor && wait > 0) return;
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(address);
      if (error) throw error;
      setResetFor(address);
      setCode("");
      setWait(RESEND_AFTER);
      setNotice(resetFor ? "A new code is on its way. Use the newest email." : null);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const saveNewPassword = async () => {
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(token)) return setError("Enter the code from the email (6 digits).");
    const weak = passwordProblem(newPassword);
    if (weak) return setError(weak);
    setError(null);
    setLoading(true);
    // The code signs in for a moment; keep the app closed meanwhile.
    holdSignIn(true);
    let signedIn = false;
    try {
      const { error } = await supabase.auth.verifyOtp({ email: resetFor!, token, type: "recovery" });
      if (error) throw error;
      signedIn = true;
      const { error: saveError } = await supabase.auth.updateUser({ password: newPassword });
      if (saveError) throw saveError;
      // Saved. Leave that short sign-in and log in like any other time.
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      signedIn = false;
      const address = resetFor!;
      closeForgot();
      setIsSignUp(false);
      setEmail(address);
      setPassword("");
      setNotice("Your password was changed. Log in with your new password.");
    } catch (e) {
      setError(authMessage(e));
    } finally {
      // A code that worked but a password that didn't save: sign out again,
      // so a new code can be asked for.
      if (signedIn) await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      holdSignIn(false);
      setLoading(false);
    }
  };

  const askForCode = (address: string) => {
    setCodeFor(address);
    setCode("");
    setWait(RESEND_AFTER);
    AsyncStorage.setItem(
      PENDING,
      JSON.stringify({ email: address, at: Date.now() }),
    ).catch(() => {});
  };

  const leaveCode = (toSignUp: boolean) => {
    setCodeFor(null);
    setCode("");
    setError(null);
    setNotice(null);
    setIsSignUp(toSignUp);
    AsyncStorage.removeItem(PENDING).catch(() => {});
  };

  const verify = async () => {
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(token)) {
      setError("Enter the code from the email (6 digits).");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      let r = await supabase.auth.verifyOtp({
        email: codeFor!,
        token,
        type: "email",
      });
      if (r.error) {
        const again = await supabase.auth.verifyOtp({
          email: codeFor!,
          token,
          type: "signup",
        });
        if (!again.error) r = again;
      }
      if (r.error) throw r.error;
      AsyncStorage.removeItem(PENDING).catch(() => {});
      // Signed in: _layout.tsx swaps to the app by itself.
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (wait > 0 || !codeFor) return;
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: codeFor,
      });
      if (error) throw error;
      setNotice("A new code is on its way. Use the newest email.");
      setWait(RESEND_AFTER);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (e: any) {
      setError(
        authMessage(e) || "Google sign-in did not work. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async () => {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (isSignUp) {
      const weak = passwordProblem(password);
      if (weak) {
        setError(weak);
        return;
      }
    }
    setError(null);
    setNotice(null);
    setLoading(true);
    const address = email.trim().toLowerCase();
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          // Only used if the email still carries a link instead of a code.
          options: { emailRedirectTo: `${API_URL}/auth/confirmed` },
        });
        if (error) throw error;
        if (signUpWasDuplicate(data)) {
          setIsSignUp(false);
          setNotice(ALREADY_REGISTERED);
          return;
        }
        if (data.session) return; // confirmation switched off: already signed in
        askForCode(address);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: address,
          password,
        });
        if (error) {
          if (isUnconfirmed(error)) {
            await supabase.auth
              .resend({ type: "signup", email: address })
              .catch(() => {});
            askForCode(address);
            setNotice(
              "Your email is not confirmed yet. We sent you a new code.",
            );
            return;
          }
          throw error;
        }
        // The session change swaps _layout.tsx over to the tabs.
      }
    } catch (e) {
      const m = authMessage(e);
      if (m === ALREADY_REGISTERED) {
        setIsSignUp(false);
        setNotice(m);
      } else setError(m);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior="padding"
    >
      <LinearGradient
        colors={["#D7E7FF", "#EEF5FF", colors.bg]}
        locations={[0, 0.45, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <LogoMark size={76} />
          <Text style={styles.appName}>GlycoVision</Text>
          <Text style={styles.tagline}>
            Your diabetes companion: meals, sugar and insulin in one place.
          </Text>
          <View style={styles.features}>
            {[
              { icon: "scan" as const, t: "Scan meals" },
              { icon: "water" as const, t: "Track sugar" },
              { icon: "calculator" as const, t: "Dose estimate" },
            ].map((f) => (
              <View key={f.t} style={styles.feature}>
                <View style={styles.featureIcon}>
                  <Ionicons name={f.icon} size={18} color={colors.primary} />
                </View>
                <Text style={styles.featureText}>{f.t}</Text>
              </View>
            ))}
          </View>
        </View>

        {codeFor ? (
          <View style={styles.card}>
            <View style={styles.codeIcon}>
              <Ionicons
                name="mail-open-outline"
                size={28}
                color={colors.primary}
              />
            </View>
            <Text style={styles.title} accessibilityRole="header">
              Enter your code
            </Text>
            <Text style={styles.body}>
              We sent a code to{" "}
              <Text style={{ fontWeight: "800", color: colors.text }}>
                {codeFor}
              </Text>
              . It can take a minute to arrive. Check Spam or Promotions too.
            </Text>
            {notice ? (
              <View style={styles.noticeRow} accessibilityLiveRegion="polite">
                <Ionicons
                  name="information-circle"
                  size={18}
                  color={colors.primary}
                />
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}
            <TextInput
              style={styles.codeInput}
              value={code}
              onChangeText={(t) => {
                setCode(t.replace(/[^0-9]/g, ""));
                setError(null);
              }}
              keyboardType="number-pad"
              maxLength={8}
              autoFocus
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              placeholder="••••••"
              placeholderTextColor={colors.textFaint}
              onSubmitEditing={verify}
              accessibilityLabel="Code from the email"
            />
            {error ? (
              <View style={styles.errorRow} accessibilityLiveRegion="polite">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={colors.dangerText}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <Button
              label="Confirm and continue"
              icon="checkmark"
              onPress={verify}
              loading={loading}
              style={{ marginTop: 16 }}
            />
            <Pressable
              onPress={resend}
              disabled={wait > 0 || loading}
              style={styles.switch}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.switchLink,
                  wait > 0 && { color: colors.textFaint },
                ]}
              >
                {wait > 0 ? `Send a new code in ${wait} s` : "Send a new code"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => continueAfterLink(false)}
              disabled={loading}
              style={styles.linkRow}
              accessibilityRole="button"
            >
              <Text style={styles.linkRowText}>
                Got a link instead of a code? Tap it, come back, then{" "}
                <Text style={styles.switchLink}>continue</Text>
              </Text>
            </Pressable>
            <View style={styles.codeLinks}>
              <Pressable
                onPress={() => leaveCode(true)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text style={styles.smallLink}>Use a different email</Text>
              </Pressable>
              <Pressable
                onPress={() => leaveCode(false)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text style={styles.smallLink}>Back to log in</Text>
              </Pressable>
            </View>
          </View>
        ) : forgot ? (
          <View style={styles.card}>
            <View style={styles.codeIcon}>
              <Ionicons name="key-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.title} accessibilityRole="header">
              Reset your password
            </Text>
            {!resetFor ? (
              <>
                <Text style={styles.body}>
                  Enter the email you signed up with. We will send you a code to set a new password.
                </Text>
                <Text style={[styles.label, { marginTop: 16 }]}>Email</Text>
                <Field
                  icon="mail-outline"
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    setError(null);
                  }}
                  onSubmitEditing={sendResetCode}
                  accessibilityLabel="Email"
                />
              </>
            ) : (
              <>
                <Text style={styles.body}>
                  If <Text style={{ fontWeight: "800", color: colors.text }}>{resetFor}</Text> has an account, a code
                  is on its way. Check Spam or Promotions too.
                </Text>
                {notice ? (
                  <View style={styles.noticeRow} accessibilityLiveRegion="polite">
                    <Ionicons name="information-circle" size={18} color={colors.primary} />
                    <Text style={styles.noticeText}>{notice}</Text>
                  </View>
                ) : null}
                <TextInput
                  style={styles.codeInput}
                  value={code}
                  onChangeText={(t) => {
                    setCode(t.replace(/[^0-9]/g, ""));
                    setError(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={8}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  placeholder="••••••"
                  placeholderTextColor={colors.textFaint}
                  accessibilityLabel="Code from the email"
                />
                <Text style={styles.label}>New password</Text>
                <Field
                  icon="lock-closed-outline"
                  placeholder="At least 8 characters, with a number"
                  secureTextEntry={!showPassword}
                  autoComplete="new-password"
                  value={newPassword}
                  onChangeText={(t) => {
                    setNewPassword(t);
                    setError(null);
                  }}
                  onSubmitEditing={saveNewPassword}
                  accessibilityLabel="New password"
                  right={
                    <Pressable
                      onPress={() => setShowPassword((v) => !v)}
                      hitSlop={12}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                    >
                      <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={22} color={colors.textMuted} />
                    </Pressable>
                  }
                />
              </>
            )}
            {error ? (
              <View style={styles.errorRow} accessibilityLiveRegion="polite">
                <Ionicons name="alert-circle" size={18} color={colors.dangerText} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <Button
              label={resetFor ? "Save new password" : "Send me a code"}
              icon={resetFor ? "checkmark" : "mail-outline"}
              onPress={resetFor ? saveNewPassword : sendResetCode}
              loading={loading}
              style={{ marginTop: 18 }}
            />
            {resetFor ? (
              <Pressable onPress={sendResetCode} disabled={wait > 0 || loading} style={styles.switch} accessibilityRole="button">
                <Text style={[styles.switchLink, wait > 0 && { color: colors.textFaint }]}>
                  {wait > 0 ? `Send a new code in ${wait} s` : "Send a new code"}
                </Text>
              </Pressable>
            ) : null}
            <Pressable onPress={closeForgot} style={styles.switch} accessibilityRole="button">
              <Text style={styles.smallLink}>Back to log in</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title} accessibilityRole="header">
              {isSignUp ? "Create your account" : "Welcome back"}
            </Text>
            {notice ? (
              <View
                style={[styles.noticeRow, { marginBottom: 6 }]}
                accessibilityLiveRegion="polite"
              >
                <Ionicons
                  name="information-circle"
                  size={18}
                  color={colors.primary}
                />
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}

            <Text style={styles.label}>Email</Text>
            <Field
              icon="mail-outline"
              placeholder="you@example.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                setError(null);
              }}
              accessibilityLabel="Email"
            />

            <Text style={styles.label}>Password</Text>
            <Field
              icon="lock-closed-outline"
              placeholder={isSignUp ? "At least 8 characters, with a number" : "Your password"}
              secureTextEntry={!showPassword}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                setError(null);
              }}
              onSubmitEditing={handleAuth}
              accessibilityLabel="Password"
              right={
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={22}
                    color={colors.textMuted}
                  />
                </Pressable>
              }
            />

            {!isSignUp ? (
              <Pressable onPress={openForgot} hitSlop={8} style={styles.forgot} accessibilityRole="button">
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>
            ) : null}

            {error ? (
              <View style={styles.errorRow} accessibilityLiveRegion="polite">
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={colors.dangerText}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Button
              label={isSignUp ? "Create account" : "Log in"}
              onPress={handleAuth}
              loading={loading}
              style={{ marginTop: 18 }}
            />
            {google ? (
              <Button
                label="Continue with Google"
                icon="logo-google"
                variant="secondary"
                onPress={handleGoogle}
                disabled={loading}
                style={{ marginTop: 10 }}
              />
            ) : null}

            <Pressable
              onPress={() => {
                setIsSignUp(!isSignUp);
                setError(null);
                setNotice(null);
              }}
              style={styles.switch}
              accessibilityRole="button"
            >
              <Text style={styles.switchText}>
                {isSignUp
                  ? "Already have an account? "
                  : "New to GlycoVision? "}
                <Text style={styles.switchLink}>
                  {isSignUp ? "Log in" : "Create an account"}
                </Text>
              </Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.footer}>
          Research prototype. GlycoVision supports, but does not replace, your
          care team.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 20 },
  brand: { alignItems: "center", marginBottom: 26 },
  appName: {
    marginTop: 14,
    fontSize: 30,
    fontWeight: "800",
    color: colors.text,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 15.5,
    color: colors.textMuted,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 22,
    maxWidth: 300,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  features: { flexDirection: "row", gap: 10, marginTop: 18 },
  feature: { alignItems: "center", gap: 6, width: 96 },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  featureText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textMuted,
    textAlign: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 14,
  },
  label: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.textMuted,
    marginBottom: 8,
    marginTop: 8,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.input,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    color: colors.text,
    paddingVertical: 12,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 14.5,
    color: colors.dangerText,
    fontWeight: "600",
  },
  switch: { alignItems: "center", paddingVertical: 14, marginTop: 4 },
  switchText: { fontSize: 15, color: colors.textMuted },
  switchLink: { fontWeight: "800", color: colors.primary },
  body: {
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.textMuted,
    marginTop: -6,
  },
  codeIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  codeInput: {
    marginTop: 16,
    backgroundColor: colors.input,
    borderRadius: radius.md,
    minHeight: 62,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 8,
    textAlign: "center",
    color: colors.text,
  },
  linkRow: { paddingVertical: 8, marginBottom: 6 },
  linkRowText: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: "center" },
  forgot: { alignSelf: "flex-end", paddingTop: 10 },
  forgotText: { fontSize: 14.5, fontWeight: "700", color: colors.primary },
  codeLinks: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  smallLink: { fontSize: 14.5, fontWeight: "700", color: colors.textMuted },
  noticeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 14.5,
    color: colors.text,
    fontWeight: "600",
    lineHeight: 20,
  },
  footer: {
    fontSize: 13,
    color: colors.textFaint,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 19,
  },
});
