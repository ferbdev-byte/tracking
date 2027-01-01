import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Image, TouchableOpacity, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, MapPin, Play, Camera, X, Navigation } from 'lucide-react-native';
import { directionsUrl } from '../utils/leafletHtml';
import { theme, UI_KIEU } from '../theme';
import { gonOn, UI_GON } from '../navigation/uiGon';
import { AnimatedCheck, Button, Card, Chip, ScreenHeader, StateView, Sheet, errorStatus } from '../components/ui';
import { formatVnDate, formatVnTime } from '../components/DatePickerModal';
import { completeTask, dueLabel, isOverdue, TASK_PHOTO_MAX } from '../api/tasks';
import { DOCUMENT_PHOTO, shrinkCheckinPhoto } from '../utils/checkinPhoto';
import {
  Task, TaskPoint, PendingTaskUpdate, RejectedTaskUpdate, queueTaskUpdate, syncTaskUpdates,
  listPendingTaskUpdates, getRejectedTaskUpdates, retryRejectedTaskUpdate, dismissRejectedTaskUpdate,
} from '../services/TaskQueue';
import { taskStatus, updateBelongsTo, RejectedUpdateCard } from './TasksScreen';

/** What "Báo xong" needs: the plain (offline-capable) status change, or the online upload with photos/note. */
export function completionMode(requirePhoto: boolean | undefined, photos: number, note: string): 'queue' | 'upload' | 'needPhoto' {
  if (requirePhoto && photos === 0) return 'needPhoto';
  return photos > 0 || note.trim() ? 'upload' : 'queue';
}

const coord = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(5) : '—');

// D: the field being typed in wears the action colour, 2 px (he-thong.md 7.5); the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, KIEU_D && on && styles.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

