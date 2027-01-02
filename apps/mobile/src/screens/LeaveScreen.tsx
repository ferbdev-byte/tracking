import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, RefreshControl, AppState, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Plus, Check, ChevronRight } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme } from '../theme';
import DatePickerModal, { formatDay, formatVnTime } from '../components/DatePickerModal';
import { useFocusEffect } from '@react-navigation/native';
import { Button, ChipTone, ScreenHeader, Sheet, StateView, Toast, ToastType, errorStateKind, errorStatus } from '../components/ui';
import { BigKey, Dock, DOCK_ROOM, Entry, Lead, Tile, Tiles } from '../components/look/parts';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { TEAM_ROLES } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';
import { gonOn, UI_GON } from '../navigation/uiGon';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
// B270-2 (dựng lại 02/01/2027): my own requests read as a line of days, each led by its first day and the state in large
// coloured words; a request to decide is a plate with two half-width keys; the screen's main key sits on the bottom edge
// ("Tạo đơn xin nghỉ", or the bulk keys while requests are ticked). Every call, payload and rule below is unchanged.

// the field being typed in wears the action colour, 2 px; the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, on && styles.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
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

/** Days a request covers, both ends counted; 0 when a date cannot be read. */
export const leaveDays = (l: { startDate?: string | null; endDate?: string | null }) => {
  const n = Math.round((Date.parse(String(l.endDate)) - Date.parse(String(l.startDate))) / 86400000) + 1;
  return n > 0 ? n : 0;
};

export function LeaveCard({ item, onCancel, first }: { item: any; onCancel?: () => void; first?: boolean }) {
  const st = LEAVE_STATUS[item.status] || { label: item.status, tone: 'mute' as ChipTone };
  const days = leaveDays(item);
  return (
    <Entry when={formatDay(item.startDate).slice(0, 5)} whenSub={days ? `${days} ngày` : null} first={first}>
      <Text style={[styles.state, { color: toneInk(st.tone) }]}>{st.label}</Text>
      <Text style={styles.kind}>{LEAVE_TYPES[item.type] || item.type}</Text>
      <Text style={styles.dates}>Từ {formatDay(item.startDate)} — Đến {formatDay(item.endDate)}</Text>
      {item.reason ? <Text style={styles.reason} numberOfLines={3}>{item.reason}</Text> : null}
      {item.status === 'REJECTED' && item.rejectReason ? (
        <View style={styles.rejectBox}>
          <Text style={styles.cardReject}>Từ chối: {item.rejectReason}</Text>
        </View>
      ) : null}
      {onCancel && item.status === 'PENDING' ? (
        <BigKey label="Hủy đơn xin nghỉ" tone="plain" onPress={onCancel} a11y="Hủy đơn xin nghỉ phép" style={styles.cancel} />
      ) : null}
    </Entry>
  );
}

