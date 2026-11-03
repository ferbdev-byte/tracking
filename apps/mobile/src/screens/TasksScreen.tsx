import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MapPin, Clock, RefreshCw, AlertTriangle } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { theme, TAB_BAR_HEIGHT } from '../theme';
import { Card, Chip, ChipTone, ScreenHeader, StateView, Sheet, Button, errorStateKind } from '../components/ui';
import { formatVnDate, formatVnTime } from '../components/DatePickerModal';
import {
  loadTasks, Task, PendingTaskUpdate, RejectedTaskUpdate,
  listPendingTaskUpdates, getRejectedTaskUpdates, retryRejectedTaskUpdate, dismissRejectedTaskUpdate,
} from '../services/TaskQueue';
import { syncAll } from '../services/SyncService';

// ---- Shared task presentation (also used by TaskDetailScreen) ----
export const TASK_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  PENDING: { label: 'Chờ xử lý', tone: 'mute' },
  IN_PROGRESS: { label: 'Đang thực hiện', tone: 'info' },
  COMPLETED: { label: 'Hoàn thành', tone: 'ok' },
};
export const taskStatus = (status: string) => TASK_STATUS[status] || TASK_STATUS.PENDING;

/** What the user pressed, in the words of the button. */
export function updateActionLabel(u: Pick<PendingTaskUpdate, 'type' | 'status'>): string {
  if (u.type === 'POINT') return 'Đánh dấu đã đến';
  return u.status === 'IN_PROGRESS' ? 'Bắt đầu làm' : u.status === 'COMPLETED' ? 'Hoàn thành việc' : `Đổi trạng thái (${u.status})`;
}

/** Shows queued (not yet sent) updates on top of the fetched list, so a reload never "rolls back" the user's action. */
export function applyPendingUpdates(tasks: Task[], pending: PendingTaskUpdate[]): Task[] {
  if (!pending.length) return tasks;
  return tasks.map(task => {
    let next = task;
    for (const u of pending) {
      if (u.type === 'TASK' && u.targetId === task.id) next = { ...next, status: u.status };
      if (u.type === 'POINT' && next.points?.some(p => p.id === u.targetId)) {
        next = { ...next, points: next.points.map(p => (p.id === u.targetId ? { ...p, status: u.status } : p)) };
      }
    }
    return next;
  });
}

/** Does this queued / refused update belong to `task` (the task itself or one of its points)? */
export const updateBelongsTo = (task: Task, u: Pick<PendingTaskUpdate, 'type' | 'targetId'>) =>
  u.type === 'TASK' ? u.targetId === task.id : !!task.points?.some(p => p.id === u.targetId);

export type TaskFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
export const TASK_FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xử lý' },
  { key: 'IN_PROGRESS', label: 'Đang thực hiện' },
  { key: 'COMPLETED', label: 'Hoàn thành' },
];
/** On-device filter only (no extra API). Unknown statuses count as "Chờ xử lý", like their label. */
export const filterTasks = (tasks: Task[], filter: TaskFilter) =>
  filter === 'ALL' ? tasks : tasks.filter(t => (TASK_STATUS[t.status] ? t.status : 'PENDING') === filter);

export function TaskCard({ task, pending, rejected, onPress }: { task: Task; pending: boolean; rejected: boolean; onPress: () => void }) {
  const st = taskStatus(task.status);
  const total = task.points?.length || 0;
  const done = task.points?.filter(p => p.status === 'COMPLETED').length || 0;
  const created = formatVnDate(task.createdAt);
  return (
    <Card
      onPress={onPress}
      style={styles.card}
      accessibilityLabel={`Nhiệm vụ: ${task.name}, ${st.label}, ${done}/${total} điểm hẹn${pending ? ', chờ đồng bộ' : ''}${rejected ? ', bị từ chối' : ''}`}
      accessibilityHint="Mở chi tiết công việc"
    >
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{task.name}</Text>
        <Chip label={st.label} tone={st.tone} />
      </View>
      {task.description ? <Text style={styles.cardDesc} numberOfLines={2}>{task.description}</Text> : null}
      {total > 0 ? (
        <View style={styles.progressTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.progressFill, { width: `${(done / total) * 100}%`, backgroundColor: task.status === 'COMPLETED' ? theme.colors.successText : theme.colors.navy }]} />
        </View>
      ) : null}
      <View style={styles.cardFoot}>
        <View style={styles.footItem}>
          <MapPin size={14} color={theme.colors.inkMuted} />
          <Text style={styles.footText}>{done}/{total} điểm hẹn</Text>
        </View>
        <View style={styles.footItem}>
          <Clock size={14} color={theme.colors.inkMuted} />
          <Text style={styles.footText}>Tạo {created}</Text>
        </View>
      </View>
      {pending || rejected ? (
        <View style={styles.chipRow}>
          {pending ? <Chip label="Chờ đồng bộ" tone="warn" /> : null}
          {rejected ? <Chip label="Bị từ chối" tone="danger" /> : null}
        </View>
      ) : null}
    </Card>
  );
}

