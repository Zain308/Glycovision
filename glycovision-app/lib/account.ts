// lib/account.ts
//
// The person's own account: download a copy of everything, or delete it all.
// Used by the Delete account screen and Your data.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { SIGNED_OUT_KEY } from '@/lib/authErrors';
import { setBackground, setMoveReminders } from '@/lib/backgroundSync';
import { disconnectHealth } from '@/lib/healthConnect';
import { scheduleMedicines } from '@/lib/notifications';
import { stopRecorder } from '@/lib/stepRecorder';
import { supabase } from '@/lib/supabase';
import { deleteMyAccount, exportMyData } from '@/services/api';

/** Everything stored about this person, as one JSON file to save or share. */
export async function downloadMyData(): Promise<void> {
  const json = JSON.stringify(await exportMyData(), null, 1);
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'glycovision-my-data.json';
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, 'glycovision-my-data.json');
  file.create({ overwrite: true });
  file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your data' });
}

/**
 * Deletes the account on the server (every row, then the login), then
 * clears this phone and signs out. Throws, and changes nothing on the phone,
 * if the server part fails.
 */
export async function deleteEverything(): Promise<void> {
  await deleteMyAccount();
  // The server part is done. Stop everything that runs for this person.
  await Promise.all([
    stopRecorder(),
    disconnectHealth(),
    setBackground(false),
    setMoveReminders(false),
    scheduleMedicines([], true),
  ]).catch(() => {});
  // Every GlycoVision key on this phone: saved copies, the upload queue,
  // settings and reminders.
  const mine = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((k) => k.startsWith('gv.'));
  await AsyncStorage.multiRemove([...mine]).catch(() => {});
  // Tells the login screen what happened.
  await AsyncStorage.setItem(SIGNED_OUT_KEY, 'deleted').catch(() => {});
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}
