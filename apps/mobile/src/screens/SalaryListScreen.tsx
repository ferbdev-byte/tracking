import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Sparkles,
  Banknote,
  CheckCircle2,
  TrendingUp,
  Receipt,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import {
  getMySalarySlips,
  SalarySlipSummary,
  formatSalaryCurrency,
  formatAccountingAmount,
} from '../api/payroll';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import FieldEmptyState from '../components/FieldEmptyState';

export const LAST_SEEN_SALARY_SLIP_KEY = 'last_seen_salary_slip_id';

export default function SalaryListScreen({ navigation }: any) {
  const [slips, setSlips] = useState<SalarySlipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSeenSlipId, setLastSeenSlipId] = useState<string | null>(null);

  const fetchSlips = async () => {
    try {
      const [data, seenId] = await Promise.all([
        getMySalarySlips(),
        AsyncStorage.getItem(LAST_SEEN_SALARY_SLIP_KEY),
      ]);
      setSlips(data);
      setLastSeenSlipId(seenId);
    } catch (err: any) {
      if (__DEV__) console.warn('[SalaryList] Error fetching salary slips:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchSlips();
    }, [])
  );

  const handleRefresh = () => {
    hapticFeedback.touch();
    setRefreshing(true);
    fetchSlips();
  };

  const handleOpenSlip = async (slip: SalarySlipSummary) => {
    hapticFeedback.action();
    if (slips.length > 0 && slips[0].id === slip.id) {
      await AsyncStorage.setItem(LAST_SEEN_SALARY_SLIP_KEY, slip.id);
      setLastSeenSlipId(slip.id);
    }
    navigation.navigate('SalaryDetail', { slipId: slip.id });
  };

  const renderSlipItem = ({ item, index }: { item: SalarySlipSummary; index: number }) => {
    const isNew = index === 0 && lastSeenSlipId !== item.id;

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => handleOpenSlip(item)}
        style={[
          styles.card,
          isNew && styles.cardHighlight,
        ]}
      >
        {/* Card Header: Tiêu đề + Badge */}
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <View style={styles.iconCircle}>
              <Banknote size={20} color="#10B981" />
            </View>
            <View style={styles.headerTextContainer}>
              <Text style={styles.periodName} numberOfLines={1} ellipsizeMode="tail">
                Phiếu lương tháng {item.month}/{item.year}
              </Text>
              <Text style={styles.periodSub} numberOfLines={1} ellipsizeMode="tail">
                {(item.periodName || '').replace(/bảng lương|bang luong/gi, 'Bảng công')}
              </Text>
            </View>
          </View>

          {isNew ? (
            <View style={styles.newBadge}>
              <Sparkles size={11} color="#ffffff" style={{ marginRight: 3 }} />
              <Text style={styles.newBadgeText}>MỚI</Text>
            </View>
          ) : (
            <View style={styles.statusBadge}>
              <CheckCircle2 size={12} color="#10B981" style={{ marginRight: 3 }} />
              <Text style={styles.statusText}>Đã phát hành</Text>
            </View>
          )}
        </View>

        {/* Lương thực lãnh nổi bật */}
        <View style={styles.netSalaryRow}>
          <View>
            <Text style={styles.netSalaryLabel}>LƯƠNG THỰC LÃNH</Text>
            <Text style={styles.netSalarySub}>Kế toán đã duyệt chi</Text>
          </View>
          <View style={styles.netSalaryValueContainer}>
            <Text style={styles.netSalaryValue}>
              {formatSalaryCurrency(item.netSalary)}
            </Text>
          </View>
        </View>

        {/* 3 Cột tóm tắt tài chính */}
        <View style={styles.metricsContainer}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Tiền lương</Text>
            <Text style={styles.metricValue}>
              {formatAccountingAmount(item.totalIncome)}
            </Text>
          </View>

          <View style={styles.metricDivider} />

          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Khoản khác</Text>
            <Text style={[styles.metricValue, { color: '#38BDF8' }]}>
              {formatAccountingAmount(item.totalOther)}
            </Text>
          </View>

          <View style={styles.metricDivider} />

          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Giảm trừ</Text>
            <Text style={[styles.metricValue, { color: '#EF4444' }]}>
              {formatAccountingAmount(item.totalDeduction)}
            </Text>
          </View>
        </View>

        {/* Footer */}
        <View style={styles.cardFooter}>
          <Text style={styles.footerDate}>
            {item.salaryPublishedAt
              ? `Phát hành: ${new Date(item.salaryPublishedAt).toLocaleDateString('vi-VN')}`
              : `Tháng ${item.month}/${item.year}`}
          </Text>
          <View style={styles.viewDetailLink}>
            <Text style={styles.viewDetailText}>Xem phiếu kế toán</Text>
            <ChevronRight size={14} color="#10B981" />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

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
        <Text style={styles.headerTitle}>Phiếu lương</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Main Content */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Đang tải danh sách phiếu lương...</Text>
        </View>
      ) : slips.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FieldEmptyState
            icon={<Receipt size={32} color="#10B981" />}
            title="Chưa có phiếu lương"
            description="Phiếu lương hàng tháng sẽ xuất hiện tại đây ngay khi kế toán phát hành."
          />
        </View>
      ) : (
        <FlatList
          data={slips}
          keyExtractor={(item) => item.id}
          renderItem={renderSlipItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#10B981"
              colors={['#10B981']}
            />
          }
        />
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
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: 'rgba(24, 24, 27, 0.85)',
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  cardHighlight: {
    borderColor: 'rgba(16, 185, 129, 0.5)',
    backgroundColor: 'rgba(20, 32, 26, 0.9)',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 8,
  },
  headerTextContainer: {
    flex: 1,
    minWidth: 0,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
  },
  periodSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 1,
  },
  newBadge: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  newBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  statusBadge: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#10B981',
  },
  netSalaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.2)',
    marginBottom: 12,
  },
  netSalaryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#10B981',
    letterSpacing: 0.8,
  },
  netSalarySub: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  netSalaryValueContainer: {
    alignItems: 'flex-end',
  },
  netSalaryValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#34D399',
    letterSpacing: 0.3,
  },
  metricsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  metricDivider: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  footerDate: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  viewDetailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  viewDetailText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#10B981',
  },
});
