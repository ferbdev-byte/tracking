import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, RefreshControl, AppState, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, Plus, Clock, FileText, Check } from 'lucide-react-native';
import AnimatedButton from '../components/AnimatedButton';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import DatePickerModal, { formatDay, formatVnTime } from '../components/DatePickerModal';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Chip, ChipTone, ScreenHeader, Sheet, StateView, Toast, ToastType, errorStateKind, errorStatus } from '../components/ui';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { TEAM_ROLES } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';
import { gonOn, UI_GON } from '../navigation/uiGon';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
// Kiểu D · Vòng Ngọc (B270, theme/uiKieu.ts): tonal tiles without lines, pill choices, the pearl button for "Tạo đơn"
const KIEU_D = UI_KIEU === 'd';

// D: the field being typed in wears the action colour, 2 px (he-thong.md 7.5); the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, KIEU_D && on && styles.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

export const LEAVE_TYPES: Record<string, string> = {
  'SICK': 'Nghỉ ốm',
  'ANNUAL': 'Nghỉ', // B247b: the company has no annual leave; old rows keep the enum and read "Nghỉ", the form no longer offers it
  'UNPAID': 'Nghỉ không lương',
  'OTHER': 'Khác'
};

// B240f vòng 2: the company has no annual leave (owner 26/12 10:38): the full form drops it as B247b does, and the
// slimmed form (staff, office, accountant) offers only these; quản lý keeps the full list
const pickTypes = (): Record<string, string> => gonOn() ? { SICK: LEAVE_TYPES.SICK, OTHER: 'Việc nhà hoặc khác' } : LEAVE_TYPES;

export const LEAVE_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  'PENDING': { label: 'Chờ duyệt', tone: 'warn' },
  'APPROVED': { label: 'Đã ghi', tone: 'ok' },
  'REJECTED': { label: 'Từ chối', tone: 'danger' },
  'CANCELLED': { label: 'Đã hủy', tone: 'mute' }
};

export const BULK_LIMIT = 50;
const isNetworkError = (e: any) => e?.message === 'Network Error' || e?.code === 'ECONNABORTED';

const getErrorMsg = (e: any, url: string) => {
  if (__DEV__) {
    console.warn(`API Error [${url}]:`, e.response?.data || e.message);
  }
  if (isNetworkError(e)) {
    return 'Máy chủ đang khởi động, vui lòng đợi và thử lại sau ít phút.';
  }
  return 'Không thể tải dữ liệu, vui lòng thử lại sau.';
};

/** Roles that get the approval queue (IA §5.1–5.2); the server still enforces leave.approve and scope. */
export const isApproverRole = (role?: string | null) => TEAM_ROLES.includes(String(role || '').toUpperCase());

/** "Đơn của tôi" = the viewer's own requests only, whatever scope the server returned (MW-051). */
export const myLeaves = (leaves: any[], userId: string | null) => (userId ? leaves.filter(l => l.userId === userId) : leaves);
/** Approval queue = other people's PENDING requests in the returned scope; never the viewer's own. */
export const approvalQueue = (leaves: any[], userId: string | null) => leaves.filter(l => l.status === 'PENDING' && !!userId && l.userId !== userId);

/** Vietnamese summary of a bulk-decision response ({ data: { successIds, errors } }). */
export function bulkResultMessage(status: 'APPROVED' | 'REJECTED', requested: number, successIds: string[], errors: { id: string; reason: string }[]): { message: string; type: ToastType } {
  const verb = status === 'APPROVED' ? 'duyệt' : 'từ chối';
  if (errors.length === 0) return { message: `Đã ${verb} thành công ${successIds.length} đơn`, type: 'success' };
  if (successIds.length === 0) return { message: `Thất bại: ${errors[0]?.reason || 'Không thể xử lý đơn'} (${errors.length} đơn lỗi)`, type: 'danger' };
  return { message: `Đã xử lý ${successIds.length}/${requested} đơn. ${errors.length} đơn bị bỏ qua (${errors[0].reason})`, type: 'warning' };
}

export type Decision = { status: 'APPROVED' | 'REJECTED'; ids: string[]; bulk: boolean };

/**
 * Same endpoints and payloads as web-admin /leaves: PUT /leaves/:id/status ({status} or
 * {status:'REJECTED', rejectReason}) and POST /leaves/bulk-decision ({ids, status, rejectReason}).
 * Resolves with the ids the server actually changed and the per-id refusals.
 */
