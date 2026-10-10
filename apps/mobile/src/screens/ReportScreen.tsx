import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, RefreshControl, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, CheckCircle2, FileText, Calendar } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { theme } from '../theme';
import { useFocusEffect } from '@react-navigation/native';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';

const getErrorMsg = (e: any, url: string) => {
  if (__DEV__) {
    console.warn(`API Error [${url}]:`, e.response?.data || e.message);
  }
  if (e.message === 'Network Error' || e.code === 'ECONNABORTED') {
    return 'Server đang khởi động, vui lòng đợi và thử lại sau ít phút.';
  }
  return 'Không thể tải dữ liệu, vui lòng thử lại sau.';
};

export default function ReportScreen({ navigation }: any) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [todayReport, setTodayReport] = useState<any>(null);

  useFocusEffect(
    React.useCallback(() => {
      fetchReports();
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        fetchReports();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchReports();
      }
    }, 20000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, []);

  const fetchReports = async (isRetry = false) => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await axios.get(`${API_URL}/api/v1/reports`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      const data = response.data.data || [];
      setReports(data);
      
      // Check if we have a report for today
      const today = new Date().toISOString().split('T')[0];
      const found = data.find((r: any) => r.date.startsWith(today));
      if (found) {
        setTodayReport(found);
        setContent(found.content);
      }
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (!isRetry && (e.message === 'Network Error' || e.code === 'ECONNABORTED')) {
        setTimeout(() => fetchReports(true), 2000);
        return;
      }
      setLoading(false);
      setRefreshing(false);
      Alert.alert('Lỗi', getErrorMsg(e, `${API_URL}/api/v1/reports`));
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchReports();
  };

  const handleSubmit = async (retryCount = 0) => {
    if (!content.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập nội dung báo cáo');
      return;
    }
    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      await axios.post(`${API_URL}/api/v1/reports`, {
        content
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 90000
      });
      fetchReports();
      Alert.alert('Thành công', 'Đã lưu báo cáo ngày hôm nay');
      setSubmitting(false);
    } catch (e: any) {
      if (__DEV__) console.warn('Submit report error:', e.response?.data || e.message);
      const status = e.response?.status;
      const isNetworkOrTimeout = e.message === 'Network Error' || e.code === 'ECONNABORTED';
      const isRetryableServerErr = status === 502 || status === 503 || status === 504;
      
      if ((isNetworkOrTimeout || isRetryableServerErr) && retryCount < 2) {
        const backoff = (retryCount + 1) * 2000;
        setTimeout(() => handleSubmit(retryCount + 1), backoff);
      } else {
        Alert.alert(
          'Lỗi gửi báo cáo',
          isNetworkOrTimeout ? 'Server đang khởi động hoặc mạng yếu, vui lòng thử lại.' : 'Không thể gửi báo cáo, vui lòng thử lại sau.',
          [
            { text: 'Đóng', style: 'cancel' },
            { text: 'Thử lại', onPress: () => handleSubmit(0) }
          ]
        );
        setSubmitting(false);
      }
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Calendar size={18} color={theme.colors.textSecondary} />
        <Text style={styles.cardDate}>{item.date.split('T')[0]}</Text>
      </View>
      <Text style={styles.cardContent}>{item.content}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <ArrowLeft size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Báo cáo ngày</Text>
        <View style={{ width: 34 }} />
      </View>

      <View style={styles.form}>
        <View style={styles.formHeader}>
          <Text style={styles.formTitle}>Báo cáo hôm nay</Text>
          {todayReport && (
            <View style={styles.statusBadge}>
              <CheckCircle2 size={14} color={theme.colors.success} />
              <Text style={styles.statusText}>Đã gửi (có thể sửa)</Text>
            </View>
          )}
        </View>

        <TextInput
          style={styles.textArea}
          value={content}
          onChangeText={setContent}
          placeholder="Nhập nội dung công việc hôm nay..."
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
          ) : <Text style={styles.submitText}>Gửi báo cáo</Text>}
        </TouchableOpacity>
      </View>

      <Text style={styles.historyTitle}>Lịch sử báo cáo</Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={{ marginTop: 10, color: theme.colors.textSecondary }}>Đang kết nối server...</Text>
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <FileText size={48} color={theme.colors.textTertiary} />
              <Text style={styles.emptyText}>Chưa có báo cáo nào</Text>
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
  
  form: { padding: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  formTitle: { fontSize: 16, fontWeight: 'bold' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.successLight, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: { color: theme.colors.success, fontSize: 12, marginLeft: 4, fontWeight: '500' },
  
  textArea: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#FAFAFA',
    height: 120,
    textAlignVertical: 'top'
  },
  
  submitButton: {
    backgroundColor: theme.colors.primary,
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 15
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  
  historyTitle: { fontSize: 16, fontWeight: 'bold', marginHorizontal: 20, marginTop: 20, marginBottom: 10 },
  list: { paddingHorizontal: 20, paddingBottom: 20 },
  card: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  cardDate: { fontSize: 14, fontWeight: '600', color: theme.colors.textSecondary, marginLeft: 8 },
  cardContent: { fontSize: 15, color: theme.colors.textPrimary },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 50 },
  emptyText: { marginTop: 10, color: theme.colors.textTertiary, fontSize: 16 }
});
