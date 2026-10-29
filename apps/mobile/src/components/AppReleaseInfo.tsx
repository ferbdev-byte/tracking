import React from 'react';
import { Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { theme } from '../theme';

export default function AppReleaseInfo() {
  return <View style={{ padding: 14, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, gap: 8 }}>
    <Text style={{ color: theme.colors.textPrimary, fontWeight: '700' }}>Phiên bản đang sử dụng</Text>
    <Text selectable style={{ color: theme.colors.textSecondary }}>Bản cài: {Updates.runtimeVersion || Constants.expoConfig?.version || 'Chưa xác định'}{'\n'}Bản cập nhật: {Updates.updateId?.slice(0, 8) || 'Bản đi kèm APK'}{'\n'}Ngày bản cập nhật: {Updates.createdAt ? Updates.createdAt.toLocaleDateString('vi-VN') : 'Theo bản cài'}</Text>
    <Text style={{ color: theme.colors.textSecondary }}>Cải tiến mới: bảo vệ phiên đăng nhập, quản lý riêng từng phiên và giảm dữ liệu nhạy cảm trong log. Quản lý phiên cần server đã bật hỗ trợ.</Text>
    <Text style={{ color: theme.colors.textSecondary }}>Không cần xóa dữ liệu app để cập nhật. Nếu bản mới gặp lỗi, giữ dữ liệu và gửi mã bản cập nhật cho IT; việc quay lại bản trước do IT phát hành.</Text>
  </View>;
}
