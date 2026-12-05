// components/ProfileGate.tsx
//
// After sign-in, before anything else: who the app is for, and the body
// details everything else needs (BMI, BMR, calories, the forecast). Shown
// until they are filled in. It never traps anyone: if the profile can't be
// loaded (no internet), the app opens and asks again next time.

import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AudioModule } from "expo-audio";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text, TextInput } from "@/components/ui/Typography";
import { Button } from "@/components/ui/Button";
import { BirthField, HeightField } from "@/components/BodyInputs";
import { colors, radius, tabular } from "@/constants/theme";
import { bmiFrom, bmiLabel, validateBody } from "@/lib/body";
import { setAutoVoice } from "@/lib/autoVoice";
import { plainMessage } from "@/lib/errors";
import { haptic } from "@/lib/haptics";
import { getProfile, updateProfile, type InsulinType } from "@/services/api";
import { missingProfile, NO_DIABETES } from "@/lib/profileCheck";

const WHO: { key: string; label: string; hint: string }[] = [
  {
    key: "Type 1",
    label: "Type 1 diabetes",
    hint: "Usually insulin from the start",
  },
  { key: "Type 2", label: "Type 2 diabetes", hint: "Tablets, insulin or diet" },
  {
    key: "Gestational",
    label: "Diabetes in pregnancy",
    hint: "Gestational diabetes",
  },
  {
    key: "Other",
    label: "Other or not sure",
    hint: "Ask your doctor which type",
  },
  {
    key: NO_DIABETES,
    label: "No diabetes",
    hint: "I want to track my health and activity",
  },
];
const INSULIN: { key: InsulinType; label: string; hint: string }[] = [
  { key: "rapid", label: "Rapid-acting", hint: "NovoRapid, Humalog, Apidra" },
  { key: "regular", label: "Regular", hint: "Actrapid, Humulin R" },
  { key: "premixed", label: "Premixed", hint: "Mixtard, NovoMix, 70/30" },
  { key: "other", label: "Not sure", hint: "Ask your doctor" },
];

