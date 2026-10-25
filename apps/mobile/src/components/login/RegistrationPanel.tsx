import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { registerWithEmail, resendVerification, identityError } from '../../services/MobileIdentity';

export default function RegistrationPanel({ visible, onClose, onRegistered }: {
  visible: boolean; onClose: () => void; onRegistered: (email: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const close = () => { if (!busy) { setPassword(''); setConfirmation(''); setSent(false); onClose(); } };
  async function submit() {
    if (busy) return;
    if (!fullName.trim() || fullName.trim().length > 100 || !email.trim()) {
      Alert.alert('Kiểm tra thông tin', 'Nhập họ tên (tối đa 100 ký tự) và email.'); return;
    }
    if (password.length < 8 || password !== confirmation) {
      Alert.alert('Kiểm tra mật khẩu', 'Dùng ít nhất 8 ký tự và nhập lại mật khẩu giống nhau.'); return;
    }
    setBusy(true);
    try { await registerWithEmail(email, password, fullName); setSent(true); setPassword(''); setConfirmation(''); }
    catch (error) { Alert.alert('Chưa đăng ký được', identityError(error)); }
    finally { setBusy(false); }
  }
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng đăng ký" onPress={close} disabled={busy} style={styles.close}>
            <Text style={styles.label}>Đóng ✕</Text>
          </TouchableOpacity>
          <Text style={styles.eyebrow}>FIELDPULSE · TÀI KHOẢN</Text>
          <Text style={styles.title}>{sent ? 'Kiểm tra email của bạn' : 'Bắt đầu cùng đội ngũ'}</Text>
          <Text style={styles.description}>{sent
            ? `Mở email xác minh gửi tới ${email}. Sau khi xác minh, quay lại đăng nhập bằng email và mật khẩu vừa tạo.`
            : 'Tạo tài khoản nhân viên. Mã nhân viên được hệ thống cấp; quyền quản lý do quản trị viên phân công.'}</Text>
          {!sent ? <>
            <Text style={styles.label}>Họ và tên</Text>
            <TextInput accessibilityLabel="Họ và tên" style={styles.input} value={fullName} onChangeText={setFullName} maxLength={100} editable={!busy} autoComplete="name" />
            <Text style={styles.label}>Email</Text>
            <TextInput accessibilityLabel="Email đăng ký" style={styles.input} value={email} onChangeText={setEmail} maxLength={254} editable={!busy} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <Text style={styles.label}>Mật khẩu · ít nhất 8 ký tự</Text>
            <TextInput accessibilityLabel="Mật khẩu đăng ký" style={styles.input} value={password} onChangeText={setPassword} secureTextEntry editable={!busy} autoComplete="new-password" />
            <Text style={styles.label}>Nhập lại mật khẩu</Text>
            <TextInput accessibilityLabel="Nhập lại mật khẩu" style={styles.input} value={confirmation} onChangeText={setConfirmation} secureTextEntry editable={!busy} autoComplete="new-password" />
            <TouchableOpacity accessibilityRole="button" onPress={submit} disabled={busy} style={styles.primary}>
              <Text style={styles.primaryText}>{busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</Text>
            </TouchableOpacity>
          </> : <>
            <TouchableOpacity accessibilityRole="button" style={styles.primary} onPress={() => { setSent(false); onRegistered(email.trim()); }}>
              <Text style={styles.primaryText}>Đã xác minh · Về đăng nhập</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.close} onPress={async () => {
              setBusy(true);
              try { await resendVerification(); Alert.alert('Đã gửi lại', 'Kiểm tra cả thư mục spam.'); }
              catch (error) { Alert.alert('Chưa gửi được', identityError(error)); }
              finally { setBusy(false); }
            }}><Text style={styles.label}>{busy ? 'Đang gửi…' : 'Gửi lại email xác minh'}</Text></TouchableOpacity>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10151e' },
  content: { padding: 24, paddingBottom: 40, gap: 12 },
  close: { minHeight: 48, justifyContent: 'center', alignItems: 'flex-end' },
  eyebrow: { color: '#f6a679', fontSize: 12, letterSpacing: 2, marginTop: 24 },
  title: { color: '#f5f7fa', fontSize: 30, fontWeight: '700' },
  description: { color: '#b4bfd0', lineHeight: 23, marginBottom: 12 },
  label: { color: '#d8dfeb', fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#465268', borderRadius: 14, padding: 14, color: '#f5f7fa', fontSize: 16, minHeight: 50 },
  primary: { minHeight: 52, borderRadius: 14, backgroundColor: '#f29363', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  primaryText: { color: '#171c24', fontWeight: '700', fontSize: 16 },
});
