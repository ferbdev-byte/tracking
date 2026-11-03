import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, Alert, ActivityIndicator, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Calendar, Plus, Trash2, Info, ChevronLeft, ChevronRight, Check } from 'lucide-react-native';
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

export default function ExemptDaysModal({ visible, onClose, onSuccess }: ExemptDaysModalProps) {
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
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);
  const [note, setNote] = useState('');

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
      setSelectedDayNum(null);
      setNote('');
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

  const handleCreate = async () => {
    if (!selectedDayNum) {
      Alert.alert('Chưa chọn ngày', 'Vui lòng chọn ngày trong lịch bên dưới');
      return;
    }

    const dateStr = `${month}-${String(selectedDayNum).padStart(2, '0')}`;
    try {
      setActionLoading(true);
      const token = await getAuthToken();
      await axios.post(
        `${API_URL}/api/v1/exempt-days/my`,
        { date: dateStr, note: note.trim() || undefined },
        { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 }
      );

      Alert.alert('Thành công', `Đã đặt ngày nghỉ ${dateStr.split('-').reverse().join('/')}`);
      await fetchExemptDays(month);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      Alert.alert('Lỗi', err.response?.data?.error || 'Không thể đặt ngày nghỉ');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = (dateStr: string) => {
    const displayDate = dateStr.split('-').reverse().join('/');
    Alert.alert('Xác nhận xóa', `Bạn có chắc muốn xóa ngày nghỉ ${displayDate}?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            setActionLoading(true);
            const token = await getAuthToken();
            await axios.delete(`${API_URL}/api/v1/exempt-days/my/${dateStr}`, {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 10000
            });
            Alert.alert('Thành công', 'Đã xóa ngày nghỉ');
            await fetchExemptDays(month);
            if (onSuccess) onSuccess();
          } catch (err: any) {
            Alert.alert('Lỗi', err.response?.data?.error || 'Không thể xóa ngày nghỉ');
          } finally {
            setActionLoading(false);
          }
        }
      }
    ]);
  };

  // Build calendar days
  const [yearNum, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
  const declaredDates: string[] = data?.declaredDays?.map((d: any) => d.date) || [];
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
              <Text style={styles.headerTitle}>Ngày nghỉ linh hoạt</Text>
              <Text style={styles.headerSubtitle}>Tối đa 2 ngày / tháng</Text>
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

          {/* Quota Banner */}
          {data && (
            <View style={styles.quotaBanner}>
              <View style={styles.quotaLeft}>
                <Text style={styles.quotaLabel}>Hạn mức tháng:</Text>
                <Text style={styles.quotaValue}>{data.usedCount} / {data.maxAllowed ?? 4} ngày đã chọn</Text>
              </View>
              <View style={[styles.quotaBadge, { backgroundColor: data.remainingCount === 0 ? '#52D6A0' : '#7C3AED' }]}>
                <Text style={styles.quotaBadgeText}>
                  {data.remainingCount === 0 ? 'Đã đủ hạn mức' : `Còn lại ${data.remainingCount} ngày`}
                </Text>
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
              {/* Danh sách ngày đã chọn */}
              <View style={styles.section}>
                <Text style={styles.sectionHeader}>NGÀY NGHỈ ĐÃ CHỌN ({data?.declaredDays?.length || 0})</Text>
                {data?.declaredDays?.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyText}>Chưa có ngày nghỉ nào được chọn trong tháng này</Text>
                  </View>
                ) : (
                  data?.declaredDays?.map((item: any) => (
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
                      <TouchableOpacity
                        onPress={() => handleDelete(item.date)}
                        disabled={actionLoading}
                        style={styles.deleteBtn}
                      >
                        <Trash2 size={16} color="#FF7C8A" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>

              {/* Danh sách ngày bù tự động */}
              {fallbackDates.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.fallbackHeaderRow}>
                    <Info size={14} color="#D97706" />
                    <Text style={styles.fallbackHeaderText}>
                      NGÀY NGHỈ BÙ TỰ ĐỘNG ({fallbackDates.length})
                    </Text>
                  </View>
                  <Text style={styles.fallbackDesc}>
                    Do chưa chọn đủ 2 ngày, hệ thống tự động bù bằng Chủ nhật đầu tháng
                  </Text>
                  {fallbackDates.map((fDate: string) => (
                    <View key={fDate} style={styles.fallbackItem}>
                      <Text style={styles.fallbackDateText}>{fDate.split('-').reverse().join('/')}</Text>
                      <Text style={styles.fallbackTag}>Chủ nhật mặc định</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Lưới chọn ngày thêm (nếu usedCount < 2) */}
              {data && data.usedCount < 2 && (
                <View style={styles.section}>
                  <Text style={styles.sectionHeader}>CHỌN NGÀY NGHỈ MỚI</Text>
                  <Text style={styles.gridInstruction}>Chạm vào một ngày bên dưới để chọn:</Text>
                  
                  <View style={styles.daysGrid}>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dNum) => {
                      const dStr = `${month}-${String(dNum).padStart(2, '0')}`;
                      const isDeclared = declaredDates.includes(dStr);
                      const isFallback = fallbackDates.includes(dStr);
                      const isSelected = selectedDayNum === dNum;

                      return (
                        <TouchableOpacity
                          key={dNum}
                          disabled={isDeclared}
                          onPress={() => setSelectedDayNum(dNum)}
                          style={[
                            styles.dayCell,
                            isDeclared && styles.dayCellDeclared,
                            isFallback && styles.dayCellFallback,
                            isSelected && styles.dayCellSelected
                          ]}
                        >
                          <Text style={[
                            styles.dayCellText,
                            isDeclared && styles.dayCellTextDeclared,
                            isSelected && styles.dayCellTextSelected
                          ]}>
                            {dNum}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {selectedDayNum && (
                    <View style={styles.formContainer}>
                      <Text style={styles.selectedDayLabel}>
                        Đã chọn: <Text style={styles.selectedDayHighlight}>{selectedDayNum}/{monthNum}/{yearNum}</Text>
                      </Text>
                      <TextInput
                        value={note}
                        onChangeText={setNote}
                        placeholder="Ghi chú ngày nghỉ (tùy chọn)"
                        placeholderTextColor="#ABB4CB"
                        style={styles.input}
                      />
                      <TouchableOpacity
                        onPress={handleCreate}
                        disabled={actionLoading}
                        style={styles.confirmBtn}
                      >
                        {actionLoading ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <View style={styles.btnContent}>
                            <Check size={16} color="#FFFFFF" />
                            <Text style={styles.confirmBtnText}>Xác nhận đặt ngày nghỉ</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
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