/** One refused update: what, when, server code and reason; retry or dismiss. */
export function RejectedUpdateCard({ item, taskName, onRetry, onDismiss, busy }: { item: RejectedTaskUpdate; taskName?: string; onRetry: () => void; onDismiss: () => void; busy?: boolean }) {
  const action = updateActionLabel(item);
  return (
    <View style={styles.rejected} accessibilityRole="alert">
      <Text style={styles.rejectedTitle}>Máy chủ từ chối "{action}"{taskName ? ` · ${taskName}` : ''}</Text>
      <Text style={styles.rejectedText}>Máy chủ trả {item.httpStatus} · {item.reason}{item.serverMessage ? ` (${item.serverMessage})` : ''}</Text>
      <Text style={styles.rejectedMeta}>Bấm lúc {formatVnTime(item.timestamp)} · gửi lúc {formatVnTime(item.rejectedAt)} (giờ VN)</Text>
      <Text style={styles.rejectedMeta}>Cập nhật đã gỡ khỏi hàng đợi; nhiệm vụ hiện theo máy chủ.</Text>
      <View style={styles.rejectedActions}>
        <Button title="Thử lại" size="sm" variant="secondary" onPress={onRetry} loading={busy} accessibilityLabel={`Thử gửi lại "${action}"`} />
        <Button title="Bỏ" size="sm" variant="ghost" onPress={onDismiss} disabled={busy} accessibilityLabel={`Bỏ cập nhật bị từ chối "${action}"`} />
      </View>
    </View>
  );
}

