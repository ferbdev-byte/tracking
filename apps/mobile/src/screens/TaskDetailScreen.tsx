import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Image, TouchableOpacity, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, MapPin, Play, Camera, X, Navigation } from 'lucide-react-native';
import { directionsUrl } from '../utils/leafletHtml';
import { theme } from '../theme';
import { gonOn, UI_GON } from '../navigation/uiGon';
import { AnimatedCheck, Button, Chip, ScreenHeader, StateView, Sheet, errorStatus } from '../components/ui';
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

// the field being typed in wears the action colour, 2 px; the state ends with the field
function Field(p: React.ComponentProps<typeof TextInput>) {
  const [on, setOn] = useState(false);
  return <TextInput {...p} style={[p.style, on && styles.inputOn]} onFocus={() => setOn(true)} onBlur={() => setOn(false)} />;
}

export default function TaskDetailScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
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
  // the 5 s wait as one big numeral, readable in the sun (a screen reader hears the sentence beside it, once)
  const [secs, setSecs] = useState(5);
  useEffect(() => {
    if (!autoAt) return;
    setSecs(5);
    const t = setInterval(() => setSecs(s => Math.max(1, s - 1)), 1000);
    return () => clearInterval(t);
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
  const isDone = task.status === 'COMPLETED';
  const late = !!task.dueAt && isOverdue({ status: task.status, dueAt: task.dueAt });
  const next = points.find(p => p.status !== 'COMPLETED'); // the point the worker is heading to

  // The screen's one main action rides the bottom edge, in reach of a thumb (only one of the three shows at a time).
  const mainAction = isDone ? null
    : gon ? (
      <Button title={task.requirePhoto ? 'Chụp ảnh xong việc' : 'Xong việc'} size="lg" style={styles.bigBtn}
        icon={task.requirePhoto ? <Camera size={22} color={theme.colors.onNavy} /> : <Check size={22} color={theme.colors.onNavy} />}
        onPress={finishNow} accessibilityLabel="Báo xong việc" />
    ) : task.status === 'PENDING' ? (
      <Button title="Bắt đầu làm" size="lg" style={styles.bigBtn} icon={<Play size={22} color={theme.colors.onNavy} />}
        onPress={() => { void handleUpdateTaskStatus('IN_PROGRESS'); }} accessibilityLabel="Bắt đầu làm nhiệm vụ" />
    ) : task.status === 'IN_PROGRESS' ? (
      <Button title="Hoàn thành việc" size="lg" style={styles.bigBtn} icon={<Check size={22} color={theme.colors.onNavy} />}
        onPress={() => { setDoneError(null); setDoneOpen(true); }} accessibilityLabel="Hoàn thành nhiệm vụ" />
    ) : null;

  // The route is the spine of the screen: one mark per point; the next one stands on its own plate with the big button,
  // a reached one folds to a quiet line.
  const renderPoint = (point: TaskPoint, index: number) => {
    const isCompleted = point.status === 'COMPLETED';
    const isQueued = pending.some(u => u.type === 'POINT' && u.targetId === point.id);
    const isNext = point.id === next?.id;
    return (
      <View key={point.id} style={styles.pointRow}>
        <View style={styles.spine}>
          <View style={[styles.mark, isNext && styles.markNext, isCompleted && styles.markDone]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {isCompleted ? <Check size={18} color={theme.colors.onNavy} strokeWidth={2.4} /> : <Text style={[styles.markText, isNext && styles.markTextNext]}>{index + 1}</Text>}
          </View>
          {index < points.length - 1 && <View style={[styles.spineLine, isCompleted && styles.spineLineDone]} />}
        </View>
        <View style={[styles.pointBody, isNext && styles.pointNext]}>
          <Text style={isCompleted ? styles.pointNameDone : styles.pointName}>{point.name}</Text>
          <Text style={styles.pointCoords}>{coord(point.latitude)}, {coord(point.longitude)}</Text>
          {isCompleted || isQueued ? (
            <View style={styles.chipRow}>
              {isCompleted ? <Chip label="Đã đến" tone="ok" /> : null}
              {isQueued ? <Chip label="Chờ đồng bộ" tone="warn" /> : null}
            </View>
          ) : null}
          {!isCompleted && (
            <Button
              title="Đánh dấu đã đến"
              variant="secondary"
              size={isNext ? 'lg' : 'md'}
              icon={<MapPin size={20} color={theme.colors.ink} />}
              onPress={() => handleUpdatePointStatus(point.id, 'COMPLETED')}
              accessibilityLabel={`Đánh dấu đã đến điểm ${point.name}`}
            />
          )}
          {Number.isFinite(point.latitude) && Number.isFinite(point.longitude) ? (
            <Button title="Chỉ đường" variant="ghost" size={isCompleted ? 'sm' : 'md'} icon={<Navigation size={18} color={theme.colors.navy} />} style={isCompleted ? styles.guideQuiet : undefined}
              onPress={() => { Linking.openURL(directionsUrl(point.latitude, point.longitude)).catch(() => {}); }} accessibilityLabel={`Chỉ đường tới ${point.name}`} />
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="TaskDetail" title="Chi tiết công việc" subtitle={UI_GON ? undefined : task.name} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: (mainAction ? 124 : 32) + insets.bottom }]} showsVerticalScrollIndicator={false}>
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

        {/* What a worker needs first: by when, then what. The due time is the biggest line on the screen; no card around it. */}
        <View style={styles.hero}>
          <View style={styles.chipRow}>
            <Chip label={st.label} tone={st.tone} />
            {taskPending ? <Chip label="Chờ đồng bộ" tone="warn" /> : null}
            {task.requirePhoto ? <Chip label="Cần ảnh khi xong" tone="info" /> : null}
          </View>
          {task.dueAt ? (
            <Text style={[styles.due, late && styles.dueLate, isDone && styles.dueQuiet]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{dueLabel({ status: task.status, dueAt: task.dueAt })}</Text>
          ) : null}
          <Text style={styles.taskName} accessibilityRole="header">{task.name}</Text>
          {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
          <Text style={styles.meta}>{UI_GON && !points.length ? '' : `${done}/${points.length} điểm hẹn · `}Tạo {formatVnDate(task.createdAt)}{task.createdByName ? ` · ${task.createdByName} giao` : ''}</Text>
          {isDone ? (
            <View style={styles.doneBand}>
              <View style={styles.doneMark} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Check size={24} color={theme.colors.onNavy} strokeWidth={2.6} /></View>
              <View style={styles.doneWords}>
                <Text style={styles.doneText}>Nhiệm vụ đã hoàn thành{task.completedAt ? ` lúc ${formatVnTime(task.completedAt)}` : ''}{task.photoCount ? ` · ${task.photoCount} ảnh` : ''}.{UI_GON ? '' : ' Không có thao tác lùi trạng thái.'}</Text>
                {task.completionNote ? <Text style={styles.taskDesc}>"{task.completionNote}"</Text> : null}
              </View>
            </View>
          ) : null}
          {!UI_GON && <Text style={styles.note}>Chỉ người được giao mới cập nhật được. Thao tác lưu trên máy trước rồi gửi ngay; mất mạng thì vào hàng đợi.</Text>}
        </View>

        {UI_GON && !points.length ? null : <Text style={styles.sectionTitle} accessibilityRole="header">Các điểm cần đến ({points.length})</Text>}
        {UI_GON && !points.length ? null : points.length === 0 ? (
          <StateView kind="empty" title="Nhiệm vụ này không có điểm cần đến" message="Vẫn bắt đầu và hoàn thành được như bình thường." />
        ) : (
          <View>{points.map(renderPoint)}</View>
        )}
      </ScrollView>

      {mainAction ? <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, theme.spacing.s3) }]}>{mainAction}</View> : null}

      <Sheet visible={doneOpen} onClose={closeDone} title="Báo xong việc">
        <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={styles.doneBody} keyboardShouldPersistTaps="handled">
          {doneOk ? <View style={styles.doneOk}><AnimatedCheck size={96} /><Text style={styles.doneOkText} accessibilityRole="alert">Đã xong</Text></View> : <>
          {!gon && <Text style={styles.taskDesc}>{task.requirePhoto ? 'Người giao cần ít nhất 1 ảnh.' : 'Ảnh và ghi chú không bắt buộc.'} Tối đa {TASK_PHOTO_MAX} ảnh.</Text>}
          {/* big slots across the sheet: one photo fills the width, so what was shot can be checked in the sun */}
          <View style={styles.photos}>
            {photos.map((p, i) => (
              <View key={p.uri} style={styles.photoSlot}>
                <Image source={{ uri: p.uri }} style={styles.photo} accessibilityLabel={`Ảnh ${i + 1}`} />
                {/* vòng 2: no removing during the 5 s wait (the send already holds this photo); "Chụp lại" replaces it */}
                {!(gon && autoAt) ? <TouchableOpacity onPress={() => setPhotos(prev => prev.filter(x => x.uri !== p.uri))} style={styles.photoX} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Bỏ ảnh ${i + 1}`}>
                  <X size={20} color={theme.colors.onNavy} />
                </TouchableOpacity> : null}
              </View>
            ))}
            {photos.length < TASK_PHOTO_MAX && !(gon && autoAt) ? (
              <TouchableOpacity onPress={gon ? () => void shoot() : takePhoto} style={[styles.photoSlot, styles.photoAdd]} accessibilityRole="button" accessibilityLabel="Chụp ảnh báo xong">
                <Camera size={32} color={theme.colors.navy} /><Text style={styles.photoAddText}>Chụp ảnh</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {!gon && <Field style={styles.noteInput} value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Ghi chú cho người giao (không bắt buộc)" placeholderTextColor={theme.colors.inkSubtle} accessibilityLabel="Ghi chú khi báo xong" />}
          {doneError ? <Text style={styles.error} accessibilityRole="alert">{doneError}</Text> : null}
          {gon && autoAt ? <>
            <View style={styles.countRow}>
              <View style={styles.countPlate} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={styles.countNum}>{secs}</Text></View>
              <Text style={styles.countText} accessibilityRole="alert">Tự gửi sau 5 giây.</Text>
            </View>
            <Button title={task.requirePhoto ? 'Chụp lại' : 'Hủy'} variant="secondary" size="lg" style={styles.bigBtn} onPress={task.requirePhoto ? () => void shoot() : closeDone} />
          </> : <Button title="Báo xong" size="lg" style={styles.bigBtn} icon={<Check size={22} color={theme.colors.onNavy} />} onPress={submitDone} loading={sending} accessibilityLabel="Gửi báo xong" />}
          {!UI_GON && <Text style={styles.note}>Không ảnh, không ghi chú: lưu trên máy và gửi khi có mạng. Có ảnh hoặc ghi chú: cần mạng để gửi.</Text>}
          </>}
        </ScrollView>
      </Sheet>
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  scrollContent: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, gap: theme.spacing.md },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  hero: { gap: theme.spacing.sm, paddingTop: theme.spacing.sm },
  due: { ...theme.typography.pageTitle, color: c.ink },
  dueLate: { color: c.dangerText },
  dueQuiet: { ...theme.typography.bodyStrong, color: c.inkMuted },
  taskName: { ...theme.typography.h1, color: c.ink },
  taskDesc: { ...theme.typography.body, color: c.inkMuted },
  meta: { ...theme.typography.caption, color: c.inkMuted },
  note: { ...theme.typography.caption, color: c.inkSubtle },
  doneBand: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, padding: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.successTint },
  doneMark: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.successText, alignItems: 'center', justifyContent: 'center' },
  doneWords: { flex: 1, gap: theme.spacing.xs },
  doneText: { ...theme.typography.bodyStrong, color: c.successText },
  sectionTitle: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  pointRow: { flexDirection: 'row' },
  spine: { width: 44, alignItems: 'center' },
  mark: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.surfaceSunken, alignItems: 'center', justifyContent: 'center' },
  markNext: { backgroundColor: c.navy },
  markDone: { backgroundColor: c.successText },
  markText: { ...theme.typography.bodyStrong, color: c.inkMuted },
  markTextNext: { color: c.onNavy },
  spineLine: { flex: 1, width: 3, borderRadius: 2, backgroundColor: c.line, marginVertical: theme.spacing.xs },
  spineLineDone: { backgroundColor: c.successText },
  pointBody: { flex: 1, paddingLeft: theme.spacing.sm, paddingBottom: theme.spacing.lg, gap: theme.spacing.sm },
  pointNext: { padding: theme.spacing.md, marginLeft: theme.spacing.xs, marginBottom: theme.spacing.md, borderRadius: theme.radius.card, backgroundColor: c.surface },
  pointName: { ...theme.typography.h3, color: c.ink },
  pointNameDone: { ...theme.typography.bodyStrong, color: c.inkMuted },
  pointCoords: { ...theme.typography.mono, color: c.inkMuted },
  guideQuiet: { alignSelf: 'flex-start' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.s3, backgroundColor: c.canvas, borderTopWidth: 1, borderTopColor: c.line },
  bigBtn: { minHeight: 64 },
  doneBody: { gap: theme.spacing.md, paddingBottom: theme.spacing.md },
  photos: { flexDirection: 'row', gap: theme.spacing.sm, height: 168 },
  photoSlot: { flex: 1, borderRadius: theme.radius.control, overflow: 'hidden', backgroundColor: c.surfaceSunken },
  photo: { width: '100%', height: '100%' },
  photoAdd: { alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs, backgroundColor: c.surface, borderWidth: 2, borderStyle: 'dashed', borderColor: c.borderControl },
  photoAddText: { ...theme.typography.bodyStrong, color: c.navy },
  photoX: { position: 'absolute', top: 6, right: 6, width: 40, height: 40, borderRadius: 20, backgroundColor: c.navy, alignItems: 'center', justifyContent: 'center' },
  noteInput: { ...theme.typography.body, color: c.ink, minHeight: 84, textAlignVertical: 'top', borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, padding: theme.spacing.s3, backgroundColor: c.surface },
  inputOn: { borderColor: c.navy, borderWidth: 2 },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  countPlate: { width: 88, height: 88, borderRadius: 44, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  countNum: { ...theme.typography.display, color: c.navy },
  countText: { ...theme.typography.bodyLg, color: c.ink, flex: 1 },
  doneOk: { alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.xxl },
  doneOkText: { ...theme.typography.pageTitle, color: c.successText },
});
