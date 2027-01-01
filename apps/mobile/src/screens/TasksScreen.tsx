import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Image, DeviceEventEmitter } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Clock, RefreshCw, AlertTriangle, Plus, UserRound, WifiOff, ChevronRight } from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { theme, TAB_BAR_HEIGHT, dockTop } from '../theme';
import { gonOn, UI_GON } from '../navigation/uiGon';
import AnimatedButton from '../components/AnimatedButton';
import { Card, Chip, ChipTone, ScreenHeader, StateView, Sheet, Button, errorStateKind } from '../components/ui';
import { BigKey, Strip, Tile, Tiles } from '../components/look/parts';
import { Cookie, Spin, Squish, T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';
import { formatVnDate, formatVnTime } from '../components/DatePickerModal';
import {
  loadTasks, Task, PendingTaskUpdate, RejectedTaskUpdate,
  listPendingTaskUpdates, getRejectedTaskUpdates, retryRejectedTaskUpdate, dismissRejectedTaskUpdate,
} from '../services/TaskQueue';
import { syncAll } from '../services/SyncService';
import { TASK_QUEUE_DRAINED } from '../services/TaskQueueDrain';
import { AssignedFilter, AssignedTask, dueLabel, filterAssigned, getAssignedTasks, getTaskPhotos, isOverdue } from '../api/tasks';

/** Roles that may assign work (same as the Đội tab); the server still checks each person's scope. */
export const ASSIGN_ROLES = ['MANAGER', 'ADMIN', 'SUPER_ADMIN', 'IT'];

const H = UI_HUONG === 'h';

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

export type TaskFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OPEN';
/** Đề xuất B240f (navigation/uiGon.ts): two buttons only, the open tasks first. */
export const GON_FILTERS: { key: TaskFilter; label: string }[] = [{ key: 'OPEN', label: 'Đang làm' }, { key: 'COMPLETED', label: 'Xong' }];
export const TASK_FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xử lý' },
  { key: 'IN_PROGRESS', label: 'Đang thực hiện' },
  { key: 'COMPLETED', label: 'Hoàn thành' },
];
/** On-device filter only (no extra API). Unknown statuses count as "Chờ xử lý", like their label. */
export const filterTasks = (tasks: Task[], filter: TaskFilter) =>
  filter === 'ALL' ? tasks : filter === 'OPEN' ? tasks.filter(t => t.status !== 'COMPLETED')
    : tasks.filter(t => (TASK_STATUS[t.status] ? t.status : 'PENDING') === filter);

/** The open task to do first: the earliest deadline (an overdue one is the earliest), else the first open one in the list. */
export const leadTask = (tasks: Task[]): Task | null => {
  const open = tasks.filter(t => t.status !== 'COMPLETED');
  return open.filter(t => t.dueAt).sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))[0] || open[0] || null;
};

/**
 * One task. By when comes first: the deadline is the card's biggest line, then the job's name. `lead` is the task to do
 * first: a plate in the action colour that fills the top of the list; the others are quiet rows under it.
 */
