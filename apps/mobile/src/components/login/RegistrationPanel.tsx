import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { registerWithEmail, resendVerification, identityError } from '../../services/MobileIdentity';
import Button from '../ui/Button';
import { form, NoticeBox, LoginNotice } from './LoginCard';
import { theme, UI_KIEU } from '../../theme';

export default function RegistrationPanel({ visible, onClose, onRegistered }: {
  visible: boolean; onClose: () => void; onRegistered: (email: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState<LoginNotice | null>(null);
  const close = () => { if (!busy) { setPassword(''); setConfirmation(''); setSent(false); setNotice(null); onClose(); } };
  async function submit() {
    if (busy) return;
    if (!fullName.trim() || fullName.trim().length > 100 || !email.trim()) {
      setNotice({ tone: 'danger', title: 'Kiểm tra thông tin', message: 'Nhập họ tên (tối đa 100 ký tự) và email.' }); return;
    }
    if (password.length < 8 || password !== confirmation) {
      setNotice({ tone: 'danger', title: 'Kiểm tra mật khẩu', message: 'Dùng ít nhất 8 ký tự và nhập lại mật khẩu giống nhau.' }); return;
    }
    setBusy(true); setNotice(null);
    try { await registerWithEmail(email, password, fullName); setSent(true); setPassword(''); setConfirmation(''); }
    catch (error) { setNotice({ tone: 'danger', title: 'Chưa đăng ký được', message: identityError(error) }); }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true); setNotice(null);
    try { await resendVerification(); setNotice({ tone: 'ok', title: 'Đã gửi lại', message: 'Kiểm tra cả thư mục spam.' }); }
    catch (error) { setNotice({ tone: 'danger', title: 'Chưa gửi được', message: identityError(error) }); }
    finally { setBusy(false); }
  }
  const field = (label: string, a11y: string, value: string, onChange: (v: string) => void, extra: object) => <View style={form.field}>
    <Text style={form.label}>{label}</Text>
    <TextInput accessibilityLabel={a11y} style={form.input} value={value} onChangeText={onChange} editable={!busy} placeholderTextColor={theme.colors.inkSubtle} {...extra} />
  </View>;
  return <Modal visible={visible} animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={form.card}>
            <View style={s.head}>
              <Text accessibilityRole="header" style={[form.h2, { flex: 1 }]}>{sent ? 'Kiểm tra email của bạn' : 'Bắt đầu cùng đội ngũ'}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Đóng đăng ký" onPress={close} disabled={busy} style={form.iconButton}>
                <X size={22} color={theme.colors.ink} />
              </TouchableOpacity>
            </View>
            <Text style={s.description}>{sent
              ? `Mở email xác minh gửi tới ${email}. Sau khi xác minh, quay lại đăng nhập bằng email và mật khẩu vừa tạo.`
              : 'Tạo tài khoản nhân viên. Mã nhân viên được hệ thống cấp; quyền quản lý do quản trị viên phân công.'}</Text>
            {notice ? <NoticeBox notice={notice} /> : null}
            {!sent ? <>
              {field('Họ và tên', 'Họ và tên', fullName, setFullName, { maxLength: 100, autoComplete: 'name' })}
              {field('Email', 'Email đăng ký', email, setEmail, { maxLength: 254, autoCapitalize: 'none', keyboardType: 'email-address', autoComplete: 'email' })}
              {field('Mật khẩu · ít nhất 8 ký tự', 'Mật khẩu đăng ký', password, setPassword, { secureTextEntry: true, autoComplete: 'new-password' })}
              {field('Nhập lại mật khẩu', 'Nhập lại mật khẩu', confirmation, setConfirmation, { secureTextEntry: true, autoComplete: 'new-password' })}
              <Button size="lg" title={busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'} disabled={busy} onPress={submit} pearl={UI_KIEU === 'd'} />
              <Text style={form.note}>Nút "Quay lại" của Android cũng đóng đăng ký; mật khẩu đã gõ bị xoá khi đóng.</Text>
            </> : <>
              <Button size="lg" title="Đã xác minh · Về đăng nhập" onPress={() => { setSent(false); setNotice(null); onRegistered(email.trim()); }} pearl={UI_KIEU === 'd'} />
              <Button variant="secondary" title={busy ? 'Đang gửi…' : 'Gửi lại email xác minh'} disabled={busy} onPress={resend} />
            </>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.canvas },
  content: { padding: theme.spacing.md, paddingBottom: theme.spacing.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  description: { ...theme.typography.body, color: theme.colors.inkMuted },
});
