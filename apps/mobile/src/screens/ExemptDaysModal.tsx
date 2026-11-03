import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Calendar, Info, ChevronLeft, ChevronRight } from 'lucide-react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

interface ExemptDaysModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function ExemptDaysModal({ visible, onClose }: ExemptDaysModalProps) {
  const getInitialMonth = () => {
    const d = new Date();
    const vnTime = new Date(d.getTime() + (7 * 60 + d.getTimezoneOffset()) * 60000);
    const y = vnTime.getFullYear();
    const m = String(vnTime.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  };

  const [month, setMonth] = useState(getInitialMonth);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const fetchExemptDays = useCallback(async (targetMonth: string) => {
    try {
      setLoading(true);
      const token = await getAuthToken();
      if (!token) return;

      const res = await axios.get(`${API_URL}/api/v1/exempt-days/my?month=${targetMonth}`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000
      });

      setData(res.data);
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể tải danh sách ngày nghỉ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      fetchExemptDays(month);
    }
  }, [visible, month, fetchExemptDays]);

  const handleChangeMonth = (delta: number) => {
    const [y, m] = month.split('-').map(Number);
    let nextMonth = m + delta;
    let nextYear = y;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const nextMonthStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
    setMonth(nextMonthStr);
  };

  const [yearNum, monthNum] = month.split('-').map(Number);
  const fallbackDates: string[] = data?.fallbackDays || [];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <View style={styles.iconCircle}>
              <Calendar size={18} color="#7C3AED" />
            </View>
            <View>
              <Text style={styles.headerTitle}>Ngày nghỉ</Text>
              <Text style={styles.headerSubtitle}>Nghỉ 4 Chủ nhật đầu tháng</Text>
            </View>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={20} color="#64748B" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>
          {/* Month Selector Bar */}
          <View style={styles.monthSelector}>
            <TouchableOpacity onPress={() => handleChangeMonth(-1)} style={styles.navBtn}>
              <ChevronLeft size={20} color="#475569" />
            </TouchableOpacity>
            <View style={styles.monthCenter}>
              <Text style={styles.monthText}>Tháng {monthNum} / {yearNum}</Text>
              {data && (
                <Text style={styles.workDaysText}>Công chuẩn: {data.standardWorkDays} công</Text>
              )}
            </View>
            <TouchableOpacity onPress={() => handleChangeMonth(1)} style={styles.navBtn}>
              <ChevronRight size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          {/* Rule banner: from 11/2026 the first 4 Sundays; staff no longer choose days off */}
          {data && (
            <View style={styles.quotaBanner}>
              <View style={styles.quotaLeft}>
                <Text style={styles.quotaLabel}>Quy tắc tháng này:</Text>
                <Text style={styles.quotaValue}>{data.rule === 'LEGACY_DECLARED' ? 'Theo ngày đã chọn (tháng cũ)' : 'Nghỉ 4 Chủ nhật đầu tháng'}</Text>
              </View>
            </View>
          )}