export default function TasksScreen({ navigation }: any) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pending, setPending] = useState<PendingTaskUpdate[]>([]);
  const [rejected, setRejected] = useState<RejectedTaskUpdate[]>([]);
  const [meta, setMeta] = useState<{ fromCache: boolean; offline: boolean; error?: unknown } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TaskFilter>('ALL');
  const [showRejected, setShowRejected] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const readUserId = useCallback(async () => {
    if (userId) return userId;
    try {
      const cachedUser = await AsyncStorage.getItem('user');
      const uid = cachedUser ? JSON.parse(cachedUser)?.id || null : null;
      if (uid) setUserId(uid);
      return uid as string | null;
    } catch {
      return null;
    }
  }, [userId]);

  const refreshQueueState = useCallback(async (uid: string) => {
    const [p, r] = await Promise.all([listPendingTaskUpdates(uid).catch(() => []), getRejectedTaskUpdates(uid)]);
    setPending(p);
    setRejected(r);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const uid = await readUserId();
      if (uid) {
        const result = await loadTasks(uid);
        setTasks(result.tasks);
        setMeta(result);
        await refreshQueueState(uid);
      } else {
        setMeta({ fromCache: false, offline: false });
      }
    } catch (e) {
      console.warn('Failed to load tasks UI', e);
      setMeta({ fromCache: false, offline: false, error: e });
    } finally {
      setRefreshing(false);
    }
  }, [readUserId, refreshQueueState]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    if (userId) {
      try {
        await syncAll(userId);
      } catch (e) {}
    }
    await loadData();
  };

  const act = async (id: string, fn: (uid: string, id: string) => Promise<unknown>) => {
    if (!userId) return;
    setBusyId(id);
    try { await fn(userId, id); } catch {} finally {
      setBusyId(null);
      await refreshQueueState(userId);
    }
  };

  const shown = useMemo(() => applyPendingUpdates(tasks, pending), [tasks, pending]);
  const visible = filterTasks(shown, filter);
  const loading = meta === null;
  const failedKind = meta?.error && !meta.fromCache ? errorStateKind(meta.error) : null;
  const nameFor = (u: RejectedTaskUpdate) => shown.find(t => updateBelongsTo(t, u))?.name;

  const refreshButton = (
    <TouchableOpacity onPress={handleRefresh} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Làm mới danh sách nhiệm vụ">
      <RefreshCw size={20} color={theme.colors.ink} />
    </TouchableOpacity>
  );

  let body: React.ReactNode;
  if (loading) {
    body = <StateView kind="loading" title="Đang tải nhiệm vụ…" />;
  } else if (failedKind === 'noPermission') {
    body = (
      <StateView
        kind="noPermission"
        title="Không có quyền xem nhiệm vụ"
        message="Tài khoản thiếu quyền xem nhiệm vụ (máy chủ trả 403). Liên hệ quản lý nếu bạn cần quyền."
        action={{ label: 'Về Hôm nay', onPress: () => navigation.navigate('HomeTab') }}
      />
    );
  } else if (failedKind) {
    body = <StateView kind="error" error={meta!.error} title="Không tải được nhiệm vụ" onRetry={handleRefresh} />;
  } else if (shown.length === 0) {
    body = (
      <StateView
        kind="empty"
        title="Chưa có nhiệm vụ"
        message="Bạn hiện tại chưa có nhiệm vụ nào được phân công. Hãy kiểm tra lại sau hoặc kéo xuống để làm mới."
        action={{ label: 'Làm mới', onPress: handleRefresh, accessibilityLabel: 'Làm mới danh sách nhiệm vụ' }}
      />
    );
  } else {
    body = (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} accessibilityLabel="Lọc nhiệm vụ theo trạng thái">
          {TASK_FILTERS.map(f => {
            const selected = filter === f.key;
            const n = filterTasks(shown, f.key).length;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[styles.filter, selected && styles.filterOn]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                aria-selected={selected}
                accessibilityLabel={`${f.label}, ${n} nhiệm vụ`}
              >
                <Text style={[styles.filterText, selected && styles.filterTextOn]}>{f.label} {n}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {visible.length === 0 ? (
          <StateView
            kind="empty"
            title="Không có nhiệm vụ ở trạng thái này"
            message='Chọn "Tất cả" để xem lại toàn bộ.'
            action={{ label: 'Xem tất cả', onPress: () => setFilter('ALL') }}
          />
        ) : (
          visible.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              pending={pending.some(u => updateBelongsTo(task, u))}
              rejected={rejected.some(u => updateBelongsTo(task, u))}
              onPress={() => navigation.navigate('TaskDetail', { task, userId })}
            />
          ))
        )}
      </>
    );
  }

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScreenHeader title="Công việc" subtitle="Nhiệm vụ được giao cho bạn" right={refreshButton} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.navy} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hint}>Tải lại mỗi khi mở tab · kéo xuống để làm mới</Text>
        {meta?.fromCache ? (
          <StateView
            kind="offline"
            title={meta.offline ? 'Không có mạng · đang xem danh sách lưu trên máy' : 'Chưa tải được từ máy chủ · đang xem danh sách lưu trên máy'}
            message="Danh sách có thể đã cũ. Kéo xuống để tải lại khi có mạng."
          />
        ) : null}
        {pending.length > 0 ? (
          <StateView
            kind="offline"
            title={`${pending.length} cập nhật công việc chờ đồng bộ`}
            message="Ứng dụng tự gửi theo thứ tự khi có mạng; không cần mở lại màn này."
          />
        ) : null}
        {rejected.length > 0 ? (
          <View style={styles.rejectedBanner} accessibilityRole="alert">
            <AlertTriangle size={18} color={theme.colors.dangerText} />
            <View style={{ flex: 1, gap: theme.spacing.xs }}>
              <Text style={styles.rejectedTitle}>{rejected.length} cập nhật bị máy chủ từ chối</Text>
              <Text style={styles.rejectedText}>Thao tác không được ghi nhận. Xem lý do để thử lại hoặc bỏ.</Text>
              <Button title="Xem lý do" size="sm" variant="secondary" onPress={() => setShowRejected(true)} style={{ alignSelf: 'flex-start' }} />
            </View>
          </View>
        ) : null}
        {body}
      </ScrollView>

      <Sheet visible={showRejected && rejected.length > 0} onClose={() => setShowRejected(false)} title="Cập nhật bị từ chối">
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: theme.spacing.s3, paddingBottom: theme.spacing.md }}>
          {rejected.map(item => (
            <RejectedUpdateCard
              key={item.id}
              item={item}
              taskName={nameFor(item)}
              busy={busyId === item.id}
              onRetry={() => act(item.id, retryRejectedTaskUpdate)}
              onDismiss={() => act(item.id, dismissRejectedTaskUpdate)}
            />
          ))}
          <Text style={styles.hint}>Lỗi mạng, 5xx, 401 vẫn giữ trong hàng đợi và tự gửi lại.</Text>
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  iconBtn: { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.xl, gap: theme.spacing.s3 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  filters: { gap: theme.spacing.sm, paddingVertical: theme.spacing.xxs },
  filter: { minHeight: 44, paddingHorizontal: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center' },
  filterOn: { borderColor: c.navy, backgroundColor: c.navyTint },
  filterText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  filterTextOn: { color: c.navy },
  card: { width: '100%' },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  cardTitle: { ...theme.typography.sectionTitle, color: c.ink, flex: 1 },
  cardDesc: { ...theme.typography.body, color: c.inkMuted, marginBottom: theme.spacing.s3 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: c.surfaceSunken, overflow: 'hidden', marginBottom: theme.spacing.s3 },
  progressFill: { height: '100%', borderRadius: 3 },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: c.line, paddingTop: theme.spacing.s3 },
  footItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  footText: { ...theme.typography.caption, color: c.inkMuted },
  chipRow: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.s3 },
  rejectedBanner: { flexDirection: 'row', gap: theme.spacing.s3, padding: theme.spacing.md, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.dangerText, backgroundColor: c.surface },
  rejected: { gap: theme.spacing.xs, padding: theme.spacing.md, borderRadius: theme.radius.card, borderWidth: 1, borderColor: c.dangerText, backgroundColor: c.dangerTint },
  rejectedTitle: { ...theme.typography.bodyStrong, color: c.dangerText },
  rejectedText: { ...theme.typography.body, color: c.ink },
  rejectedMeta: { ...theme.typography.caption, color: c.inkMuted },
  rejectedActions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.xs },
});
