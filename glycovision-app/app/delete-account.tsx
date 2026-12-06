// app/delete-account.tsx
//
// Delete the account and every piece of data, for good. Says exactly what
// goes, offers a copy first, and needs DELETE typed plus one last "Delete"
// so it can't happen by accident. The same email can sign up again later.

import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { Text, TextInput } from '@/components/ui/Typography';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/Bits';
import { colors, radius } from '@/constants/theme';
import { deleteEverything, downloadMyData } from '@/lib/account';
import { useOffline } from '@/lib/offline';
import { plainMessage } from '@/lib/errors';
import { haptic } from '@/lib/haptics';

const GONE: [React.ComponentProps<typeof Ionicons>['name'], string][] = [
  ['water-outline', 'Every blood sugar reading, meal and insulin dose'],
  ['medkit-outline', 'Your medicines, doses taken and reminders'],
  ['footsteps-outline', 'Steps, heart rate, sleep, weight, blood pressure and other numbers'],
  ['mic-outline', 'Voice check results and your voice baseline'],
  ['person-outline', 'Your profile: name, diabetes type, body details and ratios'],
  ['key-outline', 'Your login: this email and password stop working'],
];

export default function DeleteAccountScreen() {
  const net = useOffline();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState<'copy' | 'delete' | null>(null);
  const ready = word.trim().toUpperCase() === 'DELETE';

  const copy = async () => {
    setBusy('copy');
    try {
      await downloadMyData();
    } catch (e) {
      Alert.alert('Could not prepare your data', plainMessage(e, 'Check your internet and try again.'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await deleteEverything();
      haptic.success();
      // Signed out: the app shows the login screen with a message.
    } catch (e) {
      setBusy(null);
      Alert.alert(
        'Your account was not deleted',
        plainMessage(e, 'Something went wrong, so nothing was deleted. Check your internet and try again.'),
      );
    }
  };

  const ask = () => {
    haptic.warning();
    Alert.alert(
      'Delete your account for good?',
      'All your data and your login will be deleted now. This can’t be undone.',
      [
        { text: 'Keep my account', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: remove },
      ],
    );
  };

  return (
    <Screen
      title="Delete account"
      subtitle="Remove your account and all your data."
      right={
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
      }
    >
      <SectionHeader title="What will be deleted" />
      <Card>
        {GONE.map(([icon, text]) => (
          <View key={text} style={styles.row}>
            <Ionicons name={icon} size={20} color={colors.dangerText} />
            <Text style={styles.body}>{text}</Text>
          </View>
        ))}
        <Text style={styles.caption}>
          Everything is removed from our database and from this phone. Nothing is kept, so we can’t bring it back.
        </Text>
      </Card>

      <SectionHeader title="Coming back later" />
      <Card>
        <View style={styles.row}>
          <Ionicons name="refresh-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.body}>
            You can sign up again with the same email at any time. You will start with a new, empty account.
          </Text>
        </View>
        <View style={styles.row}>
          <Ionicons name="download-outline" size={20} color={colors.primary} />
          <Text style={styles.body}>Want your history? Download a copy first and keep it, or show it to your doctor.</Text>
        </View>
        <Button
          label="Download my data first"
          icon="download-outline"
          size="md"
          variant="secondary"
          onPress={copy}
          loading={busy === 'copy'}
          disabled={!!busy || net.offline}
          style={{ marginTop: 4 }}
        />
      </Card>

      <SectionHeader title="Delete" />
      <Card>
        {net.offline ? (
          <View style={styles.warn}>
            <Ionicons name="cloud-offline-outline" size={20} color={colors.warningText} />
            <Text style={styles.warnText}>You’re offline. Connect to the internet to delete your account.</Text>
          </View>
        ) : null}
        {net.waiting.length ? (
          <View style={styles.warn}>
            <Ionicons name="cloud-upload-outline" size={20} color={colors.warningText} />
            <Text style={styles.warnText}>
              {net.waiting.length} {net.waiting.length === 1 ? 'entry is' : 'entries are'} still on this phone, waiting to upload. They
              will be deleted too.
            </Text>
          </View>
        ) : null}
        <Text style={styles.label}>Type DELETE to confirm</Text>
        <TextInput
          style={styles.input}
          value={word}
          onChangeText={setWord}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={10}
          placeholder="DELETE"
          placeholderTextColor={colors.textFaint}
          accessibilityLabel="Type DELETE to confirm"
        />
        <Pressable
          onPress={ask}
          disabled={!ready || !!busy || net.offline}
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready || !!busy || net.offline }}
          style={[styles.danger, (!ready || !!busy || net.offline) && styles.dangerOff]}
        >
          <Ionicons name="trash-outline" size={20} color="#fff" />
          <Text style={styles.dangerText}>{busy === 'delete' ? 'Deleting…' : 'Delete my account for good'}</Text>
        </Pressable>
        <Button label="Keep my account" variant="ghost" size="md" onPress={() => router.back()} disabled={busy === 'delete'} style={{ marginTop: 6 }} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 12 },
  body: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.text },
  caption: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, marginTop: 2 },
  label: { fontSize: 14, fontWeight: '700', color: colors.textMuted, marginBottom: 6 },
  input: {
    backgroundColor: colors.input,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    minHeight: 54,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2,
    color: colors.text,
  },
  warn: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 12, marginBottom: 12 },
  warnText: { flex: 1, fontSize: 14.5, lineHeight: 20, color: colors.warningText },
  danger: {
    marginTop: 14,
    minHeight: 54,
    borderRadius: radius.md,
    backgroundColor: colors.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dangerOff: { opacity: 0.4 },
  dangerText: { fontSize: 16.5, fontWeight: '800', color: '#fff' },
});
