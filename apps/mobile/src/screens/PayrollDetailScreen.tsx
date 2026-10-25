import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Coffee,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getMyPayrollSlipDetail,
  markNotificationRead,
  PayrollSlipDetail,
} from '../api/payroll';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';

const LAST_SEEN_SLIP_KEY = 'last_seen_payroll_slip_id';

export default function PayrollDetailScreen({ route, navigation }: any) {
  const { slipId, notificationId } = route.params || {};
  const [slip, setSlip] = useState<PayrollSlipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = async () => {
    if (!slipId) {
      setError('Thiếu mã bảng công');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const data = await getMyPayrollSlipDetail(slipId);
      setSlip(data);

      // Đánh dấu đã xem bảng công mới nhất
      await AsyncStorage.setItem(LAST_SEEN_SLIP_KEY, slipId);

      // Nếu mở từ thông báo, đánh dấu thông báo đã đọc
      if (notificationId) {
        markNotificationRead(notificationId).catch(() => {});
      }
    } catch (err: any) {
      if (__DEV__) console.warn('[PayrollDetail] Error fetching slip:', err);
      setError(
        err.response?.data?.error || 'Không thể tải chi tiết bảng công'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [slipId]);

  const handleRefresh = () => {
    hapticFeedback.touch();
    setRefreshing(true);
    fetchDetail();
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            hapticFeedback.touch();
            navigation.goBack();
          }}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chi tiết bảng công</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#FF986A" />
          <Text style={styles.loadingText}>Đang tải chi tiết bảng công...</Text>
        </View>
      ) : error || !slip ? (
        <View style={styles.centerContainer}>
          <Info size={40} color="#FF7C8A" />
          <Text style={styles.errorTitle}>{error || 'Không tìm thấy bảng công'}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setLoading(true);
              fetchDetail();
            }}
          >
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#FF986A"
              colors={['#0A7EA4']}
            />
          }
        >
          {/* Hero Card: Effective Work Days & Period Info */}
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View style={styles.heroTitleContainer}>
                <Text style={styles.heroPeriod} numberOfLines={1} ellipsizeMode="tail">
                  Bảng công tháng {slip.month}/{slip.year}
                </Text>
                <Text style={styles.heroSub} numberOfLines={1} ellipsizeMode="tail">
                  {(slip.periodName || '').replace(/bảng lương|bang luong/gi, 'Bảng công')}
                </Text>
              </View>
              <View style={styles.statusBadge}>
                <CheckCircle2 size={13} color="#52D6A0" style={{ marginRight: 4 }} />
                <Text style={styles.statusText}>Đã phát hành</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroWorkContainer}>
              <Text style={styles.heroWorkLabel}>CÔNG TÍNH TRONG THÁNG</Text>
              <View style={styles.heroWorkValueRow}>
                <Text style={styles.heroWorkValue}>
                  {slip.effectiveWorkDays != null ? slip.effectiveWorkDays : '--'}
                </Text>
                <Text style={styles.heroWorkUnit}>công</Text>
              </View>
              <Text style={styles.heroWorkSub}>min(công thực tế, công chuẩn)</Text>
            </View>

            {slip.publishedAt && (
              <Text style={styles.heroDate}>
                Ngày phát hành: {new Date(slip.publishedAt).toLocaleDateString('vi-VN')}
              </Text>
            )}
          </View>

          {/* Card: Thông tin công & Tăng ca */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Clock size={18} color="#FF986A" />
              <Text style={styles.sectionTitle}>Thông tin công & Giờ làm</Text>
            </View>

            <View style={styles.grid2x2}>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Công chuẩn</Text>
                <Text style={styles.gridValue}>
                  {slip.standardWorkDays != null ? `${slip.standardWorkDays} ngày` : '--'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Công thực tế</Text>
                <Text style={styles.gridValue}>
                  {slip.actualWorkDays != null ? `${slip.actualWorkDays} ngày` : '--'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Công tính</Text>
                <Text style={[styles.gridValue, { color: '#0A7EA4' }]}>
                  {slip.effectiveWorkDays != null ? `${slip.effectiveWorkDays} ngày` : '--'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Tăng ca</Text>
                <Text style={[styles.gridValue, { color: '#52D6A0' }]}>
                  {slip.overtimeHours != null ? `${slip.overtimeHours} giờ` : '0 giờ'}
                </Text>
              </View>
            </View>

            {slip.isOverStandard && (
              <View style={styles.noteBox}>
                <Info size={14} color="#FF986A" style={{ marginTop: 2, marginRight: 6 }} />
                <Text style={styles.noteBoxText}>
                  Bạn đã hoàn thành đủ công chuẩn. Phần vượt ({slip.overDays} ngày) được ghi nhận vào giờ tăng ca.
                </Text>
              </View>
            )}
          </View>

          {/* Card: Thời gian nghỉ */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Coffee size={18} color="#F4C46A" />
              <Text style={styles.sectionTitle}>Thời gian nghỉ trong tháng</Text>
            </View>

            <View style={styles.grid2x2}>
              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Số ngày nghỉ</Text>
                <Text style={[styles.gridValue, { color: '#F4C46A' }]}>
                  {slip.leaveDays != null ? `${slip.leaveDays} ngày` : '0 ngày'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Số giờ nghỉ</Text>
                <Text style={[styles.gridValue, { color: '#F4C46A' }]}>
                  {slip.leaveHours != null ? `${slip.leaveHours} giờ` : '0 giờ'}
                </Text>
              </View>
            </View>

            <View style={styles.leaveInfoBox}>
              <Text style={styles.leaveInfoText}>
                Số ngày và giờ nghỉ theo ghi nhận bảng chấm công trong tháng.
              </Text>
            </View>
          </View>

          {/* Card: Ghi chú nếu có */}
          {slip.note && (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <FileText size={18} color="#ABB4CB" />
                <Text style={styles.sectionTitle}>Ghi chú từ quản trị</Text>
              </View>
              <Text style={styles.noteContent}>{slip.note}</Text>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0E1119',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  backBtn: {
    width: 48,
    height: 48,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FF7C8A',
    marginTop: 12,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 12,
  },
  retryText: {
    color: '#FF7C8A',
    fontSize: 14,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: '#1A2030',
    borderRadius: 26,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 130, 72, 0.35)',
    padding: 20,
    marginBottom: 16,
    shadowColor: '#0A7EA4',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  heroTitleContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  heroPeriod: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroSub: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  statusBadge: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#52D6A0',
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 16,
  },
  heroWorkContainer: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  heroWorkLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.5)',
    letterSpacing: 1,
    marginBottom: 6,
  },
  heroWorkValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroWorkValue: {
    fontSize: 36,
    fontWeight: '700',
    color: '#0A7EA4',
    letterSpacing: 0.5,
  },
  heroWorkUnit: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.7)',
  },
  heroWorkSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    marginTop: 4,
  },
  heroDate: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
    textAlign: 'center',
    marginTop: 12,
  },
  sectionCard: {
    backgroundColor: '#1A2030',
    borderRadius: 26,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
  },
  grid2x2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridItem: {
    width: '48%',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  gridLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 4,
  },
  gridValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(255, 130, 72, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.25)',
    padding: 10,
    marginTop: 12,
  },
  noteBoxText: {
    flex: 1,
    fontSize: 11,
    color: '#FF986A',
    lineHeight: 16,
  },
  leaveInfoBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.2)',
    padding: 10,
    marginTop: 12,
  },
  leaveInfoText: {
    fontSize: 11,
    color: '#FBBF24',
    lineHeight: 16,
  },
  noteContent: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 18,
  },
});