function Choice<T extends string | boolean>({
  value,
  options,
  onChange,
}: {
  value: T | null;
  options: { key: T; label: string; hint?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.choices}>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <Pressable
            key={String(o.key)}
            onPress={() => {
              haptic.tap();
              onChange(o.key);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.hint ? `${o.label}, ${o.hint}` : o.label}
            style={[styles.choice, on && styles.choiceOn]}
          >
            <Text style={[styles.choiceText, on && { color: "#fff" }]}>
              {o.label}
            </Text>
            {o.hint ? (
              <Text style={[styles.choiceHint, on && { color: "#DCE9FF" }]}>
                {o.hint}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ProfileGate() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [year, setYear] = useState("");
  const [sex, setSex] = useState<"male" | "female" | null>(null);
  const [takes, setTakes] = useState<boolean | null>(null);
  const [type, setType] = useState<InsulinType | null>(null);
  const [voice, setVoice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getProfile()
      .then((p) => {
        if (!missingProfile(p).length) return;
        setName(p.full_name ?? "");
        // A new account starts as "Type 1" in the database: only trust it
        // once the rest was filled in by the person.
        setWho(p.full_name && p.height_cm ? (p.diabetes_type ?? null) : null);
        setHeight(p.height_cm ? String(p.height_cm) : "");
        setWeight(p.weight_kg ? String(p.weight_kg) : "");
        setYear(p.birth_year ? String(p.birth_year) : "");
        setSex(p.sex ?? null);
        setTakes(p.mealtime_insulin ?? null);
        setType(p.insulin_type ?? null);
        setOpen(true);
      })
      .catch(() => {});
  }, []);

  const diabetic = who != null && who !== NO_DIABETES;
  const h = parseFloat(height.replace(",", "."));
  const w = parseFloat(weight.replace(",", "."));
  const y = parseInt(year, 10);
  const bmi = bmiFrom(h, w);

  const save = async () => {
    if (!name.trim()) return setError("Type your name.");
    if (!who) return setError("Choose who GlycoVision is for.");
    const body = validateBody({ height: h, weight: w, year: y, sex });
    if (body) return setError(body);
    if (diabetic && takes === null)
      return setError("Tell us if a doctor prescribed insulin at meals.");
    if (diabetic && takes && !type)
      return setError('Choose your mealtime insulin, or "Not sure".');
    setError(null);
    setSaving(true);
    try {
      await updateProfile({
        full_name: name.trim(),
        diabetes_type: who,
        height_cm: h,
        weight_kg: w,
        birth_year: y,
        sex: sex!,
        mealtime_insulin: diabetic && !!takes,
        ...(diabetic && takes && type ? { insulin_type: type } : {}),
      });
      if (voice) {
        const ok = (
          await AudioModule.requestRecordingPermissionsAsync().catch(() => ({
            granted: false,
          }))
        ).granted;
        await setAutoVoice(ok);
      }
      haptic.success();
      setOpen(false);
    } catch (e) {
      setError(
        plainMessage(e, "Could not save. Check your internet and try again."),
      );
    } finally {
      setSaving(false);
    }
  };

  const number = (
    label: string,
    unit: string,
    value: string,
    set: (v: string) => void,
    max = 5,
  ) => (
    <View style={{ flex: 1 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.box}>
        <TextInput
          style={styles.input}
          keyboardType="decimal-pad"
          value={value}
          onChangeText={(t) => {
            set(t);
            setError(null);
          }}
          maxLength={max}
          accessibilityLabel={unit ? `${label} in ${unit}` : label}
        />
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </View>
    </View>
  );

  return (
    <Modal visible={open} animationType="slide" onRequestClose={() => {}}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior="padding"
      >
        <ScrollView
          contentContainerStyle={{
            padding: 20,
            paddingTop: insets.top + 20,
            paddingBottom: insets.bottom + 32,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.icon}>
            <Ionicons
              name="person-circle-outline"
              size={34}
              color={colors.primary}
            />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Set up your profile
          </Text>
          <Text style={styles.sub}>
            It takes a minute. Your forecast, calories and advice are worked out
            from these answers.
          </Text>

          <Text style={styles.label}>Your name</Text>
          <View style={styles.box}>
            <TextInput
              style={[styles.input, { fontWeight: "600" }]}
              value={name}
              onChangeText={(t) => {
                setName(t);
                setError(null);
              }}
              placeholder="For example Ayesha Khan"
              placeholderTextColor={colors.textFaint}
              maxLength={120}
              autoCapitalize="words"
              accessibilityLabel="Your name"
            />
          </View>

          <Text style={styles.section}>Who is GlycoVision for?</Text>
          <Choice value={who} onChange={setWho} options={WHO} />

          <Text style={styles.section}>Your body</Text>
          <HeightField
            cm={height}
            onChange={(v) => {
              setHeight(v);
              setError(null);
            }}
          />
          <View style={[styles.row, { marginTop: 14 }]}>
            {number("Weight", "kg", weight, setWeight)}
            <View style={{ flex: 1.3 }}>
              <BirthField
                year={year}
                onChange={(v) => {
                  setYear(v);
                  setError(null);
                }}
              />
            </View>
          </View>
          <Text style={[styles.label, { marginTop: 14 }]}>Sex</Text>
          <Choice
            value={sex}
            onChange={setSex}
            options={[
              { key: "male", label: "Male" },
              { key: "female", label: "Female" },
            ]}
          />
          {bmi ? (
            <Text style={styles.bmi}>
              BMI {bmi.toFixed(1)}: {bmiLabel(bmi)}
            </Text>
          ) : null}

          {diabetic ? (
            <>
              <Text style={styles.section}>
                Has a doctor prescribed insulin at meals?
              </Text>
              <Choice
                value={takes}
                onChange={setTakes}
                options={[
                  { key: true, label: "Yes" },
                  { key: false, label: "No" },
                ]}
              />
              {takes ? (
                <>
                  <Text style={[styles.label, { marginTop: 14 }]}>
                    Which mealtime insulin?
                  </Text>
                  <Choice value={type} onChange={setType} options={INSULIN} />
                  {type && type !== "rapid" ? (
                    <Text style={styles.warn}>
                      Dose estimates only fit rapid-acting insulin, so none will
                      be shown. Everything else still works.
                    </Text>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}

          <Text style={styles.section}>Stress</Text>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Automatic voice checks</Text>
              <Text style={styles.switchText}>
                While GlycoVision is open, it listens for 8 seconds every 15
                minutes to check stress. A label shows when it listens.
                Recordings are deleted after analysis. You can turn this off in
                Fitness, Activity setup.
              </Text>
            </View>
            <Switch
              value={voice}
              onValueChange={setVoice}
              accessibilityLabel="Automatic voice checks"
            />
          </View>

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
            label="Save and continue"
            icon="checkmark"
            onPress={save}
            loading={saving}
            style={{ marginTop: 18 }}
          />
          <Text style={styles.foot}>
            You can change any of this later in Profile.
          </Text>
        </ScrollView>
        <View
          pointerEvents="none"
          style={[styles.statusStrip, { height: insets.top }]}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: { fontSize: 26, fontWeight: "800", color: colors.text },
  sub: {
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.textMuted,
    marginTop: 6,
    marginBottom: 20,
  },
  section: {
    fontSize: 17,
    fontWeight: "800",
    color: colors.text,
    marginTop: 24,
    marginBottom: 10,
  },
  label: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.textMuted,
    marginBottom: 8,
  },
  row: { flexDirection: "row", gap: 10 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.input,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 54,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    paddingVertical: 10,
    ...tabular,
  },
  unit: { fontSize: 13.5, fontWeight: "700", color: colors.textFaint },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    flexGrow: 1,
    minWidth: "45%",
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  choiceOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceText: { fontSize: 15, fontWeight: "700", color: colors.text },
  choiceHint: { fontSize: 13, color: colors.textFaint, marginTop: 1 },
  bmi: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary,
    marginTop: 12,
  },
  warn: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.warningText,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: 12,
    marginTop: 10,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  switchTitle: { fontSize: 15.5, fontWeight: "700", color: colors.text },
  switchText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.textMuted,
    marginTop: 3,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 16,
  },
  errorText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: "600",
    color: colors.dangerText,
  },
  statusStrip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.bg,
  },
  foot: {
    fontSize: 13.5,
    color: colors.textFaint,
    textAlign: "center",
    marginTop: 12,
  },
});