export function TaskCard({ task, pending, rejected, onPress, lead }: { task: Task; pending: boolean; rejected: boolean; onPress: () => void; lead?: boolean }) {
  const st = taskStatus(task.status);
  const total = task.points?.length || 0;
  const done = task.points?.filter(p => p.status === 'COMPLETED').length || 0;
  const created = formatVnDate(task.createdAt);
  const late = !!task.dueAt && isOverdue({ status: task.status, dueAt: task.dueAt });
  const facts = [task.createdByName ? `${task.createdByName} giao` : null, UI_GON && !total ? null : `${done}/${total} điểm hẹn`, `Tạo ${created}`].filter(Boolean).join(' · ');
  const a11y = `Nhiệm vụ: ${task.name}, ${st.label}, ${done}/${total} điểm hẹn${pending ? ', chờ đồng bộ' : ''}${rejected ? ', bị từ chối' : ''}`;
  // H: on the violet lead block a glass chip is see-through at night (light violet words on violet), so it stands on the tint
  const onLead = H && lead ? styles.hLeadChip : undefined;
  const chips = (
    <View style={styles.chipRow}>
      <Chip label={st.label} tone={st.tone} style={onLead} />
      {task.requirePhoto && task.status !== 'COMPLETED' ? <Chip label="Cần ảnh khi xong" tone="info" style={onLead} /> : null}
      {pending ? <Chip label="Chờ đồng bộ" tone="warn" style={onLead} /> : null}
      {rejected ? <Chip label="Bị từ chối" tone="danger" style={onLead} /> : null}
    </View>
  );
  if (H) {
    // hướng H (B270-2o): the task to do first is the violet field of the running shift, its deadline set large; the rest are quiet blocks
    const h = lead ? B.hue.violet : B.hue.plain;
    return (
      <Squish round={lead ? 44 : 32} onPress={onPress} a11y={a11y} hint="Mở chi tiết công việc" style={[styles.hCard, lead && styles.hLead, { backgroundColor: h.bg }]}>
        {lead ? <Spin style={styles.hShape}><Cookie size={200} color={h.shape} /></Spin> : null}
        {task.dueAt ? <Text style={[lead ? T.big : T.strong, { color: late && !lead ? B.bad : lead ? h.on : h.mute }]}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text> : null}
        <Text style={[T.title, { color: h.on }]}>{task.name}</Text>
        {task.description ? <Text style={[T.body, { color: h.mute }]} numberOfLines={2}>{task.description}</Text> : null}
        {total > 0 ? (
          <View style={[styles.hTrack, { backgroundColor: lead ? h.shape : B.tint }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.progressFill, { width: `${(done / total) * 100}%`, backgroundColor: lead ? B.hue.violet.on : task.status === 'COMPLETED' ? B.good : B.key.bg }]} />
          </View>
        ) : null}
        <Text style={[T.small, { color: h.mute }]}>{facts}</Text>
        {chips}
        {lead ? (
          <View style={styles.leadGo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={[T.strong, { color: h.on }]}>Mở việc</Text><ChevronRight size={22} color={h.on} strokeWidth={2.6} />
          </View>
        ) : null}
      </Squish>
    );
  }
  return (
    <Card
      onPress={onPress}
      padding={lead ? 'xl' : 'md'}
      style={[styles.card, lead && styles.lead]}
      accessibilityLabel={a11y}
      accessibilityHint="Mở chi tiết công việc"
    >
      {task.dueAt ? <Text style={lead ? styles.leadDue : [styles.due, late && styles.dueLate]}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text> : null}
      <Text style={lead ? styles.leadTitle : styles.cardTitle}>{task.name}</Text>
      {task.description ? <Text style={[styles.cardDesc, lead && styles.leadMuted]} numberOfLines={2}>{task.description}</Text> : null}
      {total > 0 ? (
        <View style={[styles.progressTrack, lead && styles.leadTrack]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.progressFill, { width: `${(done / total) * 100}%`, backgroundColor: lead ? theme.hero.ink : task.status === 'COMPLETED' ? theme.colors.successText : theme.colors.navy }]} />
        </View>
      ) : null}
      <Text style={[styles.footText, lead && styles.leadMuted]}>{facts}</Text>
      {chips}
      {lead ? (
        <View style={styles.leadGo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={styles.leadGoText}>Mở việc</Text><ChevronRight size={22} color={theme.hero.ink} strokeWidth={2.4} />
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
        <Button title="Thử lại" variant="secondary" onPress={onRetry} loading={busy} accessibilityLabel={`Thử gửi lại "${action}"`} style={styles.half} />
        <Button title="Bỏ" variant="ghost" onPress={onDismiss} disabled={busy} accessibilityLabel={`Bỏ cập nhật bị từ chối "${action}"`} style={styles.half} />
      </View>
    </View>
  );
}

const assignedTone = (t: AssignedTask, now: number): { label: string; tone: ChipTone } =>
  t.status === 'COMPLETED' ? { label: 'Đã xong', tone: 'ok' } : isOverdue(t, now) ? { label: dueLabel(t, now), tone: 'danger' } : taskStatus(t.status);

/** "Đã giao": what I assigned, filtered Đang làm / Quá hạn / Xong hôm nay. */
export function AssignedList({ list, now, filter, onFilter, onOpen }: { list: AssignedTask[]; now: number; filter: AssignedFilter; onFilter: (f: AssignedFilter) => void; onOpen: (t: AssignedTask) => void }) {
  const chips: [AssignedFilter, string][] = [['open', 'Đang làm'], ['late', 'Quá hạn'], ['done', 'Xong hôm nay']];
  const shown = filterAssigned(list, filter, now);
  const rows = shown.map((t, i) => {
    const st = assignedTone(t, now);
    const sub = t.status === 'COMPLETED'
      ? `${t.assigneeName} · Xong ${formatVnTime(t.completedAt, now)}${t.photoCount ? ` · ${t.photoCount} ảnh` : ''}`
      : `${t.assigneeName} · ${dueLabel(t, now)}`;
    return (
      <TouchableOpacity key={t.id} onPress={() => onOpen(t)} style={[styles.aRow, i > 0 && styles.aRowLine]} accessibilityRole="button" accessibilityLabel={`${t.name}, ${sub}, ${st.label}`} accessibilityHint="Mở chi tiết việc đã giao">
        <View style={styles.aAv}><Text style={styles.aAvText}>{t.assigneeName.charAt(0).toUpperCase()}</Text></View>
        <View style={styles.aWords}>
          <Text style={styles.aName}>{t.name}</Text>
          <Text style={styles.footText}>{sub}</Text>
          {t.completionNote ? <Text style={styles.aNote} numberOfLines={2}>"{t.completionNote}"</Text> : null}
          {t.status !== 'COMPLETED' ? <View style={{ alignSelf: 'flex-start' }}><Chip label={st.label} tone={st.tone} /></View> : null}
        </View>
        <ChevronRight size={20} color={theme.colors.inkSubtle} />
      </TouchableOpacity>
    );
  });
  return (
    <>
      <Tiles a11y="Lọc việc đã giao">
        {chips.map(([k, l]) => {
          const n = filterAssigned(list, k, now).length;
          return <Tile key={k} three n={n} label={l} on={filter === k} alarm={k === 'late' && n > 0} onPress={() => onFilter(k)} a11y={`${l}, ${n} việc`} />;
        })}
      </Tiles>
      {shown.length === 0 ? (
        <StateView kind="empty" title={filter === 'late' ? 'Không có việc quá hạn' : filter === 'done' ? 'Hôm nay chưa ai báo xong' : 'Chưa có việc đang làm'} message='Bấm "Giao việc" để giao việc mới.' />
      ) : <View style={styles.panel}>{rows}</View>}
    </>
  );
}

/** One assigned task: who, deadline, note and the completion photos (short-lived URLs). */
export function AssignedDetail({ task, now }: { task: AssignedTask; now: number }) {
  const [photos, setPhotos] = useState<string[] | null>(task.photoCount ? null : []);
  useEffect(() => {
    let alive = true;
    if (task.photoCount) getTaskPhotos(task.id).then(u => { if (alive) setPhotos(u); }, () => { if (alive) setPhotos([]); });
    return () => { alive = false; };
  }, [task.id, task.photoCount]);
  const st = assignedTone(task, now);
  return (
    <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: theme.spacing.s3, paddingBottom: theme.spacing.md }}>
      <View style={styles.assignRow}><Chip label={st.label} tone={st.tone} />{task.requirePhoto ? <Chip label="Cần ảnh khi xong" tone="info" /> : null}</View>
      <View style={styles.footItem}><UserRound size={20} color={theme.colors.inkMuted} /><Text style={styles.aName}>{task.assigneeName}</Text></View>
      <View style={styles.footItem}><Clock size={20} color={theme.colors.inkMuted} /><Text style={styles.rejectedText}>{dueLabel(task, now)} · giao {formatVnDate(task.createdAt)}</Text></View>
      {task.description ? <Text style={styles.rejectedText}>{task.description}</Text> : null}
      {task.status === 'COMPLETED' ? (
        <View style={{ gap: theme.spacing.sm }}>
          <Text style={styles.doneTitle}>Báo xong lúc {formatVnTime(task.completedAt, now)}</Text>
          {task.completionNote ? <Text style={styles.rejectedText}>"{task.completionNote}"</Text> : null}
          {photos === null ? <Text style={styles.hint}>Đang tải ảnh…</Text> : photos.length ? (
            <View style={styles.photos}>{photos.map((u, i) => <Image key={u} source={{ uri: u }} style={styles.photo} accessibilityLabel={`Ảnh báo xong ${i + 1}`} />)}</View>
          ) : task.photoCount ? <Text style={styles.hint}>Chưa tải được ảnh.</Text> : null}
        </View>
      ) : <Text style={styles.hint}>Người làm báo xong thì bạn nhận thông báo.</Text>}
    </ScrollView>
  );
}

export default function TasksScreen({ navigation, route }: any) {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pending, setPending] = useState<PendingTaskUpdate[]>([]);
  const [rejected, setRejected] = useState<RejectedTaskUpdate[]>([]);
  const [meta, setMeta] = useState<{ fromCache: boolean; offline: boolean; error?: unknown } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TaskFilter>(() => gonOn() ? 'OPEN' : 'ALL');
  const [showRejected, setShowRejected] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [canAssign, setCanAssign] = useState(false);
  const [view, setView] = useState<'mine' | 'assigned'>(route?.params?.view === 'assigned' ? 'assigned' : 'mine');
  const [assigned, setAssigned] = useState<AssignedTask[] | null>(null);
  const [assignedError, setAssignedError] = useState<unknown>(null);
  const [aFilter, setAFilter] = useState<AssignedFilter>('open');
  const [openTask, setOpenTask] = useState<AssignedTask | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (route?.params?.view === 'assigned') setView('assigned'); }, [route?.params?.view, route?.params?.refresh]);

  const readUserId = useCallback(async () => {
    if (userId) return userId;
    try {
      const cachedUser = await AsyncStorage.getItem('user');
      const parsed = cachedUser ? JSON.parse(cachedUser) : null;
      const uid = parsed?.id || null;
      setCanAssign(ASSIGN_ROLES.includes(String(parsed?.role || '').toUpperCase()));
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

  const loadAssigned = useCallback(async () => {
    try { setAssigned(await getAssignedTasks()); setAssignedError(null); } catch (e) { setAssignedError(e); setAssigned(prev => prev || []); }
  }, []);

  const loadData = useCallback(async () => {
    setNow(Date.now());
    try {
      const uid = await readUserId();
      if (uid) {
        const result = await loadTasks(uid);
        const cached = await AsyncStorage.getItem('user').catch(() => null);
        if (ASSIGN_ROLES.includes(String((cached ? JSON.parse(cached) : null)?.role || '').toUpperCase())) loadAssigned();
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

  // B260: the queue emptied in the background (network back, app in front): reload so the "chờ đồng bộ" banner goes at once.
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(TASK_QUEUE_DRAINED, () => { void loadData(); });
    return () => sub.remove();
  }, [loadData]);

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
  // the task to do first rides the top of the list as a plate; the rest keep the order the server gave
  const lead = leadTask(visible);
  const ordered = lead ? [lead, ...visible.filter(t => t.id !== lead.id)] : visible;

  const segment = canAssign ? (
    <View style={styles.seg} accessibilityRole="tablist">
      {([['mine', 'Của tôi'], ['assigned', `Đã giao${assigned ? ` · ${filterAssigned(assigned, 'open', now).length}` : ''}`]] as const).map(([k, l]) => (
        <TouchableOpacity key={k} onPress={() => setView(k)} style={[styles.segItem, view === k && styles.segItemOn]} accessibilityRole="tab" accessibilityState={{ selected: view === k }} aria-selected={view === k}>
          <Text style={[styles.segText, view === k && styles.segTextOn]}>{l}</Text>
        </TouchableOpacity>
      ))}
    </View>
  ) : null;

  const refreshButton = (
    <TouchableOpacity onPress={handleRefresh} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Làm mới danh sách nhiệm vụ">
      <RefreshCw size={22} color={theme.colors.ink} />
    </TouchableOpacity>
  );

  let body: React.ReactNode;
  if (canAssign && view === 'assigned') {
    body = assigned === null ? <StateView kind="loading" title="Đang tải việc đã giao…" />
      : assignedError && !assigned.length ? <StateView kind="error" error={assignedError} title="Không tải được việc đã giao" onRetry={handleRefresh} />
      : <AssignedList list={assigned} now={now} filter={aFilter} onFilter={setAFilter} onOpen={setOpenTask} />;
  } else if (loading) {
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
        {/* the filters are the screen's headline: how many are left, how many are done */}
        <Tiles a11y="Lọc nhiệm vụ theo trạng thái">
          {(gonOn() ? GON_FILTERS : TASK_FILTERS).map(f => {
            const n = filterTasks(shown, f.key).length;
            return <Tile key={f.key} n={n} label={f.label} on={filter === f.key} onPress={() => setFilter(f.key)} a11y={`${f.label}, ${n} nhiệm vụ`} />;
          })}
        </Tiles>
        {visible.length === 0 ? (
          <StateView
            kind="empty"
            title="Không có nhiệm vụ ở trạng thái này"
            message='Chọn "Tất cả" để xem lại toàn bộ.'
            action={{ label: 'Xem tất cả', onPress: () => setFilter('ALL') }}
          />
        ) : (
          ordered.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              lead={task.id === lead?.id}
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
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Tasks" title={gonOn() ? 'Việc' : 'Công việc'} subtitle={gonOn() ? undefined : canAssign ? 'Việc của bạn và việc bạn giao' : 'Nhiệm vụ được giao cho bạn'} right={refreshButton} />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, canAssign && !H && styles.fabRoom]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={theme.colors.navy} />}
        showsVerticalScrollIndicator={false}
      >
        {segment}
        {/* H: no key floats over the list (it covered the first task's "Mở việc"); Giao việc sits in the page, like Hôm nay's keys */}
        {H && canAssign ? <BigKey label="Giao việc" icon={Plus} onPress={() => navigation.navigate('AssignTask')} a11y="Giao việc mới" /> : null}
        {UI_GON ? null : <Text style={styles.hint}>Tải lại mỗi khi mở tab · kéo xuống để làm mới</Text>}
        {meta?.fromCache ? (
          <Strip
            icon={WifiOff}
            title={meta.offline ? 'Không có mạng · đang xem danh sách lưu trên máy' : 'Chưa tải được từ máy chủ · đang xem danh sách lưu trên máy'}
            message="Danh sách có thể đã cũ. Kéo xuống để tải lại khi có mạng."
          />
        ) : null}
        {pending.length > 0 ? (
          <Strip
            icon={Clock}
            title={`${pending.length} cập nhật công việc chờ đồng bộ`}
            message="Ứng dụng tự gửi theo thứ tự khi có mạng; không cần mở lại màn này."
          />
        ) : null}
        {rejected.length > 0 ? (
          <Strip danger icon={AlertTriangle} title={`${rejected.length} cập nhật bị máy chủ từ chối`} message="Thao tác không được ghi nhận. Xem lý do để thử lại hoặc bỏ.">
            <Button title="Xem lý do" size="sm" variant="secondary" onPress={() => setShowRejected(true)} style={{ alignSelf: 'flex-start' }} />
          </Strip>
        ) : null}
        {body}
      </ScrollView>

      {canAssign && !H ? (
        <AnimatedButton onPress={() => navigation.navigate('AssignTask')} style={[styles.fab, { bottom: dockTop(insets.bottom) + theme.spacing.sm }]} accessibilityRole="button" accessibilityLabel="Giao việc mới">
          <Plus size={24} color={H ? B.key.on : theme.colors.onNavy} strokeWidth={2.6} /><Text style={styles.fabText}>Giao việc</Text>
        </AnimatedButton>
      ) : null}

      <Sheet visible={!!openTask} onClose={() => setOpenTask(null)} title={openTask?.name}>
        {openTask ? <AssignedDetail task={openTask} now={now} /> : null}
      </Sheet>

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
          {!UI_GON && <Text style={styles.hint}>Lỗi mạng, 5xx, 401 vẫn giữ trong hàng đợi và tự gửi lại.</Text>}
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  iconBtn: { width: 48, height: 48, borderRadius: theme.radius.full, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + theme.spacing.xl, gap: theme.spacing.s3 },
  // the floating "Giao việc" stands over the list, so the last row gets room to scroll clear of it
  fabRoom: { paddingBottom: TAB_BAR_HEIGHT + theme.spacing.xl + 72 },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  card: { width: '100%', gap: theme.spacing.sm },
  due: { ...theme.typography.figure, color: c.ink },
  dueLate: { color: c.dangerText },
  cardTitle: { ...theme.typography.bodyLg, color: c.ink },
  cardDesc: { ...theme.typography.body, color: c.inkMuted },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: c.surfaceSunken, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  footItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  footText: { ...theme.typography.caption, color: c.inkMuted },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  // the task to do first: a plate in the action colour, its deadline set as large as a page title
  lead: { backgroundColor: theme.hero.ground },
  leadDue: { ...theme.typography.pageTitle, color: theme.hero.ink },
  leadTitle: { ...theme.typography.h1, color: theme.hero.ink },
  leadMuted: { color: theme.hero.inkMuted },
  leadTrack: { height: 10, borderRadius: 5, backgroundColor: theme.hero.track },
  leadGo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.spacing.xs, marginTop: theme.spacing.xs },
  leadGoText: { ...theme.typography.bodyStrong, color: theme.hero.ink },
  // H, one family (owner 02/01 02:44): the refusal is a quiet block whose title alone takes the refusal colour
  rejected: H ? { gap: 6, padding: 20, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass } : { gap: theme.spacing.xs, padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.dangerTint },
  rejectedTitle: H ? { ...T.strong, color: B.bad } : { ...theme.typography.bodyStrong, color: c.dangerText },
  rejectedText: { ...theme.typography.body, color: c.ink },
  rejectedMeta: { ...theme.typography.caption, color: c.inkMuted },
  rejectedActions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  half: { flex: 1 },
  doneTitle: { ...theme.typography.bodyStrong, color: c.ink },
  assignRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm },
  seg: H ? { flexDirection: 'row', backgroundColor: B.hue.plain.bg, borderRadius: 36, padding: 6, gap: 6, ...B.glass } : { flexDirection: 'row', backgroundColor: c.surfaceSunken, borderRadius: theme.radius.pill, padding: 4 },
  segItem: { flex: 1, minHeight: H ? 60 : 52, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: H ? B.key.bg : c.navy },
  segText: H ? { ...T.key, color: B.mute } : { ...theme.typography.bodyStrong, color: c.inkMuted },
  segTextOn: { color: H ? B.key.on : c.onNavy },
  // the rows of one group are one panel, cut by strips of the ground (H: one quiet round block per row)
  panel: H ? { gap: 8 } : { backgroundColor: c.surface, borderRadius: theme.radius.card, overflow: 'hidden' },
  aRow: H ? { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 76, borderRadius: 28, backgroundColor: B.hue.plain.bg, ...B.glass }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, padding: theme.spacing.md, minHeight: 76 },
  aRowLine: H ? {} : { borderTopWidth: 3, borderTopColor: c.canvas },
  aAv: { width: H ? 52 : 48, height: H ? 52 : 48, borderRadius: theme.radius.full, backgroundColor: H ? B.tint : c.navyTint, alignItems: 'center', justifyContent: 'center' },
  aAvText: H ? { ...T.title, color: B.ink } : { ...theme.typography.h3, color: c.navy },
  aWords: { flex: 1, minWidth: 0, gap: theme.spacing.xs },
  aName: H ? { ...T.strong, color: B.ink } : { ...theme.typography.bodyStrong, color: c.ink },
  aNote: { ...theme.typography.caption, color: c.ink },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  photo: { width: 96, height: 96, borderRadius: theme.radius.control, backgroundColor: c.surfaceSunken },
  fab: { position: 'absolute', right: theme.spacing.md, minHeight: 64, paddingHorizontal: theme.spacing.xl, borderRadius: theme.radius.full, backgroundColor: H ? B.key.bg : c.navy, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, ...theme.shadows.float },
  fabText: H ? { ...T.key, color: B.key.on } : { ...theme.typography.bodyStrong, color: c.onNavy },
  // hướng H task blocks (TaskCard)
  hCard: { gap: 8, padding: 20, overflow: 'hidden', ...B.glass },
  hLead: { padding: 24, gap: 10 },
  hShape: { position: 'absolute', right: -70, top: -70 },
  hLeadChip: { backgroundColor: B.tint },
  hTrack: { height: 12, borderRadius: 6, overflow: 'hidden' },
});