export function ApprovalCard({ item, selected, onToggle, onApprove, onReject, disabled }: {
  item: any; selected: boolean; onToggle: () => void; onApprove: () => void; onReject: () => void; disabled?: boolean;
}) {
  const name = item.user?.fullName || 'Chưa cập nhật';
  return (
    <View style={[styles.ask, selected && styles.askOn]}>
      <View style={styles.askTop}>
        <TouchableOpacity
          onPress={onToggle}
          style={styles.checkHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: selected, disabled }}
          aria-checked={selected}
          accessibilityLabel={`Chọn đơn của ${name}`}
          disabled={disabled}
        >
          <View style={[styles.checkbox, selected && styles.checkboxOn]}>{selected ? <Check size={20} color={H ? B.key.on : theme.colors.onNavy} strokeWidth={3} /> : null}</View>
        </TouchableOpacity>
        <View style={styles.askWho}>
          <Text style={styles.askName}>{name}</Text>
          <Text style={styles.meta}>{item.user?.employeeCode ? `Mã NV: ${item.user.employeeCode}` : 'Chưa có mã'}</Text>
        </View>
      </View>
      <Text style={styles.dates}>{LEAVE_TYPES[item.type] || item.type} · Từ {formatDay(item.startDate)} — Đến {formatDay(item.endDate)}</Text>
      <Text style={styles.reason} numberOfLines={3}>{item.reason}</Text>
      {item.createdAt ? <Text style={styles.meta}>Gửi {formatVnTime(item.createdAt)} (giờ VN)</Text> : null}
      <View style={styles.keys}>
        <BigKey label="Duyệt" icon={Check} onPress={onApprove} disabled={disabled} a11y={`Duyệt đơn của ${name}`} style={styles.half} />
        <BigKey label="Từ chối" tone="bad" onPress={onReject} disabled={disabled} a11y={`Từ chối đơn của ${name}`} style={styles.half} />
      </View>
    </View>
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
  const shownToast = toast?.message; // read by the Toast's onDismiss of this render (see the Toast below)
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

  const bulk = tab === 'approve' && selectedInQueue.length > 0;

  // the request sent last (the server's order is not relied on)
  const sentAt = (l: any) => Date.parse(l.createdAt || l.startDate) || 0;
  const last = mine.reduce<any>((a, l) => (!a || sentAt(l) > sentAt(a) ? l : a), null);
  const header = (
    <View style={styles.top}>
      {/* hướng H (B270-2o): the screen's fact first on a field of colour: how many of my requests still wait, the latest one's state */}
      {H && tab === 'mine' ? (
        <Lead tone={ownPending ? 'fill' : 'plain'} top="Đơn của tôi" word={ownPending ? `${ownPending} đơn chờ duyệt` : mine.length ? `${mine.length} đơn` : 'Chưa có đơn'}
          note={last ? `Mới nhất: ${(LEAVE_STATUS[last.status] || { label: last.status }).label} · ${LEAVE_TYPES[last.type] || last.type} từ ${formatDay(last.startDate)}` : 'Cần nghỉ thì bấm Tạo đơn xin nghỉ ở cuối màn.'} />
      ) : null}
      {approver ? (
        <Tiles tabs a11y="Chọn danh sách đơn">
          <Tile tab n={mine.length} label="Đơn của tôi" on={tab === 'mine'} onPress={() => { hapticFeedback.selection(); setTabChoice('mine'); }} a11y={`Đơn của tôi, ${mine.length} đơn`} />
          <Tile tab n={queue.length} label="Chờ duyệt" on={tab === 'approve'} onPress={() => { hapticFeedback.selection(); setTabChoice('approve'); }} a11y={`Chờ duyệt, ${queue.length} đơn`} />
        </Tiles>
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
              variant="secondary"
              style={styles.pickAll}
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
              <LeaveCard item={item} first={index === 0} onCancel={() => { setCancelError(null); setCancelTarget(item); }} />
            )}
          </Animated.View>
        )}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, { paddingBottom: (bulk ? BULK_ROOM : DOCK_ROOM) + insets.bottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.navy} />}
        ListEmptyComponent={
          tab === 'approve' ? (
            <StateView kind="empty" title="Không có đơn chờ duyệt" message='Trong phạm vi bạn được gán, không còn đơn nào ở trạng thái "Chờ duyệt".' />
          ) : (
            <StateView kind="empty" title="Chưa có đơn xin phép" message="Cần nghỉ thì bấm Tạo đơn xin nghỉ ở cuối màn." />
          )
        }
      />
    );
  }

  const decisionCount = decision?.ids.length || 0;
  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Leave"
        title="Nghỉ phép"
        subtitle={approver ? 'Đơn của bạn và đơn chờ duyệt' : 'Tạo, theo dõi và hủy đơn của bạn'}
        onBack={() => { hapticFeedback.touch(); navigation.goBack(); }}
      />

      {content}

      {/* one block on the bottom edge: the bulk keys while requests are ticked, else the key that opens the form (the form's sheet has its own) */}
      {bulk ? (
        <Dock a11y={`Đã chọn ${selectedInQueue.length} đơn`}>
          <Text style={styles.bulkText}>Đã chọn {selectedInQueue.length} đơn · tối đa {BULK_LIMIT} mỗi lần</Text>
          <View style={styles.keys}>
            <BigKey label={`Duyệt (${selectedInQueue.length})`} onPress={() => openDecision({ status: 'APPROVED', ids: selectedInQueue, bulk: true })} style={styles.half} />
            <BigKey label={`Từ chối (${selectedInQueue.length})`} tone="bad" onPress={() => openDecision({ status: 'REJECTED', ids: selectedInQueue, bulk: true })} style={styles.half} />
          </View>
          <Button title="Bỏ chọn" variant="ghost" onPress={() => setSelected(new Set())} />
        </Dock>
      ) : !showForm ? (
        <Dock><BigKey label="Tạo đơn xin nghỉ" icon={Plus} onPress={() => setShowForm(true)} a11y="Tạo đơn xin nghỉ mới" /></Dock>
      ) : null}

      <Sheet
        visible={showForm}
        onClose={() => setShowForm(false)}
        title="Tạo đơn xin nghỉ phép"
      >
        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 560 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.label} nativeID="leave-type-label">Loại nghỉ phép</Text>
          <View style={styles.picks} accessibilityRole="radiogroup" accessibilityLabel="Loại nghỉ phép">
            {Object.entries(pickTypes()).filter(([key]) => key !== 'ANNUAL').map(([key, label]) => (
              <TouchableOpacity
                key={key}
                style={[styles.pick, type === key && styles.pickOn]}
                onPress={() => setType(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: type === key }}
                aria-checked={type === key}
                accessibilityLabel={label}
              >
                <Text style={[styles.pickText, type === key && styles.pickTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Ngày nghỉ</Text>
          <TouchableOpacity style={styles.day} onPress={() => setPicker('start')} accessibilityRole="button" accessibilityLabel={startDate ? `Từ ngày ${formatDay(startDate)}, đổi ngày bắt đầu` : 'Chọn ngày bắt đầu'}>
            <Text style={styles.dayLabel}>Từ ngày</Text>
            <Text style={startDate ? styles.dayValue : styles.dayEmpty}>{startDate ? formatDay(startDate) : 'Chọn ngày bắt đầu'}</Text>
            <ChevronRight size={22} color={theme.colors.inkMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.day} onPress={() => setPicker('end')} accessibilityRole="button" accessibilityLabel={endDate ? `Đến ngày ${formatDay(endDate)}, đổi ngày kết thúc` : 'Chọn ngày kết thúc'}>
            <Text style={styles.dayLabel}>Đến ngày</Text>
            <Text style={endDate ? styles.dayValue : styles.dayEmpty}>{endDate ? formatDay(endDate) : 'Chọn ngày kết thúc'}</Text>
            <ChevronRight size={22} color={theme.colors.inkMuted} />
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
              <View style={styles.errorKeys}>
                <Button title="Đóng" variant="ghost" size="sm" onPress={() => setSubmitError(null)} />
                <Button title="Thử lại" variant="secondary" size="sm" onPress={() => handleSubmit(0)} />
              </View>
            </View>
          ) : null}

          <BigKey label="Gửi đơn xin nghỉ" onPress={() => handleSubmit(0)} loading={submitting} style={styles.send} />
        </ScrollView>
      </Sheet>

      <Sheet visible={!!cancelTarget} onClose={() => setCancelTarget(null)} title="Xác nhận">
        <Text style={styles.sheetText}>Bạn có chắc chắn muốn hủy đơn này?</Text>
        {cancelTarget ? (
          <Text style={styles.hint}>{LEAVE_TYPES[cancelTarget.type] || cancelTarget.type} · Từ {formatDay(cancelTarget.startDate)} — Đến {formatDay(cancelTarget.endDate)} · Không hoàn tác được sau khi hủy.</Text>
        ) : null}
        {cancelError ? <Text style={styles.fieldError} accessibilityRole="alert">{cancelError}</Text> : null}
        {/* each key says what it does: "Hủy" beside a question about cancelling read both ways */}
        <View style={[styles.keys, styles.sheetKeys]}>
          <BigKey label="Giữ đơn" tone="plain" onPress={() => setCancelTarget(null)} style={styles.half} a11y="Không hủy đơn" />
          <BigKey label="Hủy đơn" tone="bad" onPress={confirmCancel} loading={cancelling} style={styles.half} a11y="Đồng ý hủy đơn" />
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
        {/* the confirming key is as wide as the sheet (its label carries the count), the way out sits under it */}
        <View style={styles.stack}>
          <BigKey
            label={decision?.status === 'REJECTED' ? `Xác nhận từ chối${decision?.bulk ? ` (${decisionCount})` : ''}` : `Xác nhận duyệt${decision?.bulk ? ` (${decisionCount})` : ''}`}
            tone={decision?.status === 'REJECTED' ? 'bad' : 'main'}
            onPress={executeDecision}
            loading={deciding}
          />
          <BigKey label="Hủy" tone="plain" onPress={() => setDecision(null)} a11y="Đóng, không xử lý đơn" />
        </View>
      </Sheet>

      {/* a new message is a new toast: the timer of the one before (Toast restarts it only on visible) would take it away early;
          and the one before, still sliding out, clears only itself */}
      <Toast key={toast?.message || ''} visible={!!toast} message={toast?.message || ''} type={toast?.type} onDismiss={() => setToast(t => (t?.message === shownToast ? null : t))} />
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
// hướng H (B270-2o): the same plates drawn round and heavy (look/bloom), the words in Google Sans Flex at H's sizes
const H = UI_HUONG === 'h';
const toneInk = (t: ChipTone) => (H ? (t === 'ok' ? B.good : t === 'danger' ? B.bad : B.ink)
  : t === 'ok' ? c.successText : t === 'warn' ? c.warningText : t === 'danger' ? c.dangerText : c.inkMuted);
// room the list keeps under the bulk block: its line of words, two keys and "Bỏ chọn"
const BULK_ROOM = 250;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  inset: { marginHorizontal: theme.spacing.md },
  top: { gap: theme.spacing.s3, marginBottom: theme.spacing.sm },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  pickAll: { alignSelf: 'flex-start' },
  list: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs },
  // my own request, one entry of the line of days
  state: { ...theme.typography.h1 },
  kind: { ...theme.typography.bodyStrong, color: c.ink },
  dates: { ...theme.typography.body, color: c.ink },
  reason: { ...theme.typography.body, color: c.inkMuted },
  meta: { ...theme.typography.caption, color: c.inkMuted },
  rejectBox: { backgroundColor: c.dangerTint, padding: theme.spacing.s3, borderRadius: theme.radius.control, marginTop: theme.spacing.xs },
  cardReject: { ...theme.typography.bodyStrong, color: c.dangerText },
  cancel: { marginTop: theme.spacing.sm },
  // a request to decide: a plate with its two keys; ticked, it wears the action colour as a 2 px edge
  ask: { padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface, gap: theme.spacing.xs, marginBottom: theme.spacing.s3 },
  askOn: { borderColor: c.navy },
  askTop: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  askWho: { flex: 1 },
  askName: { ...theme.typography.h1, color: c.ink },
  checkHit: { width: 56, height: 56, marginLeft: -theme.spacing.s3, alignItems: 'center', justifyContent: 'center' },
  checkbox: { width: 32, height: 32, borderRadius: theme.radius.control, borderWidth: 2, borderColor: c.borderControl, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: c.navy, borderColor: c.navy },
  keys: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  half: { flex: 1 },
  bulkText: { ...theme.typography.bodyStrong, color: c.ink },
  // the sheets: three blocks to press (kind, days, reason), then the key
  label: { ...theme.typography.captionBold, color: c.inkMuted, marginBottom: theme.spacing.sm, marginTop: theme.spacing.md },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  pick: { flexGrow: 1, flexBasis: '40%', minHeight: 64, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.tile, backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface, justifyContent: 'center' },
  pickOn: { backgroundColor: c.navy, borderColor: c.navy },
  pickText: { ...theme.typography.bodyStrong, color: c.ink },
  pickTextOn: { color: c.onNavy },
  day: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 64, paddingHorizontal: theme.spacing.md, borderRadius: theme.radius.tile, backgroundColor: c.surface, marginBottom: theme.spacing.sm },
  dayLabel: { ...theme.typography.body, color: c.inkMuted, width: 84 },
  dayValue: { ...theme.typography.figure, color: c.ink, flex: 1 },
  dayEmpty: { ...theme.typography.body, color: c.inkSubtle, flex: 1 },
  input: { borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, paddingVertical: theme.spacing.s3, ...theme.typography.body, backgroundColor: c.surface, color: c.ink },
  textArea: { minHeight: 88, textAlignVertical: 'top' },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  fieldError: { ...theme.typography.body, color: c.dangerText, marginTop: theme.spacing.sm },
  errorCard: { marginTop: theme.spacing.s3, padding: theme.spacing.s3, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.dangerText, backgroundColor: c.dangerTint, gap: theme.spacing.xs },
  errorTitle: { ...theme.typography.bodyStrong, color: c.dangerText },
  errorText: { ...theme.typography.body, color: c.ink },
  errorKeys: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.s3, alignItems: 'center' },
  send: { marginTop: theme.spacing.md, marginBottom: theme.spacing.md },
  sheetText: { ...theme.typography.body, color: c.ink, marginBottom: theme.spacing.sm },
  sheetKeys: { marginTop: theme.spacing.md, marginBottom: theme.spacing.md },
  stack: { gap: theme.spacing.sm, marginTop: theme.spacing.md, marginBottom: theme.spacing.md },
  // hướng H: the plates above drawn round and heavy, at look/bloom's sizes and colours (same names, so the markup is shared)
  ...(H ? {
    hint: { ...T.small, color: B.mute },
    state: { ...T.title },
    kind: { ...T.strong, color: B.ink },
    dates: { ...T.body, color: B.ink },
    reason: { ...T.body, color: B.mute },
    meta: { ...T.small, color: B.mute },
    ask: { padding: 20, borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass, borderWidth: 3, borderColor: B.hue.plain.bg, gap: 8, marginBottom: 12 },
    askOn: { borderColor: B.key.bg },
    askName: { ...T.title, color: B.ink },
    checkbox: { width: 40, height: 40, borderRadius: 14, borderWidth: 3, borderColor: B.fieldLine, backgroundColor: B.field, alignItems: 'center', justifyContent: 'center' },
    checkboxOn: { backgroundColor: B.key.bg, borderColor: B.key.bg },
    bulkText: { ...T.strong, color: B.ink },
    label: { ...T.strong, color: B.ink, marginBottom: 8, marginTop: 16 },
    pick: { flexGrow: 1, flexBasis: '40%', minHeight: 64, paddingHorizontal: 18, borderRadius: 28, backgroundColor: B.hue.plain.bg, borderWidth: 3, borderColor: B.hue.plain.bg, justifyContent: 'center' },
    pickOn: { backgroundColor: B.key.bg, borderColor: B.key.bg },
    pickText: { ...T.key, color: B.ink },
    pickTextOn: { color: B.key.on },
    day: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 18, borderRadius: 24, backgroundColor: B.field, marginBottom: 8 },
    dayLabel: { ...T.body, color: B.mute, width: 84 },
    dayValue: { ...T.title, color: B.ink, flex: 1 },
    input: { borderWidth: 3, borderColor: B.field, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, minHeight: 64, ...T.body, backgroundColor: B.field, color: B.ink },
    inputOn: { borderColor: B.key.bg, borderWidth: 3 },
    // one family (owner 02/01 02:44): a refusal and a send error colour only their words
    rejectBox: { backgroundColor: B.ground, padding: 14, borderRadius: 22, marginTop: 6 },
    cardReject: { ...T.strong, color: B.bad },
    errorCard: { marginTop: 14, padding: 20, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass, gap: 8 },
    errorTitle: { ...T.strong, color: B.bad },
    errorText: { ...T.body, color: B.ink },
  } as const : {}),
});
