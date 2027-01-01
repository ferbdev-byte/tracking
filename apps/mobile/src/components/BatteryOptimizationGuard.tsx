/**
 * BatteryOptimizationGuard.tsx
 * Shows a one-time bottom sheet on Android prompting the user to disable
 * battery optimization (Doze mode) for reliable background GPS tracking.
 * Closing with X / the scrim / Android back asks again next time; the two buttons remember.
 */
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Platform, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme, UI_KIEU } from '../theme';
import { Button, Sheet } from './ui';

const STORAGE_KEY = 'battery_opt_prompt_dismissed';
const ANDROID_PACKAGE = 'com.tracking.mobile';
const STEPS = ['Nhấn "Mở cài đặt Pin" bên dưới', 'Chọn "Cho phép" để loại trừ app', 'GPS sẽ ghi nhận ngay cả khi màn hình tắt'];

interface Props { shiftActive: boolean; }

export default function BatteryOptimizationGuard({ shiftActive }: Props) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android' || !shiftActive) return;
    (async () => {
      const dismissed = await AsyncStorage.getItem(STORAGE_KEY);
      if (!dismissed) setVisible(true);
    })();
  }, [shiftActive]);

  const dismiss = async (remember: boolean) => {
    setVisible(false);
    if (remember) await AsyncStorage.setItem(STORAGE_KEY, 'true');
  };

  const openBatterySettings = async () => {
    try {
      await Linking.sendIntent('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', [
        { key: 'android.provider.Settings.EXTRA_APP_PACKAGE', value: ANDROID_PACKAGE },
      ]);
    } catch {
      try {
        await Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
      } catch {
        await Linking.openSettings();
      }
    }
    dismiss(true);
  };

  return (
    <Sheet visible={visible} onClose={() => dismiss(false)} title="Cần tắt tiết kiệm pin" closeLabel="Đóng, nhắc lại lần sau">
      <View style={styles.body}>
        <Text style={styles.subtitle}>Để GPS hoạt động liên tục khi tắt màn hình, cho phép BLS HUB chạy không giới hạn pin (Không tối ưu).</Text>
        <View style={styles.steps}>
          {STEPS.map((step, i) => (
            <View key={step} style={styles.stepRow}>
              <View style={styles.stepDot}><Text style={styles.stepNum}>{i + 1}</Text></View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.warning}>Nếu bỏ qua, trạng thái có thể hiển thị OFFLINE khi bạn vẫn đang làm việc.</Text>
        <Button size="lg" title="Mở cài đặt Pin" onPress={openBatterySettings} pearl={UI_KIEU === 'd'} />
        <Button variant="secondary" title="Bỏ qua, không nhắc lại" onPress={() => dismiss(true)} />
      </View>
    </Sheet>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.sm },
  subtitle: { ...theme.typography.body, color: c.inkMuted },
  steps: { gap: theme.spacing.s3, padding: theme.spacing.s3, borderRadius: theme.radius.card, backgroundColor: c.surfaceSunken },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  stepDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.navy, alignItems: 'center', justifyContent: 'center' },
  stepNum: { ...theme.typography.captionBold, color: c.onNavy },
  stepText: { ...theme.typography.body, flex: 1, color: c.ink },
  warning: { ...theme.typography.body, color: c.warningText, backgroundColor: c.warningTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
});