export async function submitLeaveDecision(decision: Decision, rejectReason: string): Promise<{ successIds: string[]; errors: { id: string; reason: string }[] }> {
  const token = await getAuthToken();
  const config = { headers: { Authorization: `Bearer ${token}` }, timeout: 60000 };
  if (!decision.bulk) {
    const body = decision.status === 'REJECTED' ? { status: 'REJECTED', rejectReason } : { status: 'APPROVED' };
    await axios.put(`${API_URL}/api/v1/leaves/${decision.ids[0]}/status`, body, config);
    return { successIds: [decision.ids[0]], errors: [] };
  }
  const res = await axios.post(`${API_URL}/api/v1/leaves/bulk-decision`, {
    ids: decision.ids,
    status: decision.status,
    rejectReason: decision.status === 'REJECTED' ? rejectReason : undefined,
  }, config);
  const result = res.data?.data || {};
  return { successIds: result.successIds || [], errors: result.errors || [] };
}

export function LeaveCard({ item, onCancel }: { item: any; onCancel?: () => void }) {
  const st = LEAVE_STATUS[item.status] || { label: item.status, tone: 'mute' as ChipTone };
  return (
    <Card style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardType}>{LEAVE_TYPES[item.type] || item.type}</Text>
        <Chip label={st.label} tone={st.tone} />
      </View>
      <View style={styles.row}>
        <Clock size={14} color={theme.colors.inkMuted} />
        <Text style={styles.cardDates}>Từ {formatDay(item.startDate)} — Đến {formatDay(item.endDate)}</Text>
      </View>
      <View style={styles.row}>
        <FileText size={14} color={theme.colors.inkMuted} />
        <Text style={styles.cardReason} numberOfLines={3}>{item.reason}</Text>
      </View>
      {item.status === 'REJECTED' && item.rejectReason ? (
        <View style={styles.rejectBox}>
          <Text style={styles.cardReject}>Từ chối: {item.rejectReason}</Text>
        </View>
      ) : null}
      {onCancel && item.status === 'PENDING' ? (
        <Button title="Hủy đơn xin nghỉ" variant="danger" size="sm" onPress={onCancel} accessibilityLabel="Hủy đơn xin nghỉ phép" style={styles.cardBtn} />
      ) : null}
    </Card>
  );
}

export function ApprovalCard({ item, selected, onToggle, onApprove, onReject, disabled }: {
  item: any; selected: boolean; onToggle: () => void; onApprove: () => void; onReject: () => void; disabled?: boolean;
}) {
  const name = item.user?.fullName || 'Chưa cập nhật';
  return (
    <Card style={styles.card} variant={selected ? 'outlined' : 'surface'}>
      <View style={styles.cardHeader}>
        <TouchableOpacity
          onPress={onToggle}
          style={styles.checkHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected, disabled }}
          aria-checked={selected}
          accessibilityLabel={`Chọn đơn của ${name}`}
          disabled={disabled}
        >
          <View style={[styles.checkbox, selected && styles.checkboxOn]}>{selected ? <Check size={14} color={theme.colors.onNavy} /> : null}</View>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardType}>{name}</Text>
          <Text style={styles.meta}>{item.user?.employeeCode ? `Mã NV: ${item.user.employeeCode}` : 'Chưa có mã'}</Text>
        </View>
        <Chip label={LEAVE_STATUS.PENDING.label} tone="warn" />
      </View>
      <Text style={styles.cardDates}>{LEAVE_TYPES[item.type] || item.type} · Từ {formatDay(item.startDate)} — Đến {formatDay(item.endDate)}</Text>
      <Text style={styles.cardReason} numberOfLines={3}>{item.reason}</Text>
      {item.createdAt ? <Text style={styles.meta}>Gửi {formatVnTime(item.createdAt)} (giờ VN)</Text> : null}
      <View style={styles.actionsRow}>
        {/* D: one filled action on a screen (the pearl Tạo đơn; the bulk bar's Duyệt while the pearl steps aside), so a card's own Duyệt is the tonal pill */}
        <Button title="Duyệt" size="sm" variant={KIEU_D ? 'secondary' : 'primary'} onPress={onApprove} disabled={disabled} accessibilityLabel={`Duyệt đơn của ${name}`} style={{ flex: 1 }} />
        <Button title="Từ chối" size="sm" variant="danger" onPress={onReject} disabled={disabled} accessibilityLabel={`Từ chối đơn của ${name}`} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

