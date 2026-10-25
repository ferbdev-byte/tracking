import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, RefreshControl, AppState, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar, Plus, X, Clock, FileText } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import DatePickerModal from '../components/DatePickerModal';
import { useFocusEffect } from '@react-navigation/native';
import FieldStatusBadge from '../components/FieldStatusBadge';
import FieldEmptyState from '../components/FieldEmptyState';
import Sheet from '../components/ui/Sheet';
import Skeleton from '../components/ui/Skeleton';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';

const LEAVE_TYPES: Record<string, string> = {
  'SICK': 'Nghỉ ốm',
  'ANNUAL': 'Nghỉ phép năm',
  'UNPAID': 'Nghỉ không lương',
  'OTHER': 'Khác'
};

const getErrorMsg = (e: any, url: string) => {
  if (__DEV__) {
    console.warn(`API Error [${url}]:`, e.response?.data || e.message);
  }
  if (e.message === 'Network Error' || e.code === 'ECONNABORTED') {
    return 'Server đang khởi động, vui lòng đợi và thử lại sau ít phút.';
  }
  return 'Không thể tải dữ liệu, vui lòng thử lại sau.';
};

const LEAVE_STATUS: Record<string, { label: string; color: string }> = {
  'PENDING': { label: 'Chờ duyệt', color: theme.colors.warning },
  'APPROVED': { label: 'Đã duyệt', color: theme.colors.success },
  'REJECTED': { label: 'Từ chối', color: theme.colors.danger },
  'CANCELLED': { label: 'Đã hủy', color: theme.colors.textSecondary }
};

