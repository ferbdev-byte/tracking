import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TextInput, RefreshControl, AppState, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Calendar } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { useFocusEffect } from '@react-navigation/native';
import { Button, Card, Chip, ScreenHeader, StateView, Toast, errorStateKind } from '../components/ui';
import { formatDay, formatVnTime, formatVnWeekday, vnDateKey } from '../components/DatePickerModal';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { TEAM_ROLES } from '../navigation/AppNavigator';
import { hapticFeedback } from '../utils/haptics';
import { bloomLook as B } from '../theme/bloom';
import { DESK_H as H, Field } from '../components/look/bloomDesk';

const API_URL = (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined') ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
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

/** The viewer's own report for the Vietnamese "today" (the server stores date = VN day at 00:00Z). */
export function findTodayReport(reports: any[], userId: string | null, now: number | Date = Date.now()) {
  const today = vnDateKey(now);
  return reports.find(r => typeof r?.date === 'string' && r.date.startsWith(today) && !!userId && r.userId === userId) || null;
}

/**
 * Text the editor should show after a refresh: the saved report fills the box only while the
 * user has not typed (MW-060) — a poll never overwrites a draft.
 */
export function nextDraft(current: string, dirty: boolean, today: { content?: string } | null): string {
  if (dirty) return current;
  return today?.content ?? current;
}

/**
 * Ai chưa gửi báo cáo hôm nay (owner 04/11/2026): people in the manager's /admin/employees list who started a
 * shift today (VN) and have no report dated today. Never the viewer; names in Vietnamese order.
 */
export function missingReports(employees: any[], reports: any[], todayKey: string, meId: string | null) {
  const sent = new Set(reports.filter(r => typeof r?.date === 'string' && r.date.startsWith(todayKey)).map(r => r.userId));
  return employees
    .filter(e => e?.id && e.id !== meId && !sent.has(e.id) && e.shift?.startTime && vnDateKey(e.shift.startTime) === todayKey)
    .map(e => ({ id: e.id as string, name: (e.fullName || e.name || e.username || 'Nhân viên') as string, since: formatVnTime(e.shift.startTime, e.shift.startTime) })) // filtered to todayKey above: time only, whatever the clock says
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export default function ReportScreen({ navigation }: any) {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [me, setMe] = useState<{ id: string | null; role: string | null }>({ id: null, role: null });
  const [scope, setScope] = useState<'mine' | 'team'>('mine');
  const [employees, setEmployees] = useState<any[] | null>(null);

  const [content, setContent] = useState('');
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const meRef = useRef<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const readMe = async () => {
    if (meRef.current) return;
    try {
      const raw = await AsyncStorage.getItem('user');
      const u = raw ? JSON.parse(raw) : null;
      meRef.current = u?.id || null;
      setMe({ id: u?.id || null, role: u?.role ? String(u.role).toUpperCase() : null });
    } catch {}
  };

  useFocusEffect(
    useCallback(() => {
      fetchReports();
    }, [])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        fetchReports();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchReports();
      }
    }, 20000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, []);

  const fetchReports = async (isRetry = false) => {
    try {
      await readMe();
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/reports`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      if (!mounted.current) return;
      const data = response.data.data || [];
      setReports(data);
      if (TEAM_ROLES.includes(String(JSON.parse((await AsyncStorage.getItem('user').catch(() => null)) || 'null')?.role || '').toUpperCase())) {
        axios.get(`${API_URL}/api/v1/admin/employees`, { headers: { Authorization: `Bearer ${token}` }, timeout: 30000 })
          .then(r => { if (mounted.current) setEmployees(Array.isArray(r.data) ? r.data : []); }, () => {});
      }
      // Only the viewer's own report for the VN day; only while the box holds no unsaved typing.
      const found = findTodayReport(data, meRef.current);
      setContent(current => nextDraft(current, dirtyRef.current, found));
      setLoadError(null);
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (!isRetry && isNetworkError(e)) {
        setTimeout(() => fetchReports(true), 2000);
        return;
      }
      if (!mounted.current) return;
      getErrorMsg(e, `${API_URL}/api/v1/reports`);
      setLoadError(e);
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchReports();
  };

  const contentRef = useRef('');
  const onChangeText = (text: string) => {
    contentRef.current = text;
    dirtyRef.current = true;
    setDirty(true);
    setFieldError(false);
    setContent(text);
  };

  const handleSubmit = async (retryCount = 0) => {
    if (!content.trim()) {
      hapticFeedback.warning();
      setFieldError(true);
      return;
    }
    hapticFeedback.action();
    setSaveError(null);
    setSubmitting(true);
    const sent = content;
    try {
      const token = await getAuthToken();
      await axios.post(`${API_URL}/api/v1/reports`, {
        content
      }, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 90000
      });
      hapticFeedback.success();
      // Still a draft if the user kept typing while the save was in flight.
      if (contentRef.current === sent || !dirtyRef.current) {
        dirtyRef.current = false;
        setDirty(false);
      }
      fetchReports();
      setToast('Đã lưu báo cáo ngày hôm nay');
      setSubmitting(false);
    } catch (e: any) {
      hapticFeedback.error();
      if (__DEV__) console.warn('Submit report error:', e.response?.data || e.message);
      const status = e.response?.status;
      const isNetworkOrTimeout = isNetworkError(e);
      const isRetryableServerErr = status === 502 || status === 503 || status === 504;

      if ((isNetworkOrTimeout || isRetryableServerErr) && retryCount < 2) {
        const backoff = (retryCount + 1) * 2000;
        setTimeout(() => handleSubmit(retryCount + 1), backoff);
      } else {
        setSaveError(
          isNetworkOrTimeout ? 'Máy chủ đang khởi động hoặc mạng yếu, vui lòng thử lại.'
            : status === 429 ? 'Máy chủ đang bận, vui lòng thử lại sau ít phút.'
            : status === 403 ? 'Tài khoản không có quyền gửi báo cáo ngày (report.create).'
            : 'Không thể gửi báo cáo, vui lòng thử lại sau.'
        );
        setSubmitting(false);
      }
    }
  };

  const todayKey = vnDateKey();
  const todayReport = findTodayReport(reports, me.id);
  const team = TEAM_ROLES.includes(me.role || '');
  const mine = me.id ? reports.filter(r => r.userId === me.id) : reports;
  const teamToday = reports.filter(r => r.userId !== me.id && typeof r.date === 'string' && r.date.startsWith(todayKey));
  const notSent = employees ? missingReports(employees, reports, todayKey, me.id) : null;
  const errorKind = loadError ? errorStateKind(loadError) : null;
  const loadErrorText = loadError && errorKind === 'error' ? `${getErrorMsg(loadError, '')} Đã tự thử lại 1 lần sau 2 giây; không bật hộp thoại lặp lại.` : undefined;

  if (errorKind === 'noPermission') {
    return (
      <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
        <ScreenHeader title="Báo cáo ngày" onBack={() => navigation.goBack()} />
        <StateView
          kind="noPermission"
          title="Không có quyền báo cáo ngày"
          message="Tài khoản thiếu quyền report.create hoặc report.view, máy chủ trả 403."
          action={{ label: 'Quay lại', onPress: () => navigation.goBack() }}
          style={styles.inset}
        />
      </SafeAreaView></ScreenReveal>
    );
  }

  const history = (
    <>
      <View style={styles.historyHead}>
        <Text style={styles.sectionTitle} accessibilityRole="header">Lịch sử báo cáo</Text>
        <Text style={styles.hint}>Kéo xuống để làm mới</Text>
      </View>
      {loading && !reports.length && !loadError ? (
        <StateView kind="loading" title="Đang tải báo cáo…" />
      ) : loadError && !reports.length ? (
        <StateView kind="error" error={loadError} title="Không tải được lịch sử báo cáo" message={loadErrorText} onRetry={onRefresh} />
      ) : mine.length === 0 ? (
        <StateView kind="empty" title="Chưa có báo cáo nào" message="Nội dung báo cáo công việc hằng ngày của bạn sẽ được lưu trữ và thống kê tại đây." />
      ) : (
        mine.map((item, index) => (
          <Animated.View key={item.id} entering={FadeInDown.duration(250).delay(Math.min(index * 50, 300))}>
            <Card style={styles.card}>
              <View style={styles.cardHeader}>
                <Calendar size={14} color={theme.colors.navy} />
                <Text style={styles.cardDate}>{formatVnWeekday(String(item.date).slice(0, 10))}</Text>
              </View>
              <Text style={styles.cardContent}>{item.content}</Text>
            </Card>
          </Animated.View>
        ))
      )}
      {loadError && reports.length ? (
        <StateView kind="error" error={loadError} title="Chưa làm mới được lịch sử" message={loadErrorText} onRetry={onRefresh} />
      ) : null}
      <Text style={styles.hint}>Tự làm mới mỗi 20 giây khi app đang mở, khi quay lại app và khi mở màn — chỉ cập nhật lịch sử, không bao giờ ghi đè ô đang gõ.</Text>
    </>
  );

  // one main colour (anh Cường 02:44): the block is pale, "Lưu báo cáo hôm nay" stays the one violet key; the chip says sent or not
  const k = B.hue.plain;
  const today = (
    <>
      <View style={styles.formHeader}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={[styles.sectionTitle, H && { color: k.on }]} accessibilityRole="header">Báo cáo hôm nay</Text>
          <Text style={[styles.hint, H && { color: k.mute }]}>{formatVnWeekday(todayKey)} · giờ Việt Nam</Text>
        </View>
        {todayReport ? (
          <Chip label={`Đã gửi lúc ${formatVnTime(todayReport.updatedAt || todayReport.createdAt)} (có thể sửa)`} tone="ok" />
        ) : loadError ? null : (
          <Chip label="Chưa gửi" tone="mute" />
        )}
      </View>

      <Text style={[styles.label, H && { color: k.on }]}>Nội dung công việc và kết quả</Text>
      <TextInput
        style={[styles.textArea, H && hs.textArea]}
        value={content}
        onChangeText={onChangeText}
        placeholder="Nhập nội dung công việc và kết quả hôm nay..."
        placeholderTextColor={theme.colors.inkSubtle}
        accessibilityLabel="Nội dung báo cáo hôm nay"
        multiline
      />
      {dirty ? <Text style={[styles.hint, H && { color: k.mute }]}>Đang soạn, chưa lưu. Tự làm mới không ghi đè nội dung bạn đang gõ.</Text> : null}
      {!todayReport && loadError ? <Text style={[styles.hint, H && { color: k.mute }]}>Chưa biết hôm nay đã gửi hay chưa — lưu sẽ cập nhật đúng báo cáo hôm nay nếu đã có.</Text> : null}
      {fieldError ? <Text style={[styles.fieldError, H && hs.bad]} accessibilityRole="alert">Vui lòng nhập nội dung báo cáo</Text> : null}
      {saveError ? (
        <View style={styles.errorCard} accessibilityRole="alert">
          <Text style={styles.errorTitle}>Lỗi gửi báo cáo</Text>
          <Text style={styles.errorText}>{saveError}</Text>
          <Text style={styles.hint}>Nội dung vẫn ở trong ô.</Text>
          <View style={styles.actionsRow}>
            <Button title="Đóng" variant="ghost" size="sm" onPress={() => setSaveError(null)} />
            <Button title="Thử lại" variant="secondary" size="sm" onPress={() => handleSubmit(0)} />
          </View>
        </View>
      ) : null}

      <Button
        title="Lưu báo cáo hôm nay"
        pearl={KIEU_D && !H}
        onPress={() => handleSubmit(0)}
        loading={submitting}
        style={{ marginTop: theme.spacing.s3 }}
      />
    </>
  );

  const teamView = (
    <>
      <Text style={styles.sectionTitle} accessibilityRole="header">Báo cáo của đội · {formatDay(todayKey)}</Text>
      <Text style={styles.hint}>{me.role === 'MANAGER' ? 'Phạm vi: phòng/đội bạn được gán.' : 'Phạm vi: toàn tổ chức.'} {teamToday.length} đã gửi hôm nay. Chỉ xem, không sửa được báo cáo của người khác.</Text>
      {loading && !reports.length && !loadError ? (
        <StateView kind="loading" title="Đang tải báo cáo…" />
      ) : loadError && !reports.length ? (
        <StateView kind="error" error={loadError} title="Không tải được báo cáo của đội" message={loadErrorText} onRetry={onRefresh} />
      ) : teamToday.length === 0 ? (
        <StateView kind="empty" title="Chưa có báo cáo nào của đội hôm nay" />
      ) : (
        teamToday.map(item => (
          <Card key={item.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={[styles.cardDate, { flex: 1 }]}>{item.user?.fullName || 'Chưa cập nhật'}</Text>
              <Text style={styles.hint}>{formatVnTime(item.updatedAt || item.createdAt)}</Text>
            </View>
            {item.user?.employeeCode ? <Text style={styles.hint}>Mã NV: {item.user.employeeCode}</Text> : null}
            <Text style={styles.cardContent}>{item.content}</Text>
          </Card>
        ))
      )}
      {notSent && notSent.length ? (
        <Card style={styles.card}>
          <Text style={styles.cardDate} accessibilityRole="header">Chưa gửi hôm nay ({notSent.length})</Text>
          <Text style={styles.hint}>Người đã vào ca hôm nay nhưng chưa có báo cáo.</Text>
          {notSent.map(p => <Text key={p.id} style={styles.cardContent}>{p.name} · vào ca {p.since}</Text>)}
        </Card>
      ) : notSent ? <Text style={styles.hint}>Mọi người đã vào ca hôm nay đều đã gửi báo cáo.</Text> : null}
    </>
  );

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Report"
        title="Báo cáo ngày"
        subtitle="Một báo cáo mỗi ngày, sửa được trong ngày"
        onBack={() => {
          hapticFeedback.touch();
          navigation.goBack();
        }}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.navy} />}
      >
        {team ? (
          <View style={styles.seg} accessibilityRole="tablist">
            {([['mine', 'Của tôi'], ['team', 'Của đội']] as const).map(([key, label]) => (
              <TouchableOpacity
                key={key}
                style={[styles.segItem, scope === key && styles.segItemOn]}
                onPress={() => { hapticFeedback.selection(); setScope(key); }}
                accessibilityRole="tab"
                accessibilityState={{ selected: scope === key }}
                aria-selected={scope === key}
              >
                <Text style={[styles.segText, scope === key && styles.segTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {team && scope === 'team' ? teamView : (
          <>
            {/* H: today's report is a field of colour, sky until it is sent, mint once it is */}
            {H ? <Field hue="plain">{today}</Field> : <Card>{today}</Card>}
            {history}
          </>
        )}
      </ScrollView>
      <Toast visible={!!toast} message={toast || ''} type="success" onDismiss={() => setToast(null)} />
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): "Lưu báo cáo hôm nay" is the screen's pearl button; the box to type in is white on the mist card
const KIEU_D = UI_KIEU === 'd';
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  inset: { marginHorizontal: theme.spacing.md },
  scroll: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + 30, gap: theme.spacing.s3 },
  seg: { flexDirection: 'row', backgroundColor: c.surface, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, borderRadius: theme.radius.pill, padding: 4 },
  segItem: { flex: 1, minHeight: 44, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: c.navy },
  segText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: c.onNavy },
  // wrap: a long chip ("Đã gửi lúc … (có thể sửa)") goes under the title instead of squeezing it to one word a line
  formHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: theme.spacing.sm, marginBottom: theme.spacing.s3 },
  sectionTitle: { ...theme.typography.sectionTitle, color: c.ink },
  label: { ...theme.typography.bodyStrong, color: c.ink, marginBottom: theme.spacing.xs },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  textArea: {
    borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3,
    ...theme.typography.body, backgroundColor: KIEU_D ? c.canvas : c.surface, color: c.ink, minHeight: 120, textAlignVertical: 'top', marginBottom: theme.spacing.xs,
  },
  fieldError: { ...theme.typography.body, color: c.dangerText, marginTop: theme.spacing.xs },
  errorCard: { marginTop: theme.spacing.s3, padding: theme.spacing.s3, borderRadius: KIEU_D ? 16 : theme.radius.card, borderWidth: KIEU_D ? 0 : 1, borderColor: c.dangerText, backgroundColor: c.dangerTint, gap: theme.spacing.xs },
  errorTitle: { ...theme.typography.bodyStrong, color: c.dangerText },
  errorText: { ...theme.typography.body, color: c.ink },
  actionsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.xs },
  historyHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: theme.spacing.sm },
  card: { marginBottom: theme.spacing.xs },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  cardDate: { ...theme.typography.bodyStrong, color: c.ink },
  cardContent: { ...theme.typography.body, color: c.ink },
});
// hướng H (B270-3o): the box to type in stands on the field of colour with its own ground; the error is a filled pill
const hs = StyleSheet.create({
  textArea: { minHeight: 140, borderRadius: 24, borderWidth: 3, borderColor: B.fieldLine, backgroundColor: B.float, color: B.ink, paddingHorizontal: 18 },
  bad: { color: B.bad },
});
