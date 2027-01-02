import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Alert, Image } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { getAuthToken } from '../services/TokenStorage';
import { theme, UI_HUONG, UI_KIEU } from '../theme';
import { Button, Sheet } from '../components/ui';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
// Kiểu D · Vòng Ngọc (B270-3): a round avatar, type roles that name their own face, "Lưu thay đổi" is the sheet's pearl button
const KIEU_D = UI_KIEU === 'd';

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
  profile: any;
  onSuccess: () => void;
}

export default function EditProfileModal({ visible, onClose, profile, onSuccess }: EditProfileModalProps) {
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  
  const [avatarFile, setAvatarFile] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Sync state when profile changes
  React.useEffect(() => {
    if (visible && profile) {
      setFullName(profile.fullName || '');
      setEmail(profile.email || '');
      setPhone(profile.phone || '');
      setAvatarUrl(profile.avatarUrl || '');
      setAvatarFile(null);
    }
  }, [visible, profile]);

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled) {
      setAvatarFile(result.assets[0]);
    }
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      setError('');
      const token = await getAuthToken();
      if (!token) return;

      // Step 1: PUT profile (name, email, phone) first
      const profileData: any = { fullName, email, phone };
      // Keep existing avatarUrl if no new file chosen
      if (!avatarFile) {
        profileData.avatarUrl = avatarUrl;
      }

      const authGeneration = getDeveloperGeneration();
      const updateRes = await axios.put(`${API_URL}/api/v1/auth/me`, profileData, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (authGeneration !== getDeveloperGeneration()) return;
      // Step 2: Persist to AsyncStorage immediately after profile save
      const currentUserStr = await AsyncStorage.getItem('user');
      const currentUser = currentUserStr ? JSON.parse(currentUserStr) : {};
      const serverUser = updateRes.data?.user ?? {};
      let newUser = { ...currentUser, ...serverUser, isDeveloper: false };
      await AsyncStorage.setItem('user', JSON.stringify(newUser));

      // Step 3: Upload avatar if a new one was selected
      if (avatarFile) {
        try {
          const uploadRes = await FileSystem.uploadAsync(
            `${API_URL}/api/v1/auth/me/avatar`,
            avatarFile.uri,
            {
              fieldName: 'avatar',
              httpMethod: 'POST',
              uploadType: FileSystem.FileSystemUploadType.MULTIPART as any,
              mimeType: 'image/jpeg',
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );

          if (uploadRes.status >= 200 && uploadRes.status < 300) {
            const uploadData = JSON.parse(uploadRes.body);
            if (uploadData?.avatarUrl) {
              if (authGeneration !== getDeveloperGeneration()) return;
              const updatedUser = {
                ...newUser,
                avatarUrl: uploadData.avatarUrl,
                avatarVersion: Date.now()
              };
              await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
            }
            Alert.alert('Thành công', 'Đã cập nhật hồ sơ và ảnh đại diện thành công');
          } else {
            let errorMsg = `Mã lỗi: ${uploadRes.status}`;
            try {
              const errBody = JSON.parse(uploadRes.body);
              if (errBody.error) errorMsg = errBody.error;
            } catch (e) {
              errorMsg += ` - ${uploadRes.body}`;
            }
            throw new Error(errorMsg);
          }
        } catch (_avatarErr: any) {
          const shortUri = avatarFile.uri.split('/').pop() || 'unknown';
          Alert.alert(
            'Lỗi tải ảnh',
            `Lưu thông tin thành công nhưng lỗi tải ảnh: ${_avatarErr.message}. File: ${shortUri}`
          );
        }
      } else {
        Alert.alert('Thành công', 'Đã cập nhật hồ sơ thành công');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      // The sheet stays open so the typed values are not lost.
      setError(err.response?.data?.error || 'Không thể cập nhật hồ sơ');
    } finally {
      setLoading(false);
    }
  };

  const preview = avatarFile ? avatarFile.uri : avatarUrl ? avatarUrl + (avatarUrl.includes('token=') ? '' : (avatarUrl.includes('?') ? '&' : '?') + 'v=' + (profile?.avatarVersion || '1')) : '';
  const words = String(fullName || profile?.username || 'U').trim().split(/\s+/);
  const initials = ((words[0]?.charAt(0) || 'U') + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  const input = (label: string, value: string, onChange: (v: string) => void, extra: object) => <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput style={styles.input} accessibilityLabel={label} placeholder={label} placeholderTextColor={theme.colors.inkSubtle} value={value} onChangeText={onChange} editable={!loading} {...extra} />
  </View>;

  // MS-103: Calm sheet; the close icon is ink on surface and Android back closes it (Sheet → Modal.onRequestClose).
  return (
    <Sheet visible={visible} onClose={onClose} title="Cập nhật hồ sơ" closeLabel="Đóng cập nhật hồ sơ">
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            {preview ? <Image accessibilityIgnoresInvertColors source={{ uri: preview }} style={styles.avatarPreview} /> : <Text style={styles.avatarText}>{initials}</Text>}
          </View>
          <View style={styles.grow}>
            <Text style={styles.rowTitle}>Ảnh đại diện</Text>
            <Text style={styles.caption}>{avatarFile ? 'Đã chọn ảnh mới — lưu để tải lên' : 'Chọn từ thư viện ảnh, cắt vuông; tối đa 5 MB'}</Text>
          </View>
          <Button variant="secondary" size="sm" title="Tải ảnh lên" disabled={loading} onPress={pickImage} accessibilityLabel="Chọn ảnh đại diện từ thư viện" />
        </View>

        <Text accessibilityRole="header" style={styles.sectionTitle}>Thông tin cá nhân</Text>
        {input('Họ và tên', fullName, setFullName, { maxLength: 100, autoComplete: 'name' })}
        {input('Email', email, setEmail, { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
        {input('Số điện thoại', phone, setPhone, { keyboardType: 'phone-pad', maxLength: 100, autoComplete: 'tel' })}

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Button title="Lưu thay đổi" accessibilityLabel="Lưu thay đổi hồ sơ" pearl={KIEU_D && UI_HUONG !== 'h'} loading={loading} onPress={handleSave} />
        <Text style={styles.caption}>Lưu thông tin trước, rồi tải ảnh. Nếu ảnh lỗi, thông tin vẫn được lưu và app báo lý do.</Text>
      </ScrollView>
    </Sheet>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  body: { gap: theme.spacing.s3, paddingBottom: theme.spacing.md },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  avatar: { width: 56, height: 56, borderRadius: KIEU_D ? 28 : 20, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarPreview: { width: '100%', height: '100%' },
  avatarText: KIEU_D ? { ...theme.typography.sectionTitle, color: c.navy } : { fontSize: 20, fontWeight: '600', color: c.navy },
  grow: { flex: 1, gap: 2 },
  rowTitle: KIEU_D ? { ...theme.typography.bodyLg, color: c.ink } : { ...theme.typography.body, fontWeight: '500', color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  sectionTitle: { ...theme.typography.overline, color: c.inkMuted, marginTop: theme.spacing.xs },
  field: { gap: 6 },
  label: { ...theme.typography.bodyStrong, color: c.ink },
  input: { ...(KIEU_D ? theme.typography.body : { fontSize: 16 }), minHeight: KIEU_D ? 52 : 48, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, color: c.ink, backgroundColor: c.surface },
  error: { ...theme.typography.body, color: c.dangerText, backgroundColor: c.dangerTint, padding: theme.spacing.s3, borderRadius: theme.radius.control },
});
