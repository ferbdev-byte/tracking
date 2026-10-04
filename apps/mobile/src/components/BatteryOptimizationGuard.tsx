/**
 * BatteryOptimizationGuard.tsx
 * Shows a one-time bottom sheet on Android prompting the user to disable
 * battery optimization (Doze mode) for reliable background GPS tracking.
 */
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Platform, Linking,
  Animated, Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BatteryCharging, X, Zap, AlertTriangle } from 'lucide-react-native';
import { BlurView } from 'expo-blur';
import { theme } from '../theme';

const STORAGE_KEY = 'battery_opt_prompt_dismissed';
const ANDROID_PACKAGE = 'com.tracking.mobile';
const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props { shiftActive: boolean; }

export default function BatteryOptimizationGuard({ shiftActive }: Props) {
  const [visible, setVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS !== 'android' || !shiftActive) return;
    (async () => {
      const dismissed = await AsyncStorage.getItem(STORAGE_KEY);
      if (!dismissed) setVisible(true);
    })();
  }, [shiftActive]);

  useEffect(() => {
    if (!visible) return;
    Animated.parallel([
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 65, friction: 11 }),
      Animated.timing(backdropAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [visible]);

  const dismiss = async (remember: boolean) => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: SCREEN_HEIGHT, duration: 250, useNativeDriver: true }),
      Animated.timing(backdropAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start(() => setVisible(false));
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

  if (!visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} pointerEvents="auto">
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => dismiss(false)} />
      </Animated.View>
      <Animated.View style={[styles.sheet, { transform: [{ translateY: slideAnim }] }]} pointerEvents="auto">
        <BlurView intensity={40} tint="dark" style={styles.sheetInner}>
          <View style={styles.handle} />
          <TouchableOpacity style={styles.closeBtn} onPress={() => dismiss(false)}>
            <X size={20} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <View style={styles.iconWrapper}>
            <BatteryCharging size={36} color={theme.colors.primary} />
          </View>
          <Text style={styles.title}>Cần tắt tiết kiệm pin</Text>
          <Text style={styles.subtitle}>
            Để GPS hoạt động liên tục khi tắt màn hình, hãy cho phép ứng dụng bỏ qua tối ưu hóa pin Android.
          </Text>
          <View style={styles.stepsBox}>
            {[
              'Nhấn "Mở cài đặt Pin" bên dưới',
              'Chọn "Cho phép" để loại trừ app',
              'GPS sẽ ghi nhận ngay cả khi màn hình tắt',
            ].map((s, i) => (
              <View key={i} style={styles.stepRow}>
                <View style={styles.stepDot}><Text style={styles.stepNum}>{i + 1}</Text></View>
                <Text style={styles.stepText}>{s}</Text>
              </View>
            ))}
          </View>
          <View style={styles.warningRow}>
            <AlertTriangle size={14} color={theme.colors.warning} />
            <Text style={styles.warningText}>
              Nếu bỏ qua, dashboard có thể hiển thị OFFLINE khi bạn vẫn đang làm việc.
            </Text>
          </View>
          <TouchableOpacity style={styles.primaryBtn} onPress={openBatterySettings} activeOpacity={0.85}>
            <Zap size={18} color="#fff" />
            <Text style={styles.primaryBtnText}>Mở cài đặt Pin</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => dismiss(true)}>
            <Text style={styles.secondaryBtnText}>Bỏ qua, không nhắc lại</Text>
          </TouchableOpacity>
        </BlurView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill as any, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  sheetInner: { padding: 24, paddingBottom: 40, backgroundColor: 'rgba(18,18,20,0.9)', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center' },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginBottom: 16 },
  closeBtn: { position: 'absolute', top: 20, right: 20, padding: 6 },
  iconWrapper: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(250,93,25,0.12)', justifyContent: 'center', alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: 'rgba(250,93,25,0.25)' },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary, marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 20, paddingHorizontal: 8 },
  stepsBox: { width: '100%', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16, padding: 16, gap: 12, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: theme.colors.primary, justifyContent: 'center', alignItems: 'center', marginTop: 1 },
  stepNum: { fontSize: 12, fontWeight: '800', color: '#fff' },
  stepText: { flex: 1, fontSize: 13, color: theme.colors.textSecondary, lineHeight: 20 },
  warningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: 'rgba(245,158,11,0.1)', borderRadius: 10, padding: 12, marginBottom: 20, width: '100%', borderWidth: 1, borderColor: 'rgba(245,158,11,0.2)' },
  warningText: { flex: 1, fontSize: 12, color: theme.colors.warning, lineHeight: 18 },
  primaryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: theme.colors.primary, borderRadius: 14, height: 52, width: '100%', marginBottom: 10 },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  secondaryBtn: { height: 40, justifyContent: 'center', alignItems: 'center' },
  secondaryBtnText: { fontSize: 13, color: theme.colors.textTertiary },
});
