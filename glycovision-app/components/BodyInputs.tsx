// components/BodyInputs.tsx
//
// Height in feet and inches or centimetres (most people in Pakistan know
// their height in feet), and date of birth from a calendar. Both hand back
// what the profile stores: height in cm and the birth year.

import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import { Text, TextInput } from "@/components/ui/Typography";
import { colors, radius, tabular } from "@/constants/theme";
import { cmFromFeet, dateLabel, feetFromCm } from "@/lib/body";
import { haptic } from "@/lib/haptics";

const UNIT_KEY = "gv.heightUnit";
type Unit = "ft" | "cm";

function Box({
  value,
  onChange,
  unit,
  label,
  max = 5,
}: {
  value: string;
  onChange: (t: string) => void;
  unit: string;
  label: string;
  max?: number;
}) {
  return (
    <View style={[styles.box, { flex: 1 }]}>
      <TextInput
        style={styles.input}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={onChange}
        maxLength={max}
        accessibilityLabel={label}
      />
      <Text style={styles.unit}>{unit}</Text>
    </View>
  );
}

/** Height. `cm` is the stored value as text; onChange gets cm as text ('' when incomplete). */
export function HeightField({
  cm,
  onChange,
}: {
  cm: string;
  onChange: (cm: string) => void;
}) {
  const [unit, setUnit] = useState<Unit>("ft");
  const [feet, setFeet] = useState("");
  const [inches, setInches] = useState("");
  const sent = useRef<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(UNIT_KEY)
      .then((u) => u === "cm" && setUnit("cm"))
      .catch(() => {});
  }, []);

  // A height loaded from the profile (not typed here) fills feet and inches.
  useEffect(() => {
    if (cm === sent.current) return;
    const f = feetFromCm(parseFloat(cm));
    setFeet(f ? String(f.feet) : "");
    setInches(f ? String(f.inches) : "");
  }, [cm]);

  const emit = (v: string) => {
    sent.current = v;
    onChange(v);
  };

  const fromFeet = (ft: string, inch: string) => {
    setFeet(ft);
    setInches(inch);
    const v = cmFromFeet(
      parseFloat(ft.replace(",", ".")),
      inch.trim() ? parseFloat(inch.replace(",", ".")) : 0,
    );
    emit(v === null ? "" : String(v));
  };

  const choose = (u: Unit) => {
    if (u === unit) return;
    haptic.tap();
    setUnit(u);
    AsyncStorage.setItem(UNIT_KEY, u).catch(() => {});
    if (u === "ft") {
      const f = feetFromCm(parseFloat(cm));
      setFeet(f ? String(f.feet) : "");
      setInches(f ? String(f.inches) : "");
    }
  };

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.label}>Height</Text>
        <View style={styles.toggle} accessibilityRole="radiogroup">
          {(["ft", "cm"] as Unit[]).map((u) => (
            <Pressable
              key={u}
              onPress={() => choose(u)}
              hitSlop={6}
              accessibilityRole="radio"
              accessibilityState={{ selected: unit === u }}
              accessibilityLabel={
                u === "ft" ? "Feet and inches" : "Centimetres"
              }
              style={[styles.toggleItem, unit === u && styles.toggleOn]}
            >
              <Text
                style={[styles.toggleText, unit === u && { color: "#fff" }]}
              >
                {u === "ft" ? "ft / in" : "cm"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {unit === "ft" ? (
        <View style={styles.row}>
          <Box
            value={feet}
            onChange={(t) => fromFeet(t, inches)}
            unit="ft"
            label="Height, feet"
            max={1}
          />
          <Box
            value={inches}
            onChange={(t) => fromFeet(feet, t)}
            unit="in"
            label="Height, inches"
            max={4}
          />
        </View>
      ) : (
        <Box
          value={cm}
          onChange={emit}
          unit="cm"
          label="Height in centimetres"
        />
      )}
    </View>
  );
}

/** Date of birth from a calendar. Only the year is stored; `year` is that year as text. */
export function BirthField({
  year,
  onChange,
}: {
  year: string;
  onChange: (year: string) => void;
}) {
  const [picked, setPicked] = useState<Date | null>(null);
  const [iosOpen, setIosOpen] = useState(false);
  const today = new Date();
  const start =
    picked ?? new Date(parseInt(year, 10) || today.getFullYear() - 30, 0, 1);

  const set = (d: Date) => {
    setPicked(d);
    onChange(String(d.getFullYear()));
  };

  const open = () => {
    haptic.tap();
    const limits = { maximumDate: today, minimumDate: new Date(1906, 0, 1) };
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: start,
        mode: "date",
        ...limits,
        onChange: (e: DateTimePickerEvent, d?: Date) => {
          if (e.type === "set" && d) set(d);
        },
      });
    } else {
      setIosOpen((v) => !v);
    }
  };

  const shown = picked ? dateLabel(picked) : year ? `Born in ${year}` : null;

  return (
    <View>
      <Text style={styles.label}>Date of birth</Text>
      <Pressable
        onPress={open}
        style={styles.box}
        accessibilityRole="button"
        accessibilityLabel={
          shown
            ? `Date of birth, ${shown}. Change`
            : "Choose your date of birth"
        }
      >
        <Text
          style={[
            styles.dateText,
            !shown && { color: colors.textFaint, fontWeight: "600" },
          ]}
          numberOfLines={1}
        >
          {shown ?? "Choose date"}
        </Text>
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
      </Pressable>
      {Platform.OS !== "android" && iosOpen ? (
        <DateTimePicker
          value={start}
          mode="date"
          display="spinner"
          maximumDate={today}
          minimumDate={new Date(1906, 0, 1)}
          onChange={(_e: DateTimePickerEvent, d?: Date) => d && set(d)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.textMuted,
    marginBottom: 8,
  },
  toggle: {
    flexDirection: "row",
    backgroundColor: colors.input,
    borderRadius: 999,
    padding: 3,
    marginBottom: 8,
  },
  toggleItem: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    minWidth: 56,
    alignItems: "center",
  },
  toggleOn: { backgroundColor: colors.primary },
  toggleText: { fontSize: 13.5, fontWeight: "800", color: colors.textMuted },
  row: { flexDirection: "row", gap: 10 },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  dateText: { flex: 1, fontSize: 17, fontWeight: "800", color: colors.text },
});
