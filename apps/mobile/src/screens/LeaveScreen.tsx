import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, RefreshControl, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Calendar, Plus } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { theme } from '../theme';
import DatePickerModal from '../components/DatePickerModal';
import { useFocusEffect } from '@react-navigation/native';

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
      const token = await AsyncStorage.getItem('auth_token');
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
      const token = await AsyncStorage.getItem('auth_token');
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
        // Retry gặp 409 (Conflict do trùng lịch vì request trước đó đã lọt vào DB) -> coi như thành công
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
            const token = await AsyncStorage.getItem('auth_token');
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

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardType}>{LEAVE_TYPES[item.type] || item.type}</Text>
        <Text style={[styles.cardStatus, { color: LEAVE_STATUS[item.status]?.color || theme.colors.textSecondary }]}>
          {LEAVE_STATUS[item.status]?.label || item.status}
        </Text>
      </View>
      <Text style={styles.cardDates}>Từ: {item.startDate.split('T')[0]}  Đến: {item.endDate.split('T')[0]}</Text>
      <Text style={styles.cardReason} numberOfLines={2}>Lý do: {item.reason}</Text>
      {item.status === 'REJECTED' && item.rejectReason && (
        <Text style={styles.cardReject}>Từ chối vì: {item.rejectReason}</Text>
      )}
      {item.status === 'PENDING' && (
        <TouchableOpacity style={styles.cancelButton} onPress={() => handleCancel(item.id)}>
          <Text style={styles.cancelText}>Hủy đơn</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Xin phép</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setShowForm(!showForm)}>
          <Plus size={24} color={theme.colors.primary} />
        </TouchableOpacity>
      </View>

      {showForm && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Tạo đơn xin phép mới</Text>
          
          <Text style={styles.label}>Loại phép</Text>
          <View style={styles.typeRow}>
            {Object.entries(LEAVE_TYPES).map(([key, label]) => (
              <TouchableOpacity 
                key={key} 
                style={[styles.typeButton, type === key && styles.typeButtonActive]}
                onPress={() => setType(key)}
              >
                <Text style={[styles.typeText, type === key && styles.typeTextActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Từ ngày (YYYY-MM-DD)</Text>
          <TouchableOpacity style={styles.input} onPress={() => setShowStartPicker(true)}>
            <Text style={{ color: startDate ? theme.colors.textPrimary : theme.colors.textSecondary }}>
              {startDate || "Chọn ngày bắt đầu"}
            </Text>
          </TouchableOpacity>

          <Text style={styles.label}>Đến ngày (YYYY-MM-DD)</Text>
          <TouchableOpacity style={styles.input} onPress={() => setShowEndPicker(true)}>
            <Text style={{ color: endDate ? theme.colors.textPrimary : theme.colors.textSecondary }}>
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

          <Text style={styles.label}>Lý do</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={reason}
            onChangeText={setReason}
            placeholder="Lý do nghỉ phép"
            multiline
          />

          <TouchableOpacity 
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]} 
            onPress={() => handleSubmit(0)}
            disabled={submitting}
          >
            {submitting ? (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ActivityIndicator color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.submitText}>Đang gửi, xin chờ...</Text>
              </View>
            ) : <Text style={styles.submitText}>Gửi đơn</Text>}
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={{ marginTop: 10, color: theme.colors.textSecondary }}>Đang kết nối server...</Text>
        </View>
      ) : (
        <FlatList
          data={leaves}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Calendar size={48} color={theme.colors.textTertiary} />
              <Text style={styles.emptyText}>Chưa có đơn xin phép nào</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    backgroundColor: '#fff',
  },
  backButton: { padding: 5 },
  title: { fontSize: 18, fontWeight: 'bold', color: theme.colors.textPrimary },
  addButton: { padding: 5 },
  
  form: { padding: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  formTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 15 },
  label: { fontSize: 14, color: theme.colors.textSecondary, marginBottom: 5, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#FAFAFA'
  },
  textArea: { height: 80, textAlignVertical: 'top' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  typeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
  },
  typeButtonActive: {
    backgroundColor: theme.colors.primaryLight,
    borderColor: theme.colors.primary,
    borderWidth: 1
  },
  typeText: { fontSize: 14, color: theme.colors.textSecondary },
  typeTextActive: { color: theme.colors.primary, fontWeight: 'bold' },
  
  submitButton: {
    backgroundColor: theme.colors.primary,
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  
  list: { padding: 20 },
  card: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cardType: { fontSize: 16, fontWeight: 'bold', color: theme.colors.textPrimary },
  cardStatus: { fontSize: 14, fontWeight: '600' },
  cardDates: { fontSize: 14, color: theme.colors.textSecondary, marginBottom: 5 },
  cardReason: { fontSize: 14, color: theme.colors.textPrimary },
  cardReject: { fontSize: 14, color: theme.colors.danger, marginTop: 5 },
  
  cancelButton: {
    marginTop: 15,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    alignItems: 'center'
  },
  cancelText: { color: theme.colors.textSecondary, fontWeight: '600' },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100 },
  emptyText: { marginTop: 10, color: theme.colors.textTertiary, fontSize: 16 }
});