export default function TaskDetailScreen({ route, navigation }: any) {
  const [task, setTask] = useState<Task>(route.params.task);
  const [userId, setUserId] = useState<string | null>(route.params?.userId || null);
  const [pending, setPending] = useState<PendingTaskUpdate[]>([]);
  const [rejected, setRejected] = useState<RejectedTaskUpdate[]>([]);
  const [failure, setFailure] = useState<{ title: string; retry: () => void } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<{ uri: string }[]>([]);
  const [sending, setSending] = useState(false);
  const [doneError, setDoneError] = useState<string | null>(null);

  const takePhoto = async () => {
    setDoneError(null);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setDoneError('Cần quyền camera để chụp ảnh báo xong. Bật trong cài đặt của máy.'); return false; }
      const shot = await ImagePicker.launchCameraAsync({ quality: 0.7 });
      if (shot.canceled || !shot.assets?.[0]) return false;
      const a = shot.assets[0];
      const uri = await shrinkCheckinPhoto({ uri: a.uri, width: a.width, height: a.height }, DOCUMENT_PHOTO);
      setPhotos(prev => [...prev, { uri }].slice(0, TASK_PHOTO_MAX));
      return true;
    } catch { setDoneError('Không mở được camera.'); return false; }
  };

  // Đề xuất B240f: one button from an open task straight to "Báo xong việc", the camera already open when a photo is needed.
  // Vòng 2 (C1): then it goes by itself after 5 seconds; "Chụp lại" or "Hủy" stops it. The wait comes before the send because
  // the server keeps the first report of a done task (a resend changes nothing), so a retake after it could not replace the photo.
  const [autoAt, setAutoAt] = useState<number | null>(null);
  const [doneOk, setDoneOk] = useState(false);
  const shoot = async () => { setAutoAt(null); setPhotos([]); if (await takePhoto()) setAutoAt(Date.now()); };
  const finishNow = () => { setDoneError(null); setDoneOpen(true); if (task.requirePhoto) void shoot(); else setAutoAt(Date.now()); };
  const closeDone = () => { setAutoAt(null); setDoneOpen(false); };
  const shownDone = () => { setDoneOk(true); setTimeout(() => navigation.goBack(), 1200); };
  const gon = gonOn(); // the one-tap done (C1) is for staff and office; quản lý keeps the full sheet
  const finishAsked = Number(route.params?.finish);
  useEffect(() => {
    if (gon && finishAsked && Date.now() - finishAsked < 60000 && task.status !== 'COMPLETED') { navigation.setParams?.({ finish: undefined }); finishNow(); }
  }, [finishAsked]);

  const submitDone = async () => {
    const mode = completionMode(task.requirePhoto, photos.length, note);
    if (mode === 'needPhoto') { setDoneError('Việc này cần ít nhất 1 ảnh.'); return; }
    if (mode === 'queue') { if (!gon) setDoneOpen(false); const ok = await handleUpdateTaskStatus('COMPLETED'); if (gon) { if (ok) shownDone(); else setDoneOpen(false); } return; }
    setSending(true); setDoneError(null);
    try {
      const updated = await completeTask(task.id, photos, note);
      setTask({ ...task, ...(updated || {}), status: 'COMPLETED', points: task.points });
      if (gon) shownDone(); // B240f: "Đã xong" for a moment, then back to where the task was opened from
      else { setDoneOpen(false); setPhotos([]); setNote(''); }
    } catch (e: any) {
      const st = errorStatus(e);
      setDoneError(e?.response?.data?.error || (st ? `Không báo xong được (máy chủ trả ${st}).` : 'Không có mạng. Báo xong kèm ảnh cần mạng; thử lại khi có sóng.'));
    } finally { setSending(false); }
  };
  useEffect(() => {
    if (!autoAt) return;
    const t = setTimeout(() => { setAutoAt(null); void submitDone(); }, 5000);
    return () => clearTimeout(t);
  }, [autoAt]);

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
      return true;
    } catch (e) {
      setFailure({ title: 'Không thể cập nhật trạng thái', retry: () => handleUpdateTaskStatus(newStatus) });
      return false;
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
          {Number.isFinite(point.latitude) && Number.isFinite(point.longitude) ? (
            <Button title="Chỉ đường" variant="ghost" size="sm" icon={<Navigation size={16} color={theme.colors.navy} />} style={styles.pointBtn}
              onPress={() => { Linking.openURL(directionsUrl(point.latitude, point.longitude)).catch(() => {}); }} accessibilityLabel={`Chỉ đường tới ${point.name}`} />
          ) : null}
          {!isCompleted && (
            <Button
              title="Đánh dấu đã đến"
              variant="secondary"
              size="sm"
              icon={<MapPin size={16} color={KIEU_D ? theme.colors.ink : theme.colors.navy} />}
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
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="TaskDetail" title="Chi tiết công việc" subtitle={UI_GON ? undefined : task.name} onBack={() => navigation.goBack()} />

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
          <Text style={styles.meta}>{UI_GON && !points.length ? '' : `${done}/${points.length} điểm hẹn · `}Tạo {formatVnDate(task.createdAt)}{task.createdByName ? ` · ${task.createdByName} giao` : ''}</Text>
          {task.dueAt || task.requirePhoto ? (
            <View style={[styles.chipRow, { marginTop: theme.spacing.sm }]}>
              {task.dueAt ? <Chip label={dueLabel({ status: task.status, dueAt: task.dueAt })} tone={isOverdue({ status: task.status, dueAt: task.dueAt }) ? 'danger' : 'warn'} /> : null}
              {task.requirePhoto ? <Chip label="Cần ảnh khi xong" tone="info" /> : null}
            </View>
          ) : null}

          {/* B270 kiểu D: the task's next step is the screen's one pearl button (only one of the three shows at a time) */}
          {gon && task.status !== 'COMPLETED' && (
            <Button title={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong việc'} size="lg" pearl={KIEU_D && (task.requirePhoto ? Camera : Check)} icon={task.requirePhoto ? <Camera size={20} color={theme.colors.onNavy} /> : <Check size={18} color={theme.colors.onNavy} />}
              onPress={finishNow} accessibilityLabel="Báo xong việc" style={styles.mainBtn} />
          )}
          {!gon && task.status === 'PENDING' && (
            <Button
              title="Bắt đầu làm"
              size="lg"
              pearl={KIEU_D && Play} icon={<Play size={18} color={theme.colors.onNavy} />}
              onPress={() => { void handleUpdateTaskStatus('IN_PROGRESS'); }}
              accessibilityLabel="Bắt đầu làm nhiệm vụ"
              style={styles.mainBtn}
            />
          )}
          {!gon && task.status === 'IN_PROGRESS' && (
            <Button
              title="Hoàn thành việc"
              size="lg"
              pearl={KIEU_D && Check} icon={<Check size={18} color={theme.colors.onNavy} />}
              onPress={() => { setDoneError(null); setDoneOpen(true); }}
              accessibilityLabel="Hoàn thành nhiệm vụ"
              style={styles.mainBtn}
            />
          )}
          {task.status === 'COMPLETED' && <Text style={styles.meta}>Nhiệm vụ đã hoàn thành{task.completedAt ? ` lúc ${formatVnTime(task.completedAt)}` : ''}{task.photoCount ? ` · ${task.photoCount} ảnh` : ''}.{UI_GON ? '' : ' Không có thao tác lùi trạng thái.'}</Text>}
          {task.status === 'COMPLETED' && task.completionNote ? <Text style={styles.taskDesc}>"{task.completionNote}"</Text> : null}
          {!UI_GON && <Text style={styles.note}>Chỉ người được giao mới cập nhật được. Thao tác lưu trên máy trước rồi gửi ngay; mất mạng thì vào hàng đợi.</Text>}
        </Card>

        {UI_GON && !points.length ? null : <Text style={styles.sectionTitle} accessibilityRole="header">Các điểm cần đến ({points.length})</Text>}
        {UI_GON && !points.length ? null : points.length === 0 ? (
          <StateView kind="empty" title="Nhiệm vụ này không có điểm cần đến" message="Vẫn bắt đầu và hoàn thành được như bình thường." />
        ) : (
          <Card>{points.map(renderPoint)}</Card>
        )}
      </ScrollView>

      <Sheet visible={doneOpen} onClose={closeDone} title="Báo xong việc">
        <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: theme.spacing.s3, paddingBottom: theme.spacing.md }} keyboardShouldPersistTaps="handled">
          {doneOk ? <View style={styles.doneOk}><AnimatedCheck size={64} /><Text style={styles.doneOkText} accessibilityRole="alert">Đã xong</Text></View> : <>
          {!gon && <Text style={styles.taskDesc}>{task.requirePhoto ? 'Người giao cần ít nhất 1 ảnh.' : 'Ảnh và ghi chú không bắt buộc.'} Tối đa {TASK_PHOTO_MAX} ảnh.</Text>}
          <View style={styles.photos}>
            {photos.map((p, i) => (
              <View key={p.uri}>
                <Image source={{ uri: p.uri }} style={styles.photo} accessibilityLabel={`Ảnh ${i + 1}`} />
                {/* vòng 2: no removing during the 5 s wait (the send already holds this photo); "Chụp lại" replaces it */}
                {!(gon && autoAt) ? <TouchableOpacity onPress={() => setPhotos(prev => prev.filter(x => x.uri !== p.uri))} style={styles.photoX} hitSlop={KIEU_D ? 8 : undefined} accessibilityRole="button" accessibilityLabel={`Bỏ ảnh ${i + 1}`}>
                  <X size={16} color={theme.colors.onNavy} />
                </TouchableOpacity> : null}
              </View>
            ))}
            {photos.length < TASK_PHOTO_MAX && !(gon && autoAt) ? (
              <TouchableOpacity onPress={gon ? () => void shoot() : takePhoto} style={[styles.photo, styles.photoAdd]} accessibilityRole="button" accessibilityLabel="Chụp ảnh báo xong">
                <Camera size={24} color={theme.colors.navy} /><Text style={styles.meta}>Chụp ảnh</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {!gon && <Field style={styles.noteInput} value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Ghi chú cho người giao (không bắt buộc)" placeholderTextColor={theme.colors.inkSubtle} accessibilityLabel="Ghi chú khi báo xong" />}
          {doneError ? <Text style={styles.error} accessibilityRole="alert">{doneError}</Text> : null}
          {gon && autoAt ? <>
            <Text style={styles.taskDesc} accessibilityRole="alert">Tự gửi sau 5 giây.</Text>
            <Button title={task.requirePhoto ? 'Chụp lại' : 'Hủy'} variant="secondary" size="lg" onPress={task.requirePhoto ? () => void shoot() : closeDone} />
          </> : <Button title="Báo xong" size="lg" pearl={KIEU_D && Check} icon={<Check size={18} color={theme.colors.onNavy} />} onPress={submitDone} loading={sending} accessibilityLabel="Gửi báo xong" />}
          {!UI_GON && <Text style={styles.note}>Không ảnh, không ghi chú: lưu trên máy và gửi khi có mạng. Có ảnh hoặc ghi chú: cần mạng để gửi.</Text>}
          </>}
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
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
  // D: a round mark, the white ground showing through the mist tile
  mark: KIEU_D ? { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: c.canvas, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' }
    : { width: 28, height: 28, borderRadius: 10, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: c.successText, borderColor: c.successText },
  markText: { ...theme.typography.caption, color: c.inkMuted },
  timelineLine: { flex: 1, width: 2, backgroundColor: c.line, marginVertical: theme.spacing.xs },
  pointContent: { flex: 1, paddingBottom: theme.spacing.md, paddingLeft: theme.spacing.sm, gap: theme.spacing.xs },
  pointName: { ...theme.typography.bodyStrong, color: c.ink },
  pointCoords: { ...theme.typography.mono, color: c.inkMuted },
  pointBtn: { alignSelf: 'flex-start', marginTop: theme.spacing.xs },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  photo: { width: 96, height: 96, borderRadius: theme.radius.control, backgroundColor: c.surfaceSunken },
  // D: the "take a photo" tile is a mist tile like the cards (no dashed edge)
  photoAdd: KIEU_D ? { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: c.surface } : { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderControl },
  photoX: { position: 'absolute', top: 4, right: 4, width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, backgroundColor: c.navy, alignItems: 'center', justifyContent: 'center' },
  noteInput: { ...theme.typography.body, color: c.ink, minHeight: 84, textAlignVertical: 'top', borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3, backgroundColor: c.surface },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  doneOk: { alignItems: 'center', gap: theme.spacing.s3, paddingVertical: theme.spacing.lg },
  doneOkText: { ...theme.typography.bodyStrong, fontSize: 21, lineHeight: 28, color: c.successText },
});
