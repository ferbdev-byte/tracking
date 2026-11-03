import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, MapPin, Play } from 'lucide-react-native';
import { theme } from '../theme';
import { Button, Card, Chip, ScreenHeader, StateView } from '../components/ui';
import { formatVnDate } from '../components/DatePickerModal';
import {
  Task, TaskPoint, PendingTaskUpdate, RejectedTaskUpdate, queueTaskUpdate, syncTaskUpdates,
  listPendingTaskUpdates, getRejectedTaskUpdates, retryRejectedTaskUpdate, dismissRejectedTaskUpdate,
} from '../services/TaskQueue';
import { taskStatus, updateBelongsTo, RejectedUpdateCard } from './TasksScreen';

const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(5) : '—');

export default function TaskDetailScreen({ route, navigation }: any) {
  const [task, setTask] = useState<Task>(route.params.task);
  const [userId, setUserId] = useState<string | null>(route.params?.userId || null);
  const [pending, setPending] = useState<PendingTaskUpdate[]>([]);
  const [rejected, setRejected] = useState<RejectedTaskUpdate[]>([]);
  const [failure, setFailure] = useState<{ title: string; retry: () => void } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      AsyncStorage.getItem('user').then(u => {
        if (u) {
          try {
            const parsed = JSON.parse(u);
            if (parsed?.id) setUserId(parsed.id);
          } catch {}
        }
      }).catch(() => {});
    }
  }, [userId]);

  const refreshQueueState = useCallback(async () => {
    if (!userId) return;
    const [p, r] = await Promise.all([listPendingTaskUpdates(userId).catch(() => []), getRejectedTaskUpdates(userId)]);
    setPending(p.filter(u => updateBelongsTo(task, u)));
    setRejected(r.filter(u => updateBelongsTo(task, u)));
  }, [userId, task]);

  useEffect(() => { refreshQueueState(); }, [refreshQueueState]);

  const sendNow = () => { syncTaskUpdates(userId).catch(() => {}).finally(() => { refreshQueueState(); }); };

  const handleUpdateTaskStatus = async (newStatus: string) => {
    try {
      await queueTaskUpdate('TASK', task.id, newStatus, userId);
      setFailure(null);
      setTask({ ...task, status: newStatus });
      sendNow();
    } catch (e) {
      setFailure({ title: 'Không thể cập nhật trạng thái', retry: () => handleUpdateTaskStatus(newStatus) });
    }
  };

  const handleUpdatePointStatus = async (pointId: string, newStatus: string) => {
    try {
      await queueTaskUpdate('POINT', pointId, newStatus, userId);
      setFailure(null);
      const newPoints = task.points.map(p => p.id === pointId ? { ...p, status: newStatus } : p);
      setTask({ ...task, points: newPoints });
      sendNow();
    } catch (e) {
      setFailure({ title: 'Không thể cập nhật điểm đến', retry: () => handleUpdatePointStatus(pointId, newStatus) });
    }
  };

  const act = async (id: string, fn: (uid: string, id: string) => Promise<unknown>) => {
    if (!userId) return;
    setBusyId(id);
    try { await fn(userId, id); } catch {} finally { setBusyId(null); refreshQueueState(); }
  };

  const points = [...(task.points || [])].sort((a, b) => a.order - b.order);
  const done = points.filter(p => p.status === 'COMPLETED').length;
  const st = taskStatus(task.status);
  const taskPending = pending.some(u => u.type === 'TASK');

  const renderPoint = (point: TaskPoint, index: number) => {
    const isCompleted = point.status === 'COMPLETED';
    const isQueued = pending.some(u => u.type === 'POINT' && u.targetId === point.id);
    return (
      <View key={point.id} style={styles.pointRow}>
        <View style={styles.timelineCol}>
          <View style={[styles.mark, isCompleted && styles.markDone]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {isCompleted ? <Check size={16} color={theme.colors.onNavy} strokeWidth={2.4} /> : <Text style={styles.markText}>{index + 1}</Text>}
          </View>
          {index < points.length - 1 && <View style={styles.timelineLine} />}
        </View>
        <View style={styles.pointContent}>
          <Text style={styles.pointName}>{point.name}</Text>
          <Text style={styles.pointCoords}>{coord(point.latitude)}, {coord(point.longitude)}</Text>
          <View style={styles.chipRow}>
            {isCompleted ? <Chip label="Đã đến" tone="ok" /> : null}
            {isQueued ? <Chip label="Chờ đồng bộ" tone="warn" /> : null}
          </View>
          {!isCompleted && (
            <Button
              title="Đánh dấu đã đến"
              variant="secondary"
              size="sm"
              icon={<MapPin size={16} color={theme.colors.navy} />}
              onPress={() => handleUpdatePointStatus(point.id, 'COMPLETED')}
              accessibilityLabel={`Đánh dấu đã đến điểm ${point.name}`}
              style={styles.pointBtn}
            />
          )}
        </View>
      </View>
    );
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScreenHeader title="Chi tiết công việc" subtitle={task.name} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {failure ? (
          <StateView kind="error" title={failure.title} message="Không ghi được thao tác vào bộ nhớ máy, nên trạng thái chưa đổi. Bấm lại để thử." onRetry={failure.retry} />
        ) : null}
        {rejected.map(item => (
          <RejectedUpdateCard
            key={item.id}
            item={item}
            busy={busyId === item.id}
            onRetry={() => act(item.id, retryRejectedTaskUpdate)}
            onDismiss={() => act(item.id, dismissRejectedTaskUpdate)}
          />
        ))}
        {pending.length > 0 ? (
          <StateView kind="offline" title={`${pending.length} thao tác đang chờ đồng bộ`} message="Ứng dụng tự gửi theo thứ tự khi có mạng." />
        ) : null}

        <Card>
          <View style={styles.chipRow}>
            <Chip label={st.label} tone={st.tone} />
            {taskPending ? <Chip label="Chờ đồng bộ" tone="warn" /> : null}
          </View>
          <Text style={styles.taskName}>{task.name}</Text>
          {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
          <Text style={styles.meta}>{done}/{points.length} điểm hẹn · Tạo {formatVnDate(task.createdAt)}</Text>

          {task.status === 'PENDING' && (
            <Button
              title="Bắt đầu làm"
              size="lg"
              icon={<Play size={18} color={theme.colors.onNavy} />}
              onPress={() => handleUpdateTaskStatus('IN_PROGRESS')}
              accessibilityLabel="Bắt đầu làm nhiệm vụ"
              style={styles.mainBtn}
            />
          )}
          {task.status === 'IN_PROGRESS' && (
            <Button
              title="Hoàn thành việc"
              size="lg"
              icon={<Check size={18} color={theme.colors.onNavy} />}
              onPress={() => handleUpdateTaskStatus('COMPLETED')}
              accessibilityLabel="Hoàn thành nhiệm vụ"
              style={styles.mainBtn}
            />
          )}
          {task.status === 'COMPLETED' && <Text style={styles.meta}>Nhiệm vụ đã hoàn thành. Không có thao tác lùi trạng thái.</Text>}
          <Text style={styles.note}>Chỉ người được giao mới cập nhật được. Thao tác lưu trên máy trước rồi gửi ngay; mất mạng thì vào hàng đợi.</Text>
        </Card>

        <Text style={styles.sectionTitle} accessibilityRole="header">Các điểm cần đến ({points.length})</Text>
        {points.length === 0 ? (
          <StateView kind="empty" title="Nhiệm vụ này không có điểm cần đến" message="Vẫn bắt đầu và hoàn thành được như bình thường." />
        ) : (
          <Card>{points.map(renderPoint)}</Card>
        )}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 100, gap: theme.spacing.s3 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  taskName: { ...theme.typography.routeTitle, color: c.ink, marginTop: theme.spacing.sm, marginBottom: theme.spacing.xs },
  taskDesc: { ...theme.typography.body, color: c.inkMuted, marginBottom: theme.spacing.sm },
  meta: { ...theme.typography.caption, color: c.inkMuted, marginTop: theme.spacing.xs },
  note: { ...theme.typography.caption, color: c.inkSubtle, marginTop: theme.spacing.s3 },
  mainBtn: { marginTop: theme.spacing.md },
  sectionTitle: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  pointRow: { flexDirection: 'row', minHeight: 76 },
  timelineCol: { width: 36, alignItems: 'center' },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: c.successText, borderColor: c.successText },
  markText: { ...theme.typography.caption, color: c.inkMuted },
  timelineLine: { flex: 1, width: 2, backgroundColor: c.line, marginVertical: theme.spacing.xs },
  pointContent: { flex: 1, paddingBottom: theme.spacing.md, paddingLeft: theme.spacing.sm, gap: theme.spacing.xs },
  pointName: { ...theme.typography.bodyStrong, color: c.ink },
  pointCoords: { ...theme.typography.mono, color: c.inkMuted },
  pointBtn: { alignSelf: 'flex-start', marginTop: theme.spacing.xs },
});
