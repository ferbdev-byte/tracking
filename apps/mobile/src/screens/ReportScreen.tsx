import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, RefreshControl, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Calendar } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import { useFocusEffect } from '@react-navigation/native';
import FieldHeader from '../components/FieldHeader';
import FieldStatusBadge from '../components/FieldStatusBadge';
import FieldEmptyState from '../components/FieldEmptyState';
import Button from '../components/ui/Button';
import Skeleton from '../components/ui/Skeleton';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';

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
      const token = await getAuthToken();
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
      hapticFeedback.warning();
      Alert.alert('Lỗi', 'Vui lòng nhập nội dung báo cáo');
      return;
    }
    hapticFeedback.action();
    setSubmitting(true);
    try {
      const token = await getAuthToken();
      await axios.post(`${API_URL}/api/v1/reports`, {
        content
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 90000
      });
      hapticFeedback.success();
      fetchReports();
      Alert.alert('Thành công', 'Đã lưu báo cáo ngày hôm nay');
      setSubmitting(false);
    } catch (e: any) {
      hapticFeedback.error();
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

  const renderItem = ({ item, index }: { item: any; index: number }) => (
    <Animated.View entering={FadeInDown.duration(250).delay(Math.min(index * 50, 300))}>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.dateIconWrapper}>
            <Calendar size={14} color={theme.colors.primary} />
          </View>
          <Text style={styles.cardDate}>{item.date.split('T')[0]}</Text>
        </View>
        <Text style={styles.cardContent}>{item.content}</Text>
      </View>
    </Animated.View>
  );

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <FieldHeader
        title="Báo cáo ngày"
        onBack={() => {
          hapticFeedback.touch();
          navigation.goBack();
        }}
      />

      <View style={styles.form}>
        <View style={styles.formHeader}>
          <Text style={styles.formTitle}>BÁO CÁO HÔM NAY</Text>
          {todayReport && (
            <FieldStatusBadge
              status="success"
              label="Đã gửi (có thể sửa)"
            />
          )}
        </View>

        <TextInput
          style={styles.textArea}
          value={content}
          onChangeText={setContent}
          placeholder="Nhập nội dung công việc và kết quả hôm nay..."
          placeholderTextColor={theme.colors.textSecondary}
          multiline
        />

        <Button
          title="LƯU BÁO CÁO HÔM NAY"
          onPress={() => handleSubmit(0)}
          loading={submitting}
          style={{ marginTop: 8 }}
        />
      </View>

      <Text style={styles.historyTitle}>LỊCH SỬ BÁO CÁO</Text>

      {loading ? (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Skeleton width="100%" height={90} borderRadius={theme.radius.lg} />
          <Skeleton width="100%" height={90} borderRadius={theme.radius.lg} />
          <Skeleton width="100%" height={90} borderRadius={theme.radius.lg} />
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <FieldEmptyState
              title="Chưa có báo cáo nào"
              description="Nội dung báo cáo công việc hằng ngày của bạn sẽ được lưu trữ và thống kê tại đây."
            />
          }
        />
      )}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  
  form: {
    margin: 16,
    padding: 18,
    backgroundColor: '#1A2030',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  formTitle: { fontSize: 13, fontWeight: '800', color: theme.colors.textSecondary, letterSpacing: 0.8 },
  
  textArea: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    color: theme.colors.textPrimary,
    minHeight: 110,
    textAlignVertical: 'top'
  },
  
  submitButton: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 52
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitText: { color: '#0E1119', fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  
  historyTitle: { fontSize: 12, fontWeight: '800', color: theme.colors.textSecondary, letterSpacing: 0.8, marginHorizontal: 20, marginTop: 10, marginBottom: 10 },
  list: { paddingHorizontal: 16, paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 30 },
  card: {
    backgroundColor: '#1A2030',
    padding: 16,
    borderRadius: 26,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    elevation: 3,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dateIconWrapper: { width: 26, height: 26, borderRadius: 13, backgroundColor: theme.colors.primaryGlow, justifyContent: 'center', alignItems: 'center' },
  cardDate: { fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary },
  cardContent: { fontSize: 14, color: theme.colors.textPrimary, lineHeight: 20 },
  
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
