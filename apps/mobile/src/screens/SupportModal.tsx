import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { BlurView } from 'expo-blur';
import { X, Send, Bug, Smartphone, Globe } from 'lucide-react-native';
import * as Updates from 'expo-updates';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
  profile: any;
}

export default function SupportModal({ visible, onClose, profile }: SupportModalProps) {
  const [bugDescription, setBugDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = () => {
    if (!bugDescription.trim()) {
      Alert.alert('Lỗi', 'Vui lòng mô tả lỗi hoặc góp ý của bạn trước khi gửi.');
      return;
    }

    setLoading(true);
    // Simulate API call for bug reporting
    setTimeout(() => {
      setLoading(false);
      setBugDescription('');
      Alert.alert(
        'Thành công 🎉', 
        'Cảm ơn bạn! Báo cáo lỗi của bạn đã được gửi đến nhóm phát triển.',
        [{ text: 'Đóng', onPress: onClose }]
      );
    }, 1200);
  };

  const getSystemInfo = () => {
    return [
      { label: 'Người báo cáo', value: profile?.fullName || profile?.username || 'Unknown' },
      { label: 'Hệ điều hành', value: `${Platform.OS.toUpperCase()} ${Platform.Version}` },
      { label: 'Kênh cập nhật', value: Updates.channel || 'development' },
      { label: 'Mã phiên bản (OTA)', value: Updates.isEmbeddedLaunch ? 'Bản gốc (APK/IPA)' : (Updates.updateId ? Updates.updateId.substring(0,8) : 'Không có') },
    ];
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <BlurView intensity={20} tint="light" style={styles.overlay}>
          <View style={styles.modalContent}>
            
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <Bug size={24} color={theme.colors.primary} />
                <Text style={styles.title}>Hỗ trợ & Báo lỗi</Text>
              </View>
              <AnimatedButton onPress={onClose} style={styles.closeBtn}>
                <X size={24} color={theme.colors.textSecondary} />
              </AnimatedButton>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              
              <View style={styles.infoBox}>
                <Text style={styles.infoTitle}>THÔNG TIN HỆ THỐNG GỬI KÈM</Text>
                {getSystemInfo().map((info, idx) => (
                  <View key={idx} style={styles.infoRow}>
                    <Text style={styles.infoLabel}>{info.label}</Text>
                    <Text style={styles.infoValue}>{info.value}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Mô tả chi tiết vấn đề / Góp ý</Text>
                <TextInput
                  style={styles.textArea}
                  placeholder="Bạn đang gặp khó khăn gì? Có tính năng nào hoạt động không đúng ý muốn không?"
                  placeholderTextColor={theme.colors.textTertiary}
                  value={bugDescription}
                  onChangeText={setBugDescription}
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                />
              </View>

            </ScrollView>

            <View style={styles.footer}>
              <AnimatedButton
                onPress={handleSubmit}
                disabled={loading}
                style={styles.submitBtn}
                accessibilityRole="button"
                accessibilityLabel="Gửi báo cáo hỗ trợ"
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.submitBtnText}>GỬI BÁO CÁO</Text>
                    <Send size={18} color="#FFFFFF" />
                  </>
                )}
              </AnimatedButton>
            </View>

          </View>
        </BlurView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1,
    borderColor: theme.colors.border,
    height: '85%',
    ...theme.shadows.float,
  },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: theme.spacing.xl,
    borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { ...theme.typography.h2, color: theme.colors.textPrimary },
  closeBtn: { padding: 4 },
  
  scrollContent: { padding: theme.spacing.xl, paddingBottom: 40 },
  
  infoBox: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    borderWidth: 1, borderColor: theme.colors.border,
    marginBottom: theme.spacing.xl,
  },
  infoTitle: { ...theme.typography.caption, color: theme.colors.primary, marginBottom: theme.spacing.md },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  infoLabel: { ...theme.typography.body, color: theme.colors.textSecondary },
  infoValue: { ...theme.typography.body, color: theme.colors.textPrimary, fontWeight: '600' },

  inputGroup: { gap: 8 },
  inputLabel: { ...theme.typography.bodyLg, color: theme.colors.textPrimary, fontWeight: '600' },
  textArea: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1, borderColor: theme.colors.border,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    ...theme.typography.body,
    color: theme.colors.textPrimary,
    minHeight: 140,
  },

  footer: {
    padding: theme.spacing.xl,
    borderTopWidth: 1, borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  submitBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12,
    paddingVertical: 16,
    borderRadius: theme.radius.lg,
    minHeight: 52,
  },
  submitBtnText: { ...theme.typography.h3, color: '#0E1119', fontSize: 15, fontWeight: '700' },
});
