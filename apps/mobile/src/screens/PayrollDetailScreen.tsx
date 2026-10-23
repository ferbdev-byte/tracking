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
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  Info,
  TrendingDown,
  TrendingUp,
  User,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getMyPayrollSlipDetail,
  markNotificationRead,
  formatVND,
  PayrollSlipDetail,
  PayrollItem,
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
      setError('Thiếu mã phiếu lương');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const data = await getMyPayrollSlipDetail(slipId);
      setSlip(data);

      // Đánh dấu đã xem phiếu mới nhất
      await AsyncStorage.setItem(LAST_SEEN_SLIP_KEY, slipId);

      // Nếu mở từ thông báo, đánh dấu thông báo đã đọc
      if (notificationId) {
        markNotificationRead(notificationId).catch(() => {});
      }
    } catch (err: any) {
      if (__DEV__) console.warn('[PayrollDetail] Error fetching slip:', err);
      setError(
        err.response?.data?.error || 'Không thể tải chi tiết phiếu lương'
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

  const incomes = slip?.items.filter((i) => i.group === 'INCOME') || [];
  const deductions = slip?.items.filter((i) => i.group === 'DEDUCTION') || [];
  const others = slip?.items.filter((i) => i.group === 'OTHER') || [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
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
        <Text style={styles.headerTitle}>Chi tiết phiếu lương</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#0A7EA4" />
          <Text style={styles.loadingText}>Đang tải chi tiết...</Text>
        </View>
      ) : error || !slip ? (
        <View style={styles.centerContainer}>
          <Info size={40} color="#EF4444" />
          <Text style={styles.errorTitle}>{error || 'Không tìm thấy phiếu lương'}</Text>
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
              tintColor="#0A7EA4"
              colors={['#0A7EA4']}
            />
          }
        >
          {/* Hero Card: Net Salary & Period Info */}
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View>
                <Text style={styles.heroPeriod}>
                  Lương tháng {slip.month}/{slip.year}
                </Text>
                <Text style={styles.heroSub}>{slip.periodName}</Text>
              </View>
              <View style={styles.statusBadge}>
                <CheckCircle2 size={13} color="#10B981" style={{ marginRight: 4 }} />
                <Text style={styles.statusText}>Đã phát hành</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroNetContainer}>
              <Text style={styles.heroNetLabel}>TIỀN LƯƠNG THỰC NHẬN (NET)</Text>
              <Text style={styles.heroNetValue}>{formatVND(slip.netSalary)}</Text>
            </View>

            {slip.publishedAt && (
              <Text style={styles.heroDate}>
                Ngày phát hành: {new Date(slip.publishedAt).toLocaleDateString('vi-VN')}
              </Text>
            )}
          </View>

          {/* Card: Bảng Chấm công & Ngày làm việc */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Clock size={18} color="#0A7EA4" />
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
                <Text style={styles.gridLabel}>Công tính lương</Text>
                <Text style={[styles.gridValue, { color: '#0A7EA4' }]}>
                  {slip.effectiveWorkDays != null ? `${slip.effectiveWorkDays} ngày` : '--'}
                </Text>
              </View>

              <View style={styles.gridItem}>
                <Text style={styles.gridLabel}>Tăng ca</Text>
                <Text style={styles.gridValue}>
                  {slip.overtimeHours != null ? `${slip.overtimeHours} giờ` : '0 giờ'}
                </Text>
              </View>
            </View>

            {slip.isOverStandard && (
              <View style={styles.noteBox}>
                <Info size={14} color="#0A7EA4" style={{ marginTop: 2, marginRight: 6 }} />
                <Text style={styles.noteBoxText}>
                  Bạn đã hoàn thành đủ công chuẩn. Phần vượt ({slip.overDays} ngày) được ghi nhận và chi trả qua mục tăng ca/thưởng.
                </Text>
              </View>
            )}
          </View>

          {/* Card: Thu nhập (INCOME) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <TrendingUp size={18} color="#10B981" />
              <Text style={styles.sectionTitle}>Các khoản thu nhập</Text>
            </View>

            {incomes.length === 0 ? (
              <Text style={styles.emptyItemsText}>Chưa có khoản thu nhập nào</Text>
            ) : (
              <View style={styles.itemsList}>
                {incomes.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                    </View>
                    <Text style={styles.incomeAmount}>+{formatVND(item.amount)}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Tổng thu nhập</Text>
              <Text style={styles.totalIncomeValue}>{formatVND(slip.totalIncome)}</Text>
            </View>
          </View>

          {/* Card: Các khoản giảm trừ (DEDUCTION) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <TrendingDown size={18} color="#EF4444" />
              <Text style={styles.sectionTitle}>Các khoản giảm trừ / Khấu trừ</Text>
            </View>

            {deductions.length === 0 ? (
              <Text style={styles.emptyItemsText}>Không có khoản giảm trừ nào</Text>
            ) : (
              <View style={styles.itemsList}>
                {deductions.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                    </View>
                    <Text style={styles.deductionAmount}>-{formatVND(item.amount)}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Tổng khấu trừ</Text>
              <Text style={styles.totalDeductionValue}>{formatVND(slip.totalDeduction)}</Text>
            </View>
          </View>

          {/* Card: Các khoản khác (OTHER) nếu có */}
          {others.length > 0 && (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <HelpCircle size={18} color="#F59E0B" />
                <Text style={styles.sectionTitle}>Các khoản khác</Text>
              </View>

              <View style={styles.itemsList}>
                {others.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemName}>{item.name}</Text>
                      {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                    </View>
                    <Text style={styles.otherAmount}>+{formatVND(item.amount)}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Tổng khoản khác</Text>
                <Text style={styles.totalIncomeValue}>{formatVND(slip.totalOther)}</Text>
              </View>
            </View>
          )}

          {/* Card: Ghi chú nếu có */}
          {slip.note && (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <FileText size={18} color="#A1A1AA" />
                <Text style={styles.sectionTitle}>Ghi chú từ quản trị</Text>
              </View>
              <Text style={styles.noteContent}>{slip.note}</Text>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#09090b',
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
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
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
    color: '#EF4444',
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
    color: '#EF4444',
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
    backgroundColor: 'rgba(24, 24, 27, 0.95)',
    borderRadius: 24,
    borderWidth: 1.2,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    padding: 20,
    marginBottom: 16,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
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
    color: '#10B981',
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 16,
  },
  heroNetContainer: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  heroNetLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.5)',
    letterSpacing: 1,
    marginBottom: 6,
  },
  heroNetValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#10B981',
    letterSpacing: 0.5,
  },
  heroDate: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
    textAlign: 'center',
    marginTop: 12,
  },
  sectionCard: {
    backgroundColor: 'rgba(24, 24, 27, 0.85)',
    borderRadius: 20,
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
    backgroundColor: 'rgba(10, 126, 164, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(10, 126, 164, 0.25)',
    padding: 10,
    marginTop: 12,
  },
  noteBoxText: {
    flex: 1,
    fontSize: 11,
    color: '#38BDF8',
    lineHeight: 16,
  },
  emptyItemsText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.4)',
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  itemsList: {
    gap: 10,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  itemInfo: {
    flex: 1,
    marginRight: 12,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  itemNote: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
    marginTop: 2,
  },
  incomeAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#10B981',
  },
  deductionAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#EF4444',
  },
  otherAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F59E0B',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1.2,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  totalIncomeValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10B981',
  },
  totalDeductionValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#EF4444',
  },
  noteContent: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 18,
  },
});
