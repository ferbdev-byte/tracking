import ScreenReveal from '../components/ui/ScreenReveal';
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
  Clock,
  Sparkles,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import {
  getMyPayrollSlips,
  PayrollSlipSummary,
} from '../api/payroll';
import { theme } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import FieldEmptyState from '../components/FieldEmptyState';

const LAST_SEEN_SLIP_KEY = 'last_seen_payroll_slip_id';

export default function PayrollListScreen({ navigation }: any) {
  const [slips, setSlips] = useState<PayrollSlipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSeenSlipId, setLastSeenSlipId] = useState<string | null>(null);

  const fetchSlips = async () => {
    try {
      const [data, seenId] = await Promise.all([
        getMyPayrollSlips(),
        AsyncStorage.getItem(LAST_SEEN_SLIP_KEY),
      ]);
      setSlips(data);
      setLastSeenSlipId(seenId);
    } catch (err: any) {
      if (__DEV__) console.warn('[PayrollList] Error fetching slips:', err);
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

  const handleOpenSlip = async (slip: PayrollSlipSummary) => {
    hapticFeedback.action();
    // Nếu đây là phiếu mới nhất, lưu đã xem để tắt badge
    if (slips.length > 0 && slips[0].id === slip.id) {
      await AsyncStorage.setItem(LAST_SEEN_SLIP_KEY, slip.id);
      setLastSeenSlipId(slip.id);
    }
    navigation.navigate('PayrollDetail', { slipId: slip.id });
  };

  const renderSlipItem = ({ item, index }: { item: PayrollSlipSummary; index: number }) => {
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
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <View style={styles.iconCircle}>
              <FileSpreadsheet size={20} color="#FF986A" />
            </View>
            <View style={styles.headerTextContainer}>
              <Text style={styles.periodName} numberOfLines={1} ellipsizeMode="tail">
                Bảng công tháng {item.month}/{item.year}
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
              <CheckCircle2 size={12} color="#52D6A0" style={{ marginRight: 3 }} />
              <Text style={styles.statusText}>Đã phát hành</Text>
            </View>
          )}
        </View>

        {/* Effective Work Days Highlight */}
        <View style={styles.effectiveRow}>
          <View>
            <Text style={styles.effectiveLabel}>CÔNG TÍNH</Text>
            <Text style={styles.effectiveSub}>min(thực tế, chuẩn)</Text>
          </View>
          <View style={styles.effectiveValueContainer}>
            <Text style={styles.effectiveValue}>
              {item.effectiveWorkDays != null ? item.effectiveWorkDays : '--'}
            </Text>
            <Text style={styles.effectiveUnit}>công</Text>
          </View>
        </View>

        {/* Work Metrics Chips */}
        <View style={styles.metricsContainer}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Công chuẩn</Text>
            <Text style={styles.metricValue}>
              {item.standardWorkDays != null ? item.standardWorkDays : '--'}
            </Text>
          </View>

          <View style={styles.metricDivider} />

          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Công thực tế</Text>
            <Text style={styles.metricValue}>
              {item.actualWorkDays != null ? item.actualWorkDays : '--'}
            </Text>
          </View>

          <View style={styles.metricDivider} />

          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Nghỉ</Text>
            <Text style={[styles.metricValue, { color: '#F4C46A' }]}>
              {item.leaveDays ?? 0} ngày ({item.leaveHours ?? 0}h)
            </Text>
          </View>

          <View style={styles.metricDivider} />

          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>Tăng ca</Text>
            <Text style={[styles.metricValue, { color: '#52D6A0' }]}>
              {item.overtimeHours != null ? `${item.overtimeHours}h` : '0h'}
            </Text>
          </View>
        </View>

        {/* Footer / CTA */}
        <View style={styles.cardFooter}>
          <Text style={styles.footerDate}>
            {item.publishedAt
              ? `Phát hành: ${new Date(item.publishedAt).toLocaleDateString('vi-VN')}`
              : 'Đã hoàn tất'}
          </Text>
          <View style={styles.viewDetailBtn}>
            <Text style={styles.viewDetailText}>Xem chi tiết</Text>
            <ChevronRight size={14} color="#FF986A" />
          </View>
        </View>
      </TouchableOpacity>
    );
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
        <Text style={styles.headerTitle}>Bảng công của tôi</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Main Body */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FF986A" />
          <Text style={styles.loadingText}>Đang tải bảng công...</Text>
        </View>
      ) : slips.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FieldEmptyState
            title="Chưa có bảng công"
            description="Khi kỳ công được phát hành, bảng công của bạn sẽ xuất hiện tại đây kèm thông báo chi tiết."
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
              tintColor="#FF986A"
              colors={['#0A7EA4']}
            />
          }
        />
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
  listContent: {
    padding: 16,
    paddingBottom: 40,
  },
  loadingContainer: {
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
    backgroundColor: '#1A2030',
    borderRadius: 26,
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
    borderColor: 'rgba(16, 185, 129, 0.4)',
    backgroundColor: 'rgba(24, 30, 28, 0.9)',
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
    backgroundColor: 'rgba(255, 130, 72, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.25)',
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
    backgroundColor: '#FF986A',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  newBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0E1119',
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
    color: '#52D6A0',
  },
  effectiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 12,
  },
  effectiveLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0A7EA4',
    letterSpacing: 0.5,
  },
  effectiveSub: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.45)',
    marginTop: 1,
  },
  effectiveValueContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  effectiveValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
  },
  effectiveUnit: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.6)',
    fontWeight: '600',
  },
  metricsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 12,
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 3,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  metricDivider: {
    width: 1,
    height: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  footerDate: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  viewDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewDetailText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0A7EA4',
  },
});
