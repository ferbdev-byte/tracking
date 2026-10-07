import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TextInput, ScrollView, Alert, ActivityIndicator, Image, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Save, Lock, User, Mail, Phone, Camera } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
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
  
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  
  const [avatarFile, setAvatarFile] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [loading, setLoading] = useState(false);

  // Sync state when profile changes
  React.useEffect(() => {
    if (visible && profile) {
      setFullName(profile.fullName || '');
      setEmail(profile.email || '');
      setPhone(profile.phone || '');
      setAvatarUrl(profile.avatarUrl || '');
      setOldPassword('');
      setNewPassword('');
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
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) return;

      const data: any = { fullName, email, phone };
      
      if (newPassword) {
        if (!oldPassword) {
          Alert.alert('Lỗi', 'Vui lòng nhập mật khẩu cũ để đổi mật khẩu mới');
          setLoading(false);
          return;
        }
        data.oldPassword = oldPassword;
        data.newPassword = newPassword;
      }

      // First upload avatar if a new one was selected
      if (avatarFile) {
        const formData = new FormData();
        const filename = avatarFile.uri.split('/').pop() || 'avatar.jpg';
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image`;

        formData.append('avatar', {
          uri: avatarFile.uri,
          name: filename,
          type
        } as any);

        const uploadRes = await axios.post(`${API_URL}/api/v1/auth/me/avatar`, formData, {
          headers: { 
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        });
        
        if (uploadRes.data?.avatarUrl) {
          data.avatarUrl = uploadRes.data.avatarUrl;
        }
      } else {
        // If no new file, keep the existing text url
        data.avatarUrl = avatarUrl;
      }

      await axios.put(`${API_URL}/api/v1/auth/me`, data, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      Alert.alert('Thành công', 'Đã cập nhật hồ sơ thành công');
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
            <X size={24} color={theme.colors.textPrimary} />
          </AnimatedButton>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          
          {/* Thông tin cơ bản */}
          <Text style={styles.sectionTitle}>THÔNG TIN CÁ NHÂN</Text>
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><User size={20} color={theme.colors.textSecondary} /></View>
            <TextInput
              style={styles.input}
              placeholder="Họ và tên"
              placeholderTextColor={theme.colors.textTertiary}
              value={fullName}
              onChangeText={setFullName}
            />
          </View>
          
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Mail size={20} color={theme.colors.textSecondary} /></View>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor={theme.colors.textTertiary}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Phone size={20} color={theme.colors.textSecondary} /></View>
            <TextInput
              style={styles.input}
              placeholder="Số điện thoại"
              placeholderTextColor={theme.colors.textTertiary}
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
                <Image source={{ uri: avatarUrl }} style={styles.avatarPreview} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Camera size={32} color={theme.colors.textTertiary} />
                  <Text style={styles.avatarPlaceholderText}>Tải ảnh lên</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Đổi mật khẩu */}
          <Text style={[styles.sectionTitle, { marginTop: 24 }]}>ĐỔI MẬT KHẨU (TÙY CHỌN)</Text>
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Lock size={20} color={theme.colors.textSecondary} /></View>
            <TextInput
              style={styles.input}
              placeholder="Mật khẩu cũ"
              placeholderTextColor={theme.colors.textTertiary}
              value={oldPassword}
              onChangeText={setOldPassword}
              secureTextEntry
            />
          </View>
          
          <View style={styles.inputGroup}>
            <View style={styles.inputIcon}><Lock size={20} color={theme.colors.textSecondary} /></View>
            <TextInput
              style={styles.input}
              placeholder="Mật khẩu mới"
              placeholderTextColor={theme.colors.textTertiary}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
            />
          </View>

        </ScrollView>

        <View style={styles.footer}>
          <AnimatedButton 
            style={[styles.saveBtn, loading && { opacity: 0.7 }]} 
            onPress={handleSave}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={theme.colors.textPrimary} />
            ) : (
              <>
                <Save size={20} color={theme.colors.textPrimary} />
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
    paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.04)',
    position: 'relative'
  },
  title: { ...theme.typography.h3, color: theme.colors.textPrimary },
  closeBtn: { position: 'absolute', right: 16, padding: 8 },
  scrollContent: { padding: 24, paddingBottom: 60 },
  sectionTitle: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 12, letterSpacing: 1 },
  inputGroup: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.04)',
    borderRadius: theme.radius.lg,
    marginBottom: 12, overflow: 'hidden'
  },
  inputIcon: { padding: 16, borderRightWidth: 1, borderRightColor: 'rgba(0,0,0,0.04)' },
  input: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 16,
    color: theme.colors.textPrimary, ...theme.typography.bodyLg
  },
  footer: {
    padding: 24, borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.04)',
    backgroundColor: theme.colors.background
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12,
    paddingVertical: 16, borderRadius: theme.radius.xl,
  },
  saveBtnText: { ...theme.typography.h3, color: theme.colors.textPrimary, fontSize: 16 },
  avatarSection: { alignItems: 'center', marginBottom: 24, marginTop: 12 },
  avatarLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginBottom: 12, letterSpacing: 1, alignSelf: 'flex-start' },
  avatarUploadBtn: {
    width: 120, height: 120, borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.04)',
    justifyContent: 'center', alignItems: 'center',
    overflow: 'hidden', ...theme.shadows.soft
  },
  avatarPreview: { width: '100%', height: '100%' },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  avatarPlaceholderText: { ...theme.typography.caption, color: theme.colors.textTertiary }
});
