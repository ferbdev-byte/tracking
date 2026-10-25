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
  Sparkles,
  CheckCircle2,
  Receipt,
  FileText,
  FileImage,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import {
  getMySalarySlips,
  SalarySlipSummary,
  formatVND,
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
    const isPdf = item.salaryFileType === 'pdf';
    const hasFile = Boolean(item.hasSalaryFile ?? item.salaryFileUrl);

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
            <View style={[styles.iconCircle, isPdf ? styles.iconCirclePdf : hasFile ? styles.iconCircleImg : styles.iconCircleDoc]}>
              {isPdf ? (
                <FileText size={20} color="#F43F5E" />
              ) : hasFile ? (
                <FileImage size={20} color="#FF986A" />
              ) : (
                <Receipt size={20} color="#52D6A0" />
              )}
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
              <CheckCircle2 size={12} color="#52D6A0" style={{ marginRight: 3 }} />
              <Text style={styles.statusText}>Đã phát hành</Text>
            </View>
          )}
        </View>

        {/* Tóm tắt Thực lĩnh & thông tin */}
        <View style={styles.summaryBox}>
          <View style={styles.summaryLeft}>
            <Text style={styles.summaryLabel}>Thực lĩnh</Text>
            <Text style={styles.summaryAmount}>{formatVND(item.netSalary)}</Text>
          </View>
          <View style={styles.summaryRight}>
            {hasFile ? (
              <View style={[styles.fileTag, isPdf ? styles.fileTagPdf : styles.fileTagImg]}>
                <Text style={[styles.fileTagText, isPdf ? styles.fileTagTextPdf : styles.fileTagTextImg]}>
                  {isPdf ? 'TÀI LIỆU PDF' : 'ẢNH GỐC'}
                </Text>
              </View>
            ) : (
              <View style={styles.fileTagDigital}>
                <Text style={styles.fileTagTextDigital}>ĐIỆN TỬ</Text>
              </View>
            )}
            {item.actualWorkDays != null && (
              <Text style={styles.workDaysText}>
                {item.actualWorkDays}{item.standardWorkDays ? `/${item.standardWorkDays}` : ''} công
              </Text>
            )}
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
            <Text style={styles.viewDetailText}>Xem chi tiết</Text>
            <ChevronRight size={14} color="#52D6A0" />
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
        <Text style={styles.headerTitle}>Phiếu lương</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Main Content */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#52D6A0" />
          <Text style={styles.loadingText}>Đang tải danh sách phiếu lương...</Text>
        </View>
      ) : slips.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FieldEmptyState
            icon={<Receipt size={32} color="#52D6A0" />}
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
              tintColor="#52D6A0"
              colors={['#52D6A0']}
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
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(9, 10, 15, 0.95)',
  },
  backBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  headerTitle: {
    fontSize: 22,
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
  iconCirclePdf: {
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderColor: 'rgba(244, 63, 94, 0.25)',
  },
  iconCircleImg: {
    backgroundColor: 'rgba(255, 130, 72, 0.12)',
    borderColor: 'rgba(255, 130, 72, 0.25)',
  },
  iconCircleDoc: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  summaryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 12,
  },
  summaryLeft: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    fontWeight: '500',
    marginBottom: 2,
  },
  summaryAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: '#52D6A0',
    letterSpacing: 0.3,
  },
  summaryRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  workDaysText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.45)',
  },
  fileTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  fileTagPdf: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  fileTagImg: {
    backgroundColor: 'rgba(255, 130, 72, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 130, 72, 0.3)',
  },
  fileTagDigital: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 0,
  },
  fileTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  fileTagTextPdf: {
    color: '#F43F5E',
  },
  fileTagTextImg: {
    color: '#FF986A',
  },
  fileTagTextDigital: {
    fontSize: 10,
    fontWeight: '800',
    color: '#52D6A0',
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
    color: '#52D6A0',
  },
});
