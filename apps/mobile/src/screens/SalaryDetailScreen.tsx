import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  CheckCircle2,
  Clock,
  Info,
  User,
  ShieldCheck,
  Calendar,
  Layers,
  MinusCircle,
  PlusCircle,
  HelpCircle,
} from 'lucide-react-native';
import {
  getMySalarySlipDetail,
  SalarySlipDetail,
  SalaryItem,
  formatAccountingAmount,
  formatSalaryCurrency,
} from '../api/payroll';
import { hapticFeedback } from '../utils/haptics';

export default function SalaryDetailScreen({ route, navigation }: any) {
  const { slipId } = route.params || {};

  const [slip, setSlip] = useState<SalarySlipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!slipId) {
      setError('Thiếu mã phiếu lương');
      setLoading(false);
      return;
    }

    try {
      setError(null);
      const data = await getMySalarySlipDetail(slipId);
      if (!data) {
        setError('Phiếu lương không tồn tại hoặc chưa được phát hành');
      } else {
        setSlip(data);
      }
    } catch (err: any) {
      if (__DEV__) console.warn('[SalaryDetail] Error fetching slip detail:', err);
      setError(err?.response?.data?.error || 'Không thể tải chi tiết phiếu lương. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [slipId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleRefresh = () => {
    hapticFeedback.touch();
    setRefreshing(true);
    fetchDetail();
  };

  // Phân loại items theo từng nhóm kế toán
  const incomeItems = useMemo(() => {
    return (slip?.items || []).filter((it) => it.group === 'INCOME');
  }, [slip]);

  const otherItems = useMemo(() => {
    return (slip?.items || []).filter((it) => it.group === 'OTHER');
  }, [slip]);

  const deductionItems = useMemo(() => {
    return (slip?.items || []).filter((it) => it.group === 'DEDUCTION');
  }, [slip]);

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
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Đang tải chi tiết phiếu lương...</Text>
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
              tintColor="#10B981"
              colors={['#10B981']}
            />
          }
        >
          {/* Hero Banner: Lương thực lãnh nổi bật */}
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <View style={styles.heroTitleContainer}>
                <Text style={styles.heroPeriod} numberOfLines={1} ellipsizeMode="tail">
                  Phiếu lương tháng {slip.month}/{slip.year}
                </Text>
                <Text style={styles.heroSub} numberOfLines={1} ellipsizeMode="tail">
                  {(slip.periodName || '').replace(/bảng lương|bang luong/gi, 'Bảng công')}
                </Text>
              </View>

              <View style={styles.statusBadge}>
                <CheckCircle2 size={13} color="#10B981" style={{ marginRight: 4 }} />
                <Text style={styles.statusText}>Đã phát hành</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroSalaryContainer}>
              <Text style={styles.heroSalaryLabel}>LƯƠNG THỰC LÃNH</Text>
              <Text style={styles.heroSalaryValue}>
                {formatSalaryCurrency(slip.netSalary)}
              </Text>
              <Text style={styles.heroSalarySub}>Số tiền thực nhận chuyển khoản</Text>
            </View>

            {slip.salaryPublishedAt && (
              <Text style={styles.heroDate}>
                Ngày phát hành: {new Date(slip.salaryPublishedAt).toLocaleDateString('vi-VN')}
              </Text>
            )}
          </View>

          {/* Card Thông tin nhân viên */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <User size={18} color="#10B981" />
              <Text style={styles.sectionTitle}>Thông tin nhân viên</Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Mã nhân viên</Text>
              <Text style={styles.infoValueHighlight}>
                {slip.user?.employeeCode || '--'}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Họ và tên</Text>
              <Text style={styles.infoValue}>{slip.user?.fullName || '--'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Chức vụ</Text>
              <Text style={styles.infoValue}>{slip.user?.position || '--'}</Text>
            </View>
            {slip.user?.department && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Phòng ban / Bộ phận</Text>
                <Text style={styles.infoValue}>{slip.user.department}</Text>
              </View>
            )}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Công chuẩn / Thực tế</Text>
              <Text style={styles.infoValue}>
                {slip.standardWorkDays != null ? `${slip.standardWorkDays} ngày` : '--'} / {slip.actualWorkDays != null ? `${slip.actualWorkDays} ngày` : '--'}
              </Text>
            </View>
          </View>

          {/* NHÓM 1: TIỀN LƯƠNG (INCOME) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionHeaderTitleRow}>
                <PlusCircle size={18} color="#10B981" />
                <Text style={styles.sectionTitle}>I. TIỀN LƯƠNG</Text>
              </View>
              <Text style={styles.groupTotalValue}>
                {formatSalaryCurrency(slip.totalIncome)}
              </Text>
            </View>

            {incomeItems.length === 0 ? (
              <View style={styles.emptyItemsRow}>
                <Text style={styles.emptyItemsText}>Không có khoản mục nào</Text>
              </View>
            ) : (
              incomeItems.map((item, idx) => (
                <View
                  key={item.id || idx}
                  style={[
                    styles.itemRow,
                    idx === incomeItems.length - 1 && styles.itemRowLast,
                  ]}
                >
                  <View style={styles.itemNameContainer}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                  </View>
                  <Text style={styles.itemAmount}>
                    {formatAccountingAmount(item.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>

          {/* NHÓM 2: CÁC KHOẢN KHÁC (OTHER) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionHeaderTitleRow}>
                <Layers size={18} color="#38BDF8" />
                <Text style={styles.sectionTitle}>II. CÁC KHOẢN KHÁC</Text>
              </View>
              <Text style={[styles.groupTotalValue, { color: '#38BDF8' }]}>
                {formatSalaryCurrency(slip.totalOther)}
              </Text>
            </View>

            {otherItems.length === 0 ? (
              <View style={styles.emptyItemsRow}>
                <Text style={styles.emptyItemsText}>Không có khoản mục nào</Text>
              </View>
            ) : (
              otherItems.map((item, idx) => (
                <View
                  key={item.id || idx}
                  style={[
                    styles.itemRow,
                    idx === otherItems.length - 1 && styles.itemRowLast,
                  ]}
                >
                  <View style={styles.itemNameContainer}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                  </View>
                  <Text style={styles.itemAmount}>
                    {formatAccountingAmount(item.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>

          {/* NHÓM 3: CÁC KHOẢN GIẢM TRỪ (DEDUCTION) */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderBetween}>
              <View style={styles.sectionHeaderTitleRow}>
                <MinusCircle size={18} color="#EF4444" />
                <Text style={styles.sectionTitle}>III. CÁC KHOẢN GIẢM TRỪ</Text>
              </View>
              <Text style={[styles.groupTotalValue, { color: '#EF4444' }]}>
                {formatSalaryCurrency(slip.totalDeduction)}
              </Text>
            </View>

            {deductionItems.length === 0 ? (
              <View style={styles.emptyItemsRow}>
                <Text style={styles.emptyItemsText}>Không có khoản giảm trừ nào</Text>
              </View>
            ) : (
              deductionItems.map((item, idx) => (
                <View
                  key={item.id || idx}
                  style={[
                    styles.itemRow,
                    idx === deductionItems.length - 1 && styles.itemRowLast,
                  ]}
                >
                  <View style={styles.itemNameContainer}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    {item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                  </View>
                  <Text style={[styles.itemAmount, { color: '#EF4444' }]}>
                    {formatAccountingAmount(item.amount)}
                  </Text>
                </View>
              ))
            )}

            {/* Tạm ứng còn lại nếu có */}
            {slip.remainingAdvance > 0 && (
              <View style={styles.remainingAdvanceRow}>
                <Text style={styles.remainingAdvanceLabel}>Tạm ứng còn lại chuyển kỳ sau</Text>
                <Text style={styles.remainingAdvanceValue}>
                  {formatSalaryCurrency(slip.remainingAdvance)}
                </Text>
              </View>
            )}
          </View>

          {/* Bảng tổng kết LƯƠNG THỰC LÃNH */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>I. Tiền lương:</Text>
              <Text style={styles.summaryValue}>{formatSalaryCurrency(slip.totalIncome)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>II. Các khoản khác:</Text>
              <Text style={[styles.summaryValue, { color: '#38BDF8' }]}>
                + {formatSalaryCurrency(slip.totalOther)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>III. Các khoản giảm trừ:</Text>
              <Text style={[styles.summaryValue, { color: '#EF4444' }]}>
                - {formatSalaryCurrency(slip.totalDeduction)}
              </Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.finalNetRow}>
              <View>
                <Text style={styles.finalNetLabel}>LƯƠNG THỰC LÃNH</Text>
                <Text style={styles.finalNetFormula}>I + II - III</Text>
              </View>
              <Text style={styles.finalNetValue}>
                {formatSalaryCurrency(slip.netSalary)}
              </Text>
            </View>
          </View>

          {/* Ghi chú nếu có */}
          {slip.note && (
            <View style={styles.noteCard}>
              <View style={styles.noteHeader}>
                <Info size={16} color="#0A7EA4" />
                <Text style={styles.noteTitle}>Ghi chú từ kế toán</Text>
              </View>
              <Text style={styles.noteContent}>{slip.note}</Text>
            </View>
          )}

          <View style={styles.footerInfo}>
            <ShieldCheck size={14} color="rgba(255, 255, 255, 0.4)" />
            <Text style={styles.footerText}>
              Phiếu lương chính thức do bộ phận kế toán cung cấp
            </Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090A0F',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(9, 10, 15, 0.95)',
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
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
    paddingHorizontal: 24,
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
    borderColor: 'rgba(16, 185, 129, 0.35)',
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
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
  heroSalaryContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  heroSalaryLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#10B981',
    letterSpacing: 1.5,
  },
  heroSalaryValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#34D399',
    letterSpacing: 0.5,
    marginVertical: 6,
  },
  heroSalarySub: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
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
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 16,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  sectionHeaderBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  sectionHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    letterSpacing: 0.3,
  },
  groupTotalValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#10B981',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },
  infoLabel: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.55)',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  infoValueHighlight: {
    fontSize: 13,
    fontWeight: '700',
    color: '#10B981',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  itemRowLast: {
    borderBottomWidth: 0,
  },
  itemNameContainer: {
    flex: 1,
    paddingRight: 12,
  },
  itemName: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.9)',
    fontWeight: '500',
  },
  itemNote: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  emptyItemsRow: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptyItemsText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.4)',
    fontStyle: 'italic',
  },
  remainingAdvanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  remainingAdvanceLabel: {
    fontSize: 12,
    color: '#F59E0B',
    fontWeight: '500',
  },
  remainingAdvanceValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F59E0B',
  },
  summaryCard: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    padding: 16,
    marginBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  summaryLabel: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    marginVertical: 12,
  },
  finalNetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  finalNetLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#10B981',
    letterSpacing: 0.5,
  },
  finalNetFormula: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 1,
  },
  finalNetValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#34D399',
  },
  noteCard: {
    backgroundColor: 'rgba(10, 126, 164, 0.1)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(10, 126, 164, 0.25)',
    padding: 14,
    marginBottom: 14,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  noteTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38BDF8',
  },
  noteContent: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: 18,
  },
  footerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
    marginBottom: 16,
  },
  footerText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
  },
});