export default function LeaveScreen({ navigation }: any) {
  const [leaves, setLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState('ANNUAL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      fetchLeaves();
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        fetchLeaves();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchLeaves();
      }
    }, 20000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, []);

  const fetchLeaves = async (isRetry = false) => {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/leaves`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      setLeaves(response.data.data || []);
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (!isRetry && (e.message === 'Network Error' || e.code === 'ECONNABORTED')) {
        setTimeout(() => fetchLeaves(true), 2000);
        return;
      }
      setLoading(false);
      setRefreshing(false);
      Alert.alert('Lỗi', getErrorMsg(e, `${API_URL}/api/v1/leaves`));
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchLeaves();
  };

  const handleSubmit = async (retryCount = 0) => {
    if (!startDate || !endDate || !reason) {
      Alert.alert('Lỗi', 'Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do');
      return;
    }
    setSubmitting(true);
    try {
      const token = await getAuthToken();
      await axios.post(`${API_URL}/api/v1/leaves`, {
        type,
        startDate,
        endDate,
        reason
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 90000
      });
      setShowForm(false);
      setStartDate('');
      setEndDate('');
      setReason('');
      fetchLeaves();
      Alert.alert('Thành công', 'Đã tạo đơn xin phép');
      setSubmitting(false);
    } catch (e: any) {
      console.warn(`[Leave Submit Error] status: ${e.response?.status}, data:`, e.response?.data);
      const status = e.response?.status;
      const isNetworkOrTimeout = e.message === 'Network Error' || e.code === 'ECONNABORTED';
      const isRetryableServerErr = status === 502 || status === 503 || status === 504;
      
      if ((isNetworkOrTimeout || isRetryableServerErr) && retryCount < 2) {
        const backoff = (retryCount + 1) * 2000;
        setTimeout(() => handleSubmit(retryCount + 1), backoff);
      } else if (status === 409 && retryCount > 0) {
        setShowForm(false);
        setStartDate('');
        setEndDate('');
        setReason('');
        fetchLeaves();
        Alert.alert('Thành công', 'Đã tạo đơn xin phép (từ lần gửi trước)');
        setSubmitting(false);
      } else {
        let msg = 'Không thể gửi đơn, vui lòng thử lại sau.';
        if (status === 409) {
          msg = e.response?.data?.error || 'Trùng lịch nghỉ phép';
        } else if (status === 400) {
          msg = e.response?.data?.error || 'Dữ liệu không hợp lệ';
        } else if (status === 401 || status === 403) {
          msg = 'Phiên đăng nhập hết hạn hoặc không có quyền';
        } else if (isNetworkOrTimeout) {
          msg = 'Server đang khởi động hoặc mạng yếu, vui lòng thử lại.';
        }

        Alert.alert(
          'Lỗi gửi đơn',
          msg,
          [
            { text: 'Đóng', style: 'cancel' },
            { text: 'Thử lại', onPress: () => handleSubmit(0) }
          ]
        );
        setSubmitting(false);
      }
    }
  };

  const handleCancel = async (id: string) => {
    Alert.alert('Xác nhận', 'Bạn có chắc chắn muốn hủy đơn này?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đồng ý', style: 'destructive', onPress: async () => {
          try {
            const token = await getAuthToken();
            await axios.post(`${API_URL}/api/v1/leaves/${id}/cancel`, {}, {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 60000
            });
            fetchLeaves();
            Alert.alert('Thành công', 'Đã hủy đơn xin phép');
          } catch (e: any) {
            Alert.alert('Lỗi', getErrorMsg(e, `${API_URL}/api/v1/leaves/${id}/cancel`));
          }
      }}
    ]);
  };

  const renderItem = ({ item, index }: { item: any; index: number }) => {
    const statusVariant: 'success' | 'danger' | 'warning' | 'neutral' = 
      item.status === 'APPROVED' ? 'success' : 
      (item.status === 'REJECTED' ? 'danger' : 
      (item.status === 'PENDING' ? 'warning' : 'neutral'));

    return (
      <Animated.View entering={FadeInDown.duration(250).delay(Math.min(index * 50, 300))}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardType}>{LEAVE_TYPES[item.type] || item.type}</Text>
            <FieldStatusBadge
              status={statusVariant}
              label={LEAVE_STATUS[item.status]?.label || item.status}
            />
          </View>

          <View style={styles.dateRow}>
            <Clock size={14} color={theme.colors.textSecondary} />
            <Text style={styles.cardDates}>
              Từ: <Text style={styles.dateValue}>{item.startDate.split('T')[0]}</Text>  —  Đến: <Text style={styles.dateValue}>{item.endDate.split('T')[0]}</Text>
            </Text>
          </View>

          <View style={styles.reasonBox}>
            <FileText size={14} color={theme.colors.textSecondary} style={{ marginTop: 2 }} />
            <Text style={styles.cardReason} numberOfLines={3}>{item.reason}</Text>
          </View>

          {item.status === 'REJECTED' && item.rejectReason && (
            <View style={styles.rejectBox}>
              <Text style={styles.cardReject}>Từ chối: {item.rejectReason}</Text>
            </View>
          )}

          {item.status === 'PENDING' && (
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => handleCancel(item.id)}
              accessibilityRole="button"
              accessibilityLabel="Hủy đơn xin nghỉ phép"
            >
              <Text style={styles.cancelText}>Hủy đơn xin nghỉ</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    );
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            hapticFeedback.touch();
            navigation.goBack();
          }}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Nghỉ phép</Text>
        <TouchableOpacity
          style={[styles.addButton, showForm && styles.addButtonActive]}
          onPress={() => {
            hapticFeedback.touch();
            setShowForm(!showForm);
          }}
          accessibilityRole="button"
          accessibilityLabel={showForm ? "Đóng form tạo đơn" : "Tạo đơn xin nghỉ mới"}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          {showForm ? (
            <X size={22} color={theme.colors.textPrimary} />
          ) : (
            <Plus size={22} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      <Sheet
        visible={showForm}
        onClose={() => setShowForm(false)}
        title="Tạo đơn xin nghỉ phép"
      >
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 520 }}>
          <Text style={styles.label}>Loại nghỉ phép</Text>
          <View style={styles.typeRow}>
            {Object.entries(LEAVE_TYPES).map(([key, label]) => (
              <TouchableOpacity 
                key={key} 
                style={[styles.typeButton, type === key && styles.typeButtonActive]}
                onPress={() => setType(key)}
                accessibilityRole="button"
                accessibilityLabel={label}
              >
                <Text style={[styles.typeText, type === key && styles.typeTextActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Từ ngày</Text>
          <TouchableOpacity
            style={styles.inputPicker}
            onPress={() => setShowStartPicker(true)}
            accessibilityRole="button"
            accessibilityLabel="Chọn ngày bắt đầu"
          >
            <Calendar size={18} color={theme.colors.textSecondary} />
            <Text style={{ color: startDate ? theme.colors.textPrimary : theme.colors.textSecondary, fontSize: 15, fontWeight: startDate ? '600' : '400' }}>
              {startDate || "Chọn ngày bắt đầu"}
            </Text>
          </TouchableOpacity>

          <Text style={styles.label}>Đến ngày</Text>
          <TouchableOpacity
            style={styles.inputPicker}
            onPress={() => setShowEndPicker(true)}
            accessibilityRole="button"
            accessibilityLabel="Chọn ngày kết thúc"
          >
            <Calendar size={18} color={theme.colors.textSecondary} />
            <Text style={{ color: endDate ? theme.colors.textPrimary : theme.colors.textSecondary, fontSize: 15, fontWeight: endDate ? '600' : '400' }}>
              {endDate || "Chọn ngày kết thúc"}
            </Text>
          </TouchableOpacity>

          <DatePickerModal
            visible={showStartPicker}
            onClose={() => setShowStartPicker(false)}
            onSelect={(date) => { setStartDate(date); if (endDate && date > endDate) setEndDate(''); }}
          />

          <DatePickerModal
            visible={showEndPicker}
            onClose={() => setShowEndPicker(false)}
            onSelect={setEndDate}
            minDate={startDate}
          />

          <Text style={styles.label}>Lý do xin nghỉ</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={reason}
            onChangeText={setReason}
            placeholder="Nêu rõ lý do nghỉ phép..."
            placeholderTextColor={theme.colors.textSecondary}
            multiline
          />

          <Button
            title="GỬI ĐƠN XIN NGHỈ"
            onPress={() => handleSubmit(0)}
            loading={submitting}
            style={{ marginTop: 8, marginBottom: 16 }}
          />
        </ScrollView>
      </Sheet>

      {loading ? (
        <View style={{ padding: 16, gap: 14 }}>
          <Skeleton width="100%" height={130} borderRadius={theme.radius.lg} />
          <Skeleton width="100%" height={130} borderRadius={theme.radius.lg} />
          <Skeleton width="100%" height={130} borderRadius={theme.radius.lg} />
        </View>
      ) : (
        <FlatList
          data={leaves}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <FieldEmptyState
              title="Chưa có đơn xin phép"
              description="Bấm vào nút dấu cộng (+) ở góc phải trên để tạo đơn xin nghỉ mới."
            />
          }
        />
      )}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: '#1A2030',
  },
  backButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.card
  },
  addButtonActive: {
    backgroundColor: theme.colors.surfaceElevated,
    borderColor: theme.colors.borderStrong,
    borderWidth: 1
  },
  
  form: {
    padding: 18,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    ...theme.shadows.card
  },
  formTitle: { fontSize: 13, fontWeight: '800', color: theme.colors.textSecondary, letterSpacing: 0.8, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    color: theme.colors.textPrimary
  },
  inputPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    minHeight: 50
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  typeButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    minHeight: 40,
    justifyContent: 'center'
  },
  typeButtonActive: {
    backgroundColor: theme.colors.primaryGlow,
    borderColor: theme.colors.primary,
    borderWidth: 1.5
  },
  typeText: { fontSize: 13, color: theme.colors.textSecondary, fontWeight: '600' },
  typeTextActive: { color: theme.colors.primary, fontWeight: '800' },
  
  submitButton: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 18,
    minHeight: 52,
    justifyContent: 'center'
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitText: { color: '#0E1119', fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  
  list: { padding: 16, paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 30 },
  card: {
    backgroundColor: '#1A2030',
    padding: 16,
    borderRadius: 26,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardType: { fontSize: 16, fontWeight: '800', color: theme.colors.textPrimary },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  cardDates: { fontSize: 13, color: theme.colors.textSecondary },
  dateValue: { fontWeight: '700', color: theme.colors.textPrimary },
  reasonBox: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  cardReason: { fontSize: 14, color: theme.colors.textPrimary, flex: 1, lineHeight: 20 },
  rejectBox: { backgroundColor: theme.colors.dangerLight, padding: 10, borderRadius: 10, marginTop: 8 },
  cardReject: { fontSize: 13, color: theme.colors.danger, fontWeight: '600' },
  
  cancelButton: {
    marginTop: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.4)',
    backgroundColor: theme.colors.dangerLight,
    borderRadius: 12,
    alignItems: 'center',
    minHeight: 46,
    justifyContent: 'center'
  },
  cancelText: { color: theme.colors.danger, fontWeight: '700', fontSize: 14 },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
