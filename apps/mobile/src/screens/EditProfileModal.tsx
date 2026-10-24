import { getDeveloperGeneration } from '../services/DeveloperAccessState';
import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, ScrollView, Alert, ActivityIndicator, Image, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Save, Lock, User, Mail, Phone, Camera } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import AnimatedButton from '../components/AnimatedButton';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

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
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể cập nhật hồ sơ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Cập nhật hồ sơ</Text>
          <AnimatedButton onPress={onClose} style={styles.closeBtn}>
            <X size={24} color={"#000000"} />
          </AnimatedButton>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          
          {/* Thông tin cơ bản */}
          <Text style={styles.sectionTitle}>THÔNG TIN CÁ NHÂN</Text>
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><User size={20} color={"#666666"} /></View>
            <TextInput
              style={styles.input}
              placeholder="Họ và tên"
              placeholderTextColor={"#999999"}
              value={fullName}
              onChangeText={setFullName}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Mail size={20} color={"#666666"} /></View>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={"#999999"}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Phone size={20} color={"#666666"} /></View>
            <TextInput
              style={styles.input}
              placeholder="Số điện thoại"
              placeholderTextColor={"#999999"}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.avatarSection}>
            <Text style={styles.avatarLabel}>Ảnh đại diện</Text>
            <TouchableOpacity style={styles.avatarUploadBtn} onPress={pickImage}>
              {avatarFile ? (
                <Image source={{ uri: avatarFile.uri }} style={styles.avatarPreview} />
              ) : avatarUrl ? (
                <Image source={{ uri: avatarUrl + (avatarUrl.includes('token=') ? '' : (avatarUrl.includes('?') ? '&' : '?') + 'v=' + (profile?.avatarVersion || '1')) }} style={styles.avatarPreview} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Camera size={32} color={"#999999"} />
                  <Text style={styles.avatarPlaceholderText}>Tải ảnh lên</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Đổi mật khẩu */}

        </ScrollView>

        <View style={styles.footer}>
          <AnimatedButton 
            style={[styles.saveBtn, loading && { opacity: 0.7 }]} 
            onPress={handleSave}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Lưu thay đổi hồ sơ"
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Save size={20} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>LƯU THAY ĐỔI</Text>
              </>
            )}
          </AnimatedButton>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    position: 'relative'
  },
  title: { ...theme.typography.h3, color: theme.colors.textPrimary },
  closeBtn: { position: 'absolute', right: 16, padding: 8, minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 20, paddingBottom: 60 },
  sectionTitle: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 10, letterSpacing: 1, fontWeight: '700' },
  inputGroup: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1, borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.lg,
    marginBottom: 14, overflow: 'hidden'
  },
  inputIcon: { paddingHorizontal: 16, paddingVertical: 14, borderRightWidth: 1, borderRightColor: theme.colors.border },
  input: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 14,
    ...theme.typography.bodyLg,
    color: theme.colors.textPrimary,
    minHeight: 52
  },
  footer: {
    padding: 20, borderTopWidth: 1, borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10,
    paddingVertical: 16, borderRadius: theme.radius.lg, minHeight: 52
  },
  saveBtnText: { ...theme.typography.h3, color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  avatarSection: { alignItems: 'center', marginBottom: 20, marginTop: 10 },
  avatarLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 12, letterSpacing: 1, alignSelf: 'flex-start', fontWeight: '700' },
  avatarUploadBtn: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: theme.colors.surface,
    borderWidth: 1.5, borderColor: theme.colors.borderStrong,
    justifyContent: 'center', alignItems: 'center',
    overflow: 'hidden', ...theme.shadows.card
  },
  avatarPreview: { width: '100%', height: '100%' },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  avatarPlaceholderText: { ...theme.typography.caption, color: theme.colors.textSecondary, fontWeight: '600' }
});