          {loading ? (
            <View style={styles.centerLoading}>
              <ActivityIndicator size="large" color="#7C3AED" />
              <Text style={styles.loadingText}>Đang tải dữ liệu ngày nghỉ...</Text>
            </View>
          ) : (
            <>
              {/* Ngày đã chọn trước 11/2026 (chỉ xem) */}
              {data?.declaredDays?.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionHeader}>NGÀY NGHỈ ĐÃ CHỌN ({data.declaredDays.length})</Text>
                  {data.declaredDays.map((item: any) => (
                    <View key={item.id} style={styles.declaredItem}>
                      <View style={styles.declaredItemLeft}>
                        <View style={styles.dayBadge}>
                          <Text style={styles.dayBadgeText}>{item.date.split('-').reverse().join('/')}</Text>
                        </View>
                        {item.note && <Text style={styles.declaredNote}>{item.note}</Text>}
                        <Text style={styles.declaredCreator}>
                          Đặt bởi: {item.createdBy?.fullName || 'Hệ thống'} • {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* Danh sách ngày bù tự động */}
              {fallbackDates.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.fallbackHeaderRow}>
                    <Info size={14} color="#D97706" />
                    <Text style={styles.fallbackHeaderText}>
                      {data?.rule === 'LEGACY_DECLARED' ? 'NGÀY NGHỈ BÙ TỰ ĐỘNG' : 'CHỦ NHẬT NGHỈ'} ({fallbackDates.length})
                    </Text>
                  </View>
                  <Text style={styles.fallbackDesc}>
                    {data?.rule === 'LEGACY_DECLARED' ? 'Do chưa chọn đủ 2 ngày, hệ thống tự động bù bằng Chủ nhật đầu tháng' : 'Từ tháng 11/2026 nghỉ cố định 4 Chủ nhật đầu tháng; không chọn ngày nghỉ.'}
                  </Text>
                  {fallbackDates.map((fDate: string) => (
                    <View key={fDate} style={styles.fallbackItem}>
                      <Text style={styles.fallbackDateText}>{fDate.split('-').reverse().join('/')}</Text>
                      <Text style={styles.fallbackTag}>Chủ nhật</Text>
                    </View>
                  ))}
                </View>
              )}

            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#242C40',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#1A2030',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#F5F6FB',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#8291A8',
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#141925',
  },
  content: {
    flex: 1,
  },
  scrollInner: {
    padding: 16,
    paddingBottom: 40,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1A2030',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginBottom: 12,
  },
  navBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#141925',
  },
  monthCenter: {
    alignItems: 'center',
  },
  monthText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F5F6FB',
  },
  workDaysText: {
    fontSize: 11,
    color: '#8291A8',
    marginTop: 2,
  },
  quotaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF5FF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    padding: 12,
    marginBottom: 16,
  },
  quotaLeft: {},
  quotaLabel: {
    fontSize: 11,
    color: '#6B21A8',
    fontWeight: '600',
  },
  quotaValue: {
    fontSize: 14,
    color: '#581C87',
    fontWeight: '800',
    marginTop: 2,
  },
  quotaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  quotaBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  centerLoading: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 12,
    color: '#8291A8',
  },
  section: {
    marginBottom: 18,
    backgroundColor: '#1A2030',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: '#8291A8',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  emptyBox: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#ABB4CB',
    fontStyle: 'italic',
  },
  declaredItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF5FF',
    borderWidth: 1,
    borderColor: '#F3E8FF',
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  declaredItemLeft: {
    flex: 1,
  },
  dayBadge: {
    backgroundColor: '#FF986A',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  dayBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  declaredNote: {
    fontSize: 12,
    color: '#242C40',
    marginBottom: 3,
  },
  declaredCreator: {
    fontSize: 10,
    color: '#8291A8',
  },
  deleteBtn: {
    padding: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    marginLeft: 10,
  },
  fallbackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  fallbackHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.8,
  },
  fallbackDesc: {
    fontSize: 11,
    color: '#8291A8',
    marginBottom: 8,
  },
  fallbackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    padding: 8,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  fallbackDateText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  fallbackTag: {
    fontSize: 10,
    color: '#B45309',
    fontWeight: '600',
  },
  gridInstruction: {
    fontSize: 11,
    color: '#8291A8',
    marginBottom: 10,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayCell: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#141925',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dayCellDeclared: {
    backgroundColor: '#2C2529',
    borderColor: '#FA5D19',
    opacity: 0.6,
  },
  dayCellFallback: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  dayCellSelected: {
    backgroundColor: '#FF986A',
    borderColor: '#FA5D19',
  },
  dayCellText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ABB4CB',
  },
  dayCellTextDeclared: {
    color: '#FFB78A',
  },
  dayCellTextSelected: {
    color: '#0E1119',
  },
  formContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  selectedDayLabel: {
    fontSize: 12,
    color: '#ABB4CB',
    marginBottom: 8,
  },
  selectedDayHighlight: {
    fontWeight: '800',
    color: '#7C3AED',
  },
  input: {
    backgroundColor: '#242C40',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
    color: '#F5F6FB',
    marginBottom: 10,
  },
  confirmBtn: {
    backgroundColor: '#FF986A',
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