export default function LeaveScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const [leaves, setLeaves] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [me, setMe] = useState<{ id: string | null; role: string | null }>({ id: null, role: null });
  const [tabChoice, setTabChoice] = useState<'mine' | 'approve'>(route?.params?.tab === 'approve' ? 'approve' : 'mine');

  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState('OTHER');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [decision, setDecision] = useState<Decision | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reasonMissing, setReasonMissing] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);

  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    AsyncStorage.getItem('user').then(raw => {
      const u = raw ? JSON.parse(raw) : null;
      setMe({ id: u?.id || null, role: u?.role ? String(u.role).toUpperCase() : null });
    }).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchLeaves();
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        fetchLeaves();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchLeaves();
      }
    }, 20000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, []);

  // Failures (also from the 20 s poll) only update the in-screen state — never a repeating dialog (MW-042).
  const fetchLeaves = async (isRetry = false) => {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/leaves`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      if (!mounted.current) return;
      setLeaves(response.data.data || []);
      setLoadError(null);
      setLoadedOnce(true);
      setUpdatedAt(formatVnTime(Date.now()));
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (!isRetry && isNetworkError(e)) {
        setTimeout(() => fetchLeaves(true), 2000);
        return;
      }
      if (!mounted.current) return;
      getErrorMsg(e, `${API_URL}/api/v1/leaves`);
      setLoadError(e);
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchLeaves();
  };

  const resetForm = () => {
    setStartDate('');
    setEndDate('');
    setReason('');
    setFormError(null);
    setSubmitError(null);
  };

  const handleSubmit = async (retryCount = 0) => {
    if (!startDate || !endDate || !reason.trim()) {
      hapticFeedback.warning();
      setFormError('Vui lòng nhập đầy đủ từ ngày, đến ngày và lý do');
      return;
    }
    setFormError(null);
    setSubmitError(null);
    setSubmitting(true);
    try {
      const token = await getAuthToken();
      const created = await axios.post(`${API_URL}/api/v1/leaves`, {
        type,
        startDate,
        endDate,
        reason
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 90000
      });
      setShowForm(false);
      resetForm();
      fetchLeaves();
      hapticFeedback.success();
      // Đề xuất B240f vòng 2: a server that records the day at once (B247) answers APPROVED; say so, and that the manager knows
      const span = startDate === endDate ? formatDay(startDate) : `${formatDay(startDate)} – ${formatDay(endDate)}`;
      setToast({ message: UI_GON && created.data?.data?.status === 'APPROVED' ? `Đã ghi nghỉ ${span}, đã báo quản lý` : 'Đã tạo đơn xin phép', type: 'success' });
      setSubmitting(false);
    } catch (e: any) {
      console.warn(`[Leave Submit Error] status: ${e.response?.status}, data:`, e.response?.data);
      const status = e.response?.status;
      const isNetworkOrTimeout = isNetworkError(e);
      const isRetryableServerErr = status === 502 || status === 503 || status === 504;

      if ((isNetworkOrTimeout || isRetryableServerErr) && retryCount < 2) {
        const backoff = (retryCount + 1) * 2000;
        setTimeout(() => handleSubmit(retryCount + 1), backoff);
      } else if (status === 409 && retryCount > 0) {
        setShowForm(false);
        resetForm();
        fetchLeaves();
        setToast({ message: 'Đã tạo đơn xin phép (từ lần gửi trước)', type: 'success' });
        setSubmitting(false);
      } else {
        let msg = 'Không thể gửi đơn, vui lòng thử lại sau.';
        if (status === 409) {
          msg = 'Trùng ngày với đơn đang chờ duyệt hoặc đã duyệt.';
        } else if (status === 400) {
          msg = 'Dữ liệu không hợp lệ. Kiểm tra lại ngày (đến ngày không trước từ ngày) và lý do.';
        } else if (status === 401 || status === 403) {
          msg = 'Phiên đăng nhập hết hạn hoặc không có quyền';
        } else if (status === 429) {
          msg = 'Máy chủ đang bận, vui lòng thử lại sau ít phút.';
        } else if (isNetworkOrTimeout) {
          msg = 'Máy chủ đang khởi động hoặc mạng yếu, vui lòng thử lại.';
        }
        hapticFeedback.error();
        setSubmitError(msg);
        setSubmitting(false);
      }
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const token = await getAuthToken();
      await axios.post(`${API_URL}/api/v1/leaves/${cancelTarget.id}/cancel`, {}, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      setCancelTarget(null);
      fetchLeaves();
      setToast({ message: 'Đã hủy đơn xin phép', type: 'success' });
    } catch (e: any) {
      const status = errorStatus(e);
      setCancelError(
        status === 400 ? 'Không thể hủy đơn: đơn không còn ở trạng thái Chờ duyệt.'
          : status === 403 ? 'Không thể hủy đơn: chỉ hủy được đơn của chính bạn.'
          : isNetworkError(e) ? 'Không thể hủy đơn: máy chủ đang khởi động hoặc mạng yếu, vui lòng thử lại.'
          : 'Không thể hủy đơn, vui lòng thử lại sau.'
      );
    } finally {
      setCancelling(false);
    }
  };

  const toggleSelect = (id: string) => {
    hapticFeedback.selection();
    if (!selected.has(id) && selected.size >= BULK_LIMIT) {
      setToast({ message: `Tối đa ${BULK_LIMIT} đơn mỗi lần`, type: 'warning' });
      return;
    }
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openDecision = (d: Decision) => {
    setDecision(d);
    setRejectReason('');
    setReasonMissing(false);
    setDecisionError(null);
  };

  const applyLocal = (ids: string[], status: 'APPROVED' | 'REJECTED', why: string) => {
    const done = new Set(ids);
    setLeaves(prev => prev.map(l => (done.has(l.id) ? { ...l, status, rejectReason: status === 'REJECTED' ? why : null } : l)));
    setSelected(prev => new Set([...prev].filter(id => !done.has(id))));
  };

  const executeDecision = async () => {
    if (!decision) return;
    const why = rejectReason.trim();
    if (decision.status === 'REJECTED' && !why) {
      hapticFeedback.warning();
      setReasonMissing(true);
      return;
    }
    setDeciding(true);
    setDecisionError(null);
    try {
      const { successIds, errors } = await submitLeaveDecision(decision, why);
      applyLocal(successIds, decision.status, why);
      if (!decision.bulk) {
        setToast({ message: decision.status === 'APPROVED' ? 'Đã duyệt đơn thành công' : 'Đã từ chối đơn', type: 'success' });
      } else {
        setToast(bulkResultMessage(decision.status, decision.ids.length, successIds, errors));
        if (errors.length) fetchLeaves();
      }
      hapticFeedback.success();
      setDecision(null);
    } catch (e: any) {
      const status = errorStatus(e);
      if (!decision.bulk && (status === 400 || status === 409)) {
        setToast({ message: 'Đơn này đã được xử lý trước đó', type: 'warning' });
        setDecision(null);
        fetchLeaves();
      } else {
        hapticFeedback.error();
        const server = e?.response?.data?.error;
        setDecisionError(
          status === 403 ? 'Bạn không có quyền duyệt đơn này (cần leave.approve trong phạm vi được gán).'
            : status === 429 ? 'Máy chủ đang bận, vui lòng thử lại sau ít phút.'
            : isNetworkError(e) ? 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
            : (typeof server === 'string' && server) || 'Không thể xử lý đơn, vui lòng thử lại.'
        );
      }
    } finally {
      setDeciding(false);
    }
  };

  const approver = isApproverRole(me.role);
  const tab = approver ? tabChoice : 'mine';
  const mine = myLeaves(leaves, me.id);
  const queue = approver ? approvalQueue(leaves, me.id) : [];
  const ownPending = mine.filter(l => l.status === 'PENDING').length;
  const selectedInQueue = queue.filter(l => selected.has(l.id)).map(l => l.id);
  const allSelected = queue.length > 0 && queue.slice(0, BULK_LIMIT).every(l => selected.has(l.id));
  const errorKind = loadError ? errorStateKind(loadError) : null;
  const loadErrorText = loadError ? `${getErrorMsg(loadError, '')} Đã tự thử lại 1 lần sau 2 giây.` : undefined;

  const header = (
    <View style={{ gap: theme.spacing.s3, marginBottom: theme.spacing.s3 }}>
      {approver ? (
        <View style={styles.seg} accessibilityRole="tablist">
          {([['mine', 'Đơn của tôi'], ['approve', `Chờ duyệt (${queue.length})`]] as const).map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.segItem, tab === key && styles.segItemOn]}
              onPress={() => { hapticFeedback.selection(); setTabChoice(key); }}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              aria-selected={tab === key}
            >
              <Text style={[styles.segText, tab === key && styles.segTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
      <Text style={styles.hint}>{updatedAt ? `Cập nhật ${updatedAt} · ` : ''}tự làm mới mỗi 20 giây khi mở app · kéo xuống để làm mới</Text>
      {loadError && loadedOnce && errorKind !== 'noPermission' ? (
        <StateView kind="error" error={loadError} title="Chưa làm mới được danh sách đơn" message={errorKind === 'error' ? loadErrorText : undefined} onRetry={onRefresh} />
      ) : null}
      {tab === 'approve' ? (
        <>
          <Text style={styles.hint}>{me.role === 'MANAGER' ? 'Phạm vi: phòng/đội bạn được gán.' : 'Phạm vi: toàn tổ chức.'} Không tự duyệt đơn của mình; từ chối phải có lý do.</Text>
          {ownPending > 0 ? <Text style={styles.hint}>Bạn có {ownPending} đơn đang chờ — không tự duyệt được; người có quyền khác sẽ duyệt.</Text> : null}
          {queue.length > 0 ? (
            <Button
              title={allSelected ? 'Bỏ chọn tất cả' : `Chọn tất cả (${Math.min(queue.length, BULK_LIMIT)})`}
              variant="ghost"
              size="sm"
              style={{ alignSelf: 'flex-start' }}
              onPress={() => setSelected(allSelected ? new Set() : new Set(queue.slice(0, BULK_LIMIT).map(l => l.id)))}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );

  let content: React.ReactNode;
  if (loading && !loadedOnce && !loadError) {
    content = <StateView kind="loading" title="Đang tải đơn nghỉ…" style={styles.inset} />;
  } else if (errorKind === 'noPermission') {
    content = (
      <StateView
        kind="noPermission"
        title="Không có quyền xem đơn nghỉ"
        message="Tài khoản thiếu quyền leave.view, máy chủ trả 403. Tạo đơn cần leave.create; duyệt cần leave.approve."
        action={{ label: 'Quay lại', onPress: () => navigation.goBack() }}
        style={styles.inset}
      />
    );
  } else if (loadError && !loadedOnce) {
    content = <StateView kind="error" error={loadError} title="Không tải được danh sách đơn" message={errorKind === 'error' ? loadErrorText : undefined} onRetry={onRefresh} style={styles.inset} />;
  } else {
    const data = tab === 'approve' ? queue : mine;
    content = (
      <FlatList initialNumToRender={12} maxToRenderPerBatch={12} windowSize={7}
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.duration(250).delay(Math.min(index * 50, 300))}>
            {tab === 'approve' ? (
              <ApprovalCard
                item={item}
                selected={selected.has(item.id)}
                disabled={deciding}
                onToggle={() => toggleSelect(item.id)}
                onApprove={() => openDecision({ status: 'APPROVED', ids: [item.id], bulk: false })}
                onReject={() => openDecision({ status: 'REJECTED', ids: [item.id], bulk: false })}
              />
            ) : (
              <LeaveCard item={item} onCancel={() => { setCancelError(null); setCancelTarget(item); }} />
            )}
          </Animated.View>
        )}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, selectedInQueue.length && tab === 'approve' ? { paddingBottom: TAB_BAR_HEIGHT + 140 } : null]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.navy} />}
        ListEmptyComponent={
          tab === 'approve' ? (
            <StateView kind="empty" title="Không có đơn chờ duyệt" message='Trong phạm vi bạn được gán, không còn đơn nào ở trạng thái "Chờ duyệt".' />
          ) : (
            <StateView
              kind="empty"
              title="Chưa có đơn xin phép"
              message="Bấm vào nút dấu cộng (+) ở góc phải trên để tạo đơn xin nghỉ mới."
              action={{ label: 'Tạo đơn xin nghỉ', onPress: () => setShowForm(true) }}
            />
          )
        }
      />
    );
  }

  // Đề xuất B240: "Tạo đơn" is an extended floating button in the thumb zone (bottom right), no longer a "+" in the header;
  // the form's sheet closes itself. It steps aside while the approver's bulk bar is up.
  // B270 kiểu D: it is the screen's one pearl button (ui/Button `pearl`), still floating in the thumb zone
  const addButton = KIEU_D ? (
    <Button pearl={Plus} title="Tạo đơn" haptic={false} onPress={() => { hapticFeedback.touch(); setShowForm(true); }} accessibilityLabel="Tạo đơn xin nghỉ mới"
      style={[styles.fabPearl, { bottom: insets.bottom + theme.spacing.xl }]} textStyle={styles.fabPearlTitle} />
  ) : (
    <AnimatedButton style={[styles.fab, { bottom: insets.bottom + theme.spacing.xl }]} onPress={() => { hapticFeedback.touch(); setShowForm(true); }}
      accessibilityRole="button" accessibilityLabel="Tạo đơn xin nghỉ mới">
      <Plus size={22} color={theme.colors.onNavy} strokeWidth={2.6} />
      <Text style={styles.fabText}>Tạo đơn</Text>
    </AnimatedButton>
  );

  const decisionCount = decision?.ids.length || 0;
  const approvePearl = KIEU_D && decision?.status !== 'REJECTED';
  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Leave"
        title="Nghỉ phép"
        subtitle={approver ? 'Đơn của bạn và đơn chờ duyệt' : 'Tạo, theo dõi và hủy đơn của bạn'}
        onBack={() => { hapticFeedback.touch(); navigation.goBack(); }}
      />

      {content}
      {!showForm && !(tab === 'approve' && selectedInQueue.length > 0) ? addButton : null}

      {tab === 'approve' && selectedInQueue.length > 0 ? (
        <View style={styles.bulkBar} accessibilityLabel={`Đã chọn ${selectedInQueue.length} đơn`}>
          <Text style={styles.bulkText}>Đã chọn {selectedInQueue.length} đơn · tối đa {BULK_LIMIT} mỗi lần</Text>
          <View style={styles.actionsRow}>
            <Button title={`Duyệt (${selectedInQueue.length})`} size="sm" onPress={() => openDecision({ status: 'APPROVED', ids: selectedInQueue, bulk: true })} style={{ flex: 1 }} />
            <Button title={`Từ chối (${selectedInQueue.length})`} size="sm" variant="danger" onPress={() => openDecision({ status: 'REJECTED', ids: selectedInQueue, bulk: true })} style={{ flex: 1 }} />
            <Button title="Bỏ chọn" size="sm" variant="ghost" onPress={() => setSelected(new Set())} />
          </View>
        </View>
      ) : null}

      <Sheet
        visible={showForm}
        onClose={() => setShowForm(false)}
        title="Tạo đơn xin nghỉ phép"
      >
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.label} nativeID="leave-type-label">Loại nghỉ phép</Text>
          <View style={styles.typeRow} accessibilityRole="radiogroup" accessibilityLabel="Loại nghỉ phép">
            {Object.entries(pickTypes()).filter(([key]) => key !== 'ANNUAL').map(([key, label]) => (
              <TouchableOpacity
                key={key}
                style={[styles.typeButton, type === key && styles.typeButtonActive]}
                onPress={() => setType(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: type === key }}
                aria-checked={type === key}
                accessibilityLabel={label}
              >
                <Text style={[styles.typeText, type === key && styles.typeTextActive]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Từ ngày</Text>
          <TouchableOpacity style={styles.inputPicker} onPress={() => setPicker('start')} accessibilityRole="button" accessibilityLabel={startDate ? `Từ ngày ${formatDay(startDate)}, đổi ngày bắt đầu` : 'Chọn ngày bắt đầu'}>
            <Calendar size={18} color={theme.colors.inkMuted} />
            <Text style={startDate ? styles.pickerValue : styles.pickerPlaceholder}>{startDate ? formatDay(startDate) : 'Chọn ngày bắt đầu'}</Text>
          </TouchableOpacity>

          <Text style={styles.label}>Đến ngày</Text>
          <TouchableOpacity style={styles.inputPicker} onPress={() => setPicker('end')} accessibilityRole="button" accessibilityLabel={endDate ? `Đến ngày ${formatDay(endDate)}, đổi ngày kết thúc` : 'Chọn ngày kết thúc'}>
            <Calendar size={18} color={theme.colors.inkMuted} />
            <Text style={endDate ? styles.pickerValue : styles.pickerPlaceholder}>{endDate ? formatDay(endDate) : 'Chọn ngày kết thúc'}</Text>
          </TouchableOpacity>

          {picker ? (
            <DatePickerModal
              key={picker}
              inline
              visible
              label={picker === 'start' ? 'Từ ngày' : 'Đến ngày'}
              onClose={() => setPicker(null)}
              onSelect={picker === 'start'
                ? (date) => { setStartDate(date); if (endDate && date > endDate) setEndDate(''); }
                : setEndDate}
              minDate={picker === 'end' ? startDate : undefined}
            />
          ) : null}

          <Text style={styles.label}>Lý do xin nghỉ</Text>
          <Field
            style={[styles.input, styles.textArea]}
            value={reason}
            onChangeText={setReason}
            placeholder="Nêu rõ lý do nghỉ phép..."
            placeholderTextColor={theme.colors.inkSubtle}
            accessibilityLabel="Lý do xin nghỉ"
            multiline
          />

          {formError ? <Text style={styles.fieldError} accessibilityRole="alert">{formError}</Text> : null}
          {submitError ? (
            <View style={styles.errorCard} accessibilityRole="alert">
              <Text style={styles.errorTitle}>Lỗi gửi đơn</Text>
              <Text style={styles.errorText}>{submitError}</Text>
              <View style={styles.actionsRow}>
                <Button title="Đóng" variant="ghost" size="sm" onPress={() => setSubmitError(null)} />
                <Button title="Thử lại" variant="secondary" size="sm" onPress={() => handleSubmit(0)} />
              </View>
            </View>
          ) : null}

          {/* D: "Tạo đơn" is not drawn while this sheet is open, so the pearl passes to the form's own next step */}
          <Button
            title="Gửi đơn xin nghỉ"
            pearl={KIEU_D}
            onPress={() => handleSubmit(0)}
            loading={submitting}
            style={{ marginTop: theme.spacing.s3, marginBottom: theme.spacing.md }}
          />
        </ScrollView>
      </Sheet>

      <Sheet visible={!!cancelTarget} onClose={() => setCancelTarget(null)} title="Xác nhận">
        <Text style={styles.sheetText}>Bạn có chắc chắn muốn hủy đơn này?</Text>
        {cancelTarget ? (
          <Text style={styles.hint}>{LEAVE_TYPES[cancelTarget.type] || cancelTarget.type} · Từ {formatDay(cancelTarget.startDate)} — Đến {formatDay(cancelTarget.endDate)} · Không hoàn tác được sau khi hủy.</Text>
        ) : null}
        {cancelError ? <Text style={styles.fieldError} accessibilityRole="alert">{cancelError}</Text> : null}
        <View style={[styles.actionsRow, styles.sheetActions]}>
          <Button title="Hủy" variant="secondary" onPress={() => setCancelTarget(null)} style={{ flex: 1 }} accessibilityLabel="Không hủy đơn" />
          <Button title="Đồng ý" variant="danger" onPress={confirmCancel} loading={cancelling} style={{ flex: 1 }} accessibilityLabel="Đồng ý hủy đơn" />
        </View>
      </Sheet>

      <Sheet
        visible={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.status === 'REJECTED' ? (decision.bulk ? `Từ chối ${decisionCount} đơn` : 'Từ chối đơn') : (decision?.bulk ? `Duyệt ${decisionCount} đơn` : 'Duyệt đơn')}
      >
        <Text style={styles.sheetText}>
          {decision?.bulk
            ? `Gửi một lần ${decisionCount} đơn (tối đa ${BULK_LIMIT}). Đơn của bạn hoặc không còn "Chờ duyệt" được bỏ qua và báo lại số lượng.`
            : decision?.status === 'REJECTED' ? 'Người gửi sẽ thấy lý do từ chối.' : 'Bạn có chắc chắn muốn duyệt đơn xin phép này?'}
        </Text>
        {!decision?.bulk && decision ? (() => {
          const l = leaves.find(x => x.id === decision.ids[0]);
          return l ? <Text style={styles.hint}>{l.user?.fullName || 'Chưa cập nhật'} · {LEAVE_TYPES[l.type] || l.type} · Từ {formatDay(l.startDate)} — Đến {formatDay(l.endDate)}</Text> : null;
        })() : null}
        {decision?.status === 'REJECTED' ? (
          <>
            <Text style={styles.label}>Lý do từ chối (bắt buộc, người gửi sẽ thấy)</Text>
            <Field
              style={[styles.input, styles.textArea]}
              value={rejectReason}
              onChangeText={(t) => { setRejectReason(t); if (t.trim()) setReasonMissing(false); }}
              placeholder="Nêu lý do từ chối..."
              placeholderTextColor={theme.colors.inkSubtle}
              accessibilityLabel="Lý do từ chối"
              multiline
            />
            {reasonMissing ? <Text style={styles.fieldError} accessibilityRole="alert">Vui lòng nhập lý do từ chối</Text> : null}
          </>
        ) : null}
        {decisionError ? <Text style={styles.fieldError} accessibilityRole="alert">{decisionError}</Text> : null}
        {/* D: approving is the sheet's pearl button, full width above Hủy; rejecting stays the danger pill beside Hủy */}
        <View style={[styles.actionsRow, styles.sheetActions, approvePearl && styles.sheetStack]}>
          <Button title="Hủy" variant="secondary" onPress={() => setDecision(null)} style={approvePearl ? undefined : { flex: 1 }} accessibilityLabel="Đóng, không xử lý đơn" />
          <Button
            title={decision?.status === 'REJECTED' ? `Xác nhận từ chối${decision?.bulk ? ` (${decisionCount})` : ''}` : `Xác nhận duyệt${decision?.bulk ? ` (${decisionCount})` : ''}`}
            variant={decision?.status === 'REJECTED' ? 'danger' : 'primary'}
            pearl={approvePearl && Check}
            onPress={executeDecision}
            loading={deciding}
            style={approvePearl ? undefined : { flex: 1 }}
          />
        </View>
      </Sheet>

      <Toast visible={!!toast} message={toast?.message || ''} type={toast?.type} onDismiss={() => setToast(null)} />
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  inset: { marginHorizontal: theme.spacing.md },
  // B240b: kiểu A a large 64 px shape, kiểu B a floating pill
  fab: { position: 'absolute', right: theme.spacing.md, minHeight: UI_KIEU === 'a' ? 64 : 56, paddingHorizontal: UI_KIEU === 'a' ? 24 : 20,
    borderRadius: UI_KIEU === 'a' ? 24 : UI_KIEU === 'b' ? theme.radius.full : 18, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.brand.coral, ...theme.shadows.elevated },
  fabText: { ...theme.typography.bodyStrong, fontSize: UI_KIEU === 'a' ? 18 : 17, color: theme.colors.onNavy },
  // D: the pearl button floating over the list; its words hug the pearl instead of being centred on a full-width pill
  fabPearl: { position: 'absolute', right: theme.spacing.md, ...theme.shadows.float },
  // the longhands keep the words on one line on the web too (there `flex: 0` alone means a zero basis that may shrink)
  fabPearlTitle: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginRight: theme.spacing.md },
  // D: a mist track without an outline
  seg: { flexDirection: 'row', backgroundColor: c.surface, borderWidth: 1, borderColor: KIEU_D ? c.surface : c.line, borderRadius: theme.radius.pill, padding: 4 },
  segItem: { flex: 1, minHeight: 44, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: c.navy },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.onNavy },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  // D: a field's label is the small bold caption above it
  label: { ...(KIEU_D ? theme.typography.captionBold : theme.typography.bodyStrong), color: KIEU_D ? c.inkMuted : c.ink, marginBottom: KIEU_D ? theme.spacing.sm : theme.spacing.xs, marginTop: KIEU_D ? theme.spacing.md : theme.spacing.s3 },
  input: { borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.s3, ...theme.typography.body, backgroundColor: c.surface, color: c.ink },
  inputPicker: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48, backgroundColor: c.surface },
  pickerValue: { ...theme.typography.bodyStrong, color: c.ink },
  pickerPlaceholder: { ...theme.typography.body, color: c.inkSubtle },
  textArea: { minHeight: 88, textAlignVertical: 'top' },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  // D: the choices are mist pills; the chosen one takes the action colour, like a chosen filter
  typeButton: KIEU_D ? { paddingHorizontal: theme.spacing.md, minHeight: 48, borderRadius: theme.radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.surface, justifyContent: 'center' }
    : { paddingHorizontal: theme.spacing.s3, minHeight: 44, borderRadius: theme.radius.control, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, justifyContent: 'center' },
  typeButtonActive: KIEU_D ? { backgroundColor: c.navy, borderColor: c.navy } : { backgroundColor: c.navyTint, borderColor: c.navy },
  typeText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  typeTextActive: { color: KIEU_D ? c.onNavy : c.navy },
  fieldError: { ...theme.typography.body, color: c.dangerText, marginTop: theme.spacing.sm },
  errorCard: { marginTop: theme.spacing.s3, padding: theme.spacing.s3, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.dangerText, backgroundColor: c.dangerTint, gap: theme.spacing.xs },
  errorTitle: { ...theme.typography.bodyStrong, color: c.dangerText },
  errorText: { ...theme.typography.body, color: c.ink },
  list: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + 30 },
  card: { marginBottom: theme.spacing.s3 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  // D: the rounded heavy face is for page and section titles; a card's name is bold reading type
  cardType: { ...(KIEU_D ? theme.typography.bodyStrong : theme.typography.sectionTitle), color: c.ink },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm, marginBottom: theme.spacing.xs },
  cardDates: { ...theme.typography.body, color: c.ink, marginBottom: theme.spacing.xs },
  cardReason: { ...theme.typography.body, color: c.inkMuted, flex: 1 },
  meta: { ...theme.typography.caption, color: c.inkMuted },
  rejectBox: { backgroundColor: c.dangerTint, padding: theme.spacing.s3, borderRadius: theme.radius.control, marginTop: theme.spacing.sm },
  cardReject: { ...theme.typography.bodyStrong, color: c.dangerText },
  cardBtn: { marginTop: theme.spacing.s3 },
  actionsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.s3, alignItems: 'center' },
  checkHit: { width: 44, height: 44, marginLeft: -theme.spacing.s3, alignItems: 'center', justifyContent: 'center' },
  // D: the box is the white ground showing through the mist card
  checkbox: { width: 24, height: 24, borderRadius: KIEU_D ? 8 : 7, borderWidth: 1.5, borderColor: c.borderControl, backgroundColor: KIEU_D ? c.canvas : c.surface, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: c.navy, borderColor: c.navy },
  // D: a block pinned over the cards has no shadow; a 4 px ring of the ground cuts it out of them (as home/ActionStub and the
  // dock draw it). Its pale lime is the selection it acts on, so its Duyệt stays the one filled button.
  bulkBar: KIEU_D
    ? { position: 'absolute', left: theme.spacing.md - 4, right: theme.spacing.md - 4, bottom: theme.spacing.xl - 4, padding: theme.spacing.md, borderRadius: theme.radius.xl + 4, borderWidth: 4, borderColor: c.screenGround, backgroundColor: c.navyTint }
    : { position: 'absolute', left: theme.spacing.md, right: theme.spacing.md, bottom: theme.spacing.xl, padding: theme.spacing.s3, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, ...theme.shadows.drawer },
  bulkText: { ...theme.typography.bodyStrong, color: c.ink },
  sheetText: { ...theme.typography.body, color: c.ink, marginBottom: theme.spacing.sm },
  sheetActions: { marginBottom: theme.spacing.md },
  sheetStack: { flexDirection: 'column-reverse', alignItems: 'stretch' },
});
