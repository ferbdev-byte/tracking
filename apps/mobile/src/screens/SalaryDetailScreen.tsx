import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Image, Linking, Modal, TouchableOpacity, ActivityIndicator, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { ExternalLink, FileImage, FileText, Maximize2, ShieldCheck, X } from 'lucide-react-native';
import {
  getMySalarySlipDetail,
  getMySalarySlips,
  markNotificationRead,
  rememberSeenSlip,
  formatVND,
  periodLine,
  salaryFileKind,
  SalaryFileKind,
  SalaryItem,
  SalarySlipDetail,
  LAST_SEEN_SALARY_SLIP_KEY,
} from '../api/payroll';
import { Button, Card, Chip, ScreenHeader, StateView, errorStatus } from '../components/ui';
import { theme, UI_KIEU } from '../theme';
import { isReduceMotionEnabled } from '../theme/motion';
import { hapticFeedback } from '../utils/haptics';
import { Kv, PayBlock, PayIconButton, StatusChip, fmtDate, isOffline, payErrorState } from './PayrollListScreen';
import { T } from '../components/look/bloom';
import { bloomLook as B } from '../theme/bloom';
import { UI_HUONG } from '../theme/uiHuong';

const c = theme.colors;
const KIEU_D = UI_KIEU === 'd'; // kiểu D · Vòng Ngọc (B270)
const BLOOM = KIEU_D && UI_HUONG === 'h';
/** Words and icons on the full-screen viewer's dark ground (D: the forest band's white, the same in the light and in the dark). */
const VIEWER_ON = KIEU_D ? theme.hero.ink : c.onNavy;
/** The viewer's toolbar buttons (D: ui/Button's side button for the forest band). */
const VIEWER_BTN = KIEU_D ? 'onDark' as const : 'secondary' as const;
/** The server signs file links for 600 s (MP-076); renew a little before that. */
export const LINK_TTL_MS = 9 * 60 * 1000;

// MP-069 viewer zoom: buttons step through these; pinch is continuous within [1, 4].
export const ZOOM_STEPS = [1, 1.5, 2, 3, 4];
export const clampZoom = (z: number) => Math.min(ZOOM_STEPS[ZOOM_STEPS.length - 1], Math.max(ZOOM_STEPS[0], z));
export function stepZoom(z: number, dir: 1 | -1): number {
  const next = dir > 0 ? ZOOM_STEPS.find(s => s > z + 0.01) : [...ZOOM_STEPS].reverse().find(s => s < z - 0.01);
  return next ?? clampZoom(z);
}

export function openFileLabel(kind: SalaryFileKind): string {
  return kind === 'pdf' ? 'Mở tệp phiếu lương gốc (PDF) bằng ứng dụng ngoài' : 'Mở ảnh phiếu lương gốc bằng ứng dụng ngoài';
}

/** Items by group and totals; the server's totals and net always win (MP-064). */
export function salaryBreakdown(slip: SalarySlipDetail) {
  const items = slip.items || [];
  const of = (group: SalaryItem['group']) => items.filter(item => item.group === group);
  const sum = (list: SalaryItem[]) => list.reduce((acc, item) => acc + (item.amount || 0), 0);
  const income = of('INCOME');
  const other = of('OTHER');
  const deduction = of('DEDUCTION');
  const totalIncome = slip.totalIncome ?? sum(income);
  const totalOther = slip.totalOther ?? sum(other);
  const totalDeduction = slip.totalDeduction ?? sum(deduction);
  return { income, other, deduction, hasItems: items.length > 0, totalIncome, totalOther, totalDeduction, net: slip.netSalary ?? totalIncome + totalOther - totalDeduction };
}

function initials(name?: string) {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'NV';
  return ((words[0][0] || '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

function ItemRow({ item, deduction }: { item: SalaryItem; deduction?: boolean }) {
  return (
    <View style={styles.itemRow}>
      <View style={styles.itemText}>
        <Text style={styles.text} numberOfLines={2}>{item.name}</Text>
        {item.note ? <Text style={styles.caption} numberOfLines={2}>{item.note}</Text> : null}
      </View>
      <Text style={[styles.money, deduction && { color: c.dangerText }]}>{deduction ? `-${formatVND(item.amount)}` : formatVND(item.amount)}</Text>
    </View>
  );
}

function SumRow({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  return (
    <View style={styles.sumRow}>
      <Text style={strong ? styles.strong : styles.text}>{label}</Text>
      <Text style={[strong ? styles.moneyStrong : styles.money, danger && { color: c.dangerText }]}>{value}</Text>
    </View>
  );
}

export interface SalaryDetailBodyProps {
  slip: SalarySlipDetail;
  linkBroken?: boolean;
  renewing?: boolean;
  showImage?: boolean;
  imageLoading?: boolean;
  onOpenFile: () => void;
  onRenewLink: () => void;
  onToggleImage: () => void;
  onZoom: () => void;
  onImageLoad?: (loading: boolean) => void;
  onImageError?: () => void;
}

/** Body of a loaded salary slip. Internal pay corrections are never part of the employee payload (MP-080). */
export function SalaryDetailBody({ slip, linkBroken, renewing, showImage, imageLoading, onOpenFile, onRenewLink, onToggleImage, onZoom, onImageLoad, onImageError }: SalaryDetailBodyProps) {
  const b = salaryBreakdown(slip);
  const kind = salaryFileKind(slip);
  const url = slip.salaryFileUrl || '';
  const linkOk = !!url && !linkBroken;
  const avatar = slip.user?.avatarUrl && /^https?:\/\//.test(slip.user.avatarUrl) ? slip.user.avatarUrl : null;
  const extra = [
    slip.remainingAdvance ? { label: 'Tạm ứng còn lại', value: formatVND(slip.remainingAdvance) } : null,
    slip.leaveDays || slip.leaveHours ? { label: 'Nghỉ trong kỳ', value: `${slip.leaveDays ?? 0} ngày (${slip.leaveHours ?? 0} giờ)` } : null,
    slip.overtimeHours ? { label: 'Tăng ca', value: `${slip.overtimeHours} giờ` } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <View style={styles.stack}>
      {/* MP-054…057, MP-079 (Chức vụ, ảnh/chữ cái đầu) */}
      <Card style={BLOOM ? styles.hLead : undefined} padding={BLOOM ? 'xl' : undefined}>
        <View style={styles.cardBody}>
          <View style={[styles.head, BLOOM && styles.hHead]}>
            <View style={[styles.headText, BLOOM && styles.hHeadText]}>
              <Text style={[styles.strong, BLOOM && styles.hTitle]} numberOfLines={KIEU_D ? 2 : 1}>Phiếu lương tháng {slip.month}/{slip.year}</Text>
              <Text style={[styles.caption, BLOOM && styles.hMute]} numberOfLines={1}>{periodLine(slip.periodName)}</Text>
            </View>
            <StatusChip isNew={false} />
          </View>
          <View>
            <Text style={[styles.caption, BLOOM && styles.hMute]}>Thực lĩnh</Text>
            <Text style={styles.net} numberOfLines={1} adjustsFontSizeToFit>{formatVND(b.net)}</Text>
          </View>
          <View style={styles.userRow}>
            {avatar ? (
              <Image source={{ uri: avatar }} style={styles.avatar} accessibilityIgnoresInvertColors />
            ) : (
              <View style={styles.avatar} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><Text style={styles.avatarText}>{initials(slip.user?.fullName)}</Text></View>
            )}
            <View style={styles.headText}>
              <Text style={[styles.strong, BLOOM && styles.hOn]}>{slip.user?.fullName || 'Nhân viên'}</Text>
              {slip.user?.employeeCode || slip.user?.department ? (
                <Text style={[styles.caption, BLOOM && styles.hMute]}>
                  {slip.user?.employeeCode ? `Mã NV: ${slip.user.employeeCode}` : ''}
                  {slip.user?.department ? `${slip.user?.employeeCode ? ' • ' : ''}${slip.user.department}` : ''}
                </Text>
              ) : null}
              {slip.user?.position ? <Text style={[styles.caption, BLOOM && styles.hMute]}>Chức vụ: {slip.user.position}</Text> : null}
            </View>
          </View>
          {slip.salaryPublishedAt ? <Text style={[styles.caption, BLOOM && styles.hMute]}>Phát hành: {fmtDate(slip.salaryPublishedAt)}</Text> : null}
        </View>
      </Card>

      {/* MP-058…064 */}
      <PayBlock title="Chi tiết các khoản lương">
        {slip.standardWorkDays != null || slip.actualWorkDays != null ? (
          <View style={styles.grid}>
            <Kv label="Công chuẩn" value={slip.standardWorkDays != null ? `${slip.standardWorkDays} công` : '-'} />
            <Kv label="Công thực tế" value={slip.actualWorkDays != null ? `${slip.actualWorkDays} công` : '-'} tone="ok" />
          </View>
        ) : null}
        {!b.hasItems ? (
          <Text style={styles.emptyItems}>Phiếu lương chi tiết đang được kế toán cập nhật</Text>
        ) : (
          <>
            {([['Các khoản thu nhập', b.income, false], ['Các khoản khác', b.other, false], ['Các khoản khấu trừ', b.deduction, true]] as const).map(([title, list, deduction]) =>
              list.length ? (
                <View key={title} style={styles.group}>
                  <Text style={styles.overline} accessibilityRole="header">{title}</Text>
                  {list.map(item => <ItemRow key={item.id} item={item} deduction={deduction} />)}
                </View>
              ) : null
            )}
            <View style={styles.summary}>
              <SumRow label="Tổng thu nhập" value={formatVND(b.totalIncome)} />
              {b.totalOther > 0 ? <SumRow label="Tổng khoản khác" value={formatVND(b.totalOther)} /> : null}
              {b.totalDeduction > 0 ? <SumRow label="Tổng khấu trừ" value={`-${formatVND(b.totalDeduction)}`} danger /> : null}
              <SumRow label="Thực lĩnh" value={formatVND(b.net)} strong />
            </View>
          </>
        )}
      </PayBlock>

      {/* MP-078/079: fields the API already returns for the employee's own slip */}
      {extra.length || slip.note ? (
        <PayBlock title="Thông tin thêm từ phiếu">
          {extra.map(row => <SumRow key={row.label} label={row.label} value={row.value} />)}
          {slip.note ? <Text style={styles.text}>Ghi chú kế toán: {slip.note}</Text> : null}
        </PayBlock>
      ) : null}

      {/* MP-065…069, MP-076 */}
      {kind !== 'none' ? (
        <Card style={BLOOM ? styles.hCard : undefined} padding={BLOOM ? 'xl' : undefined}>
          <View style={styles.cardBody}>
            <View style={styles.head}>
              {kind === 'pdf' ? <FileText size={20} color={c.navy} /> : <FileImage size={20} color={c.navy} />}
              <View style={styles.headText}>
                <Text style={styles.strong}>Phiếu lương bản gốc</Text>
                <Text style={styles.caption}>{kind === 'pdf' ? 'Tài liệu PDF chính thức từ kế toán' : 'Bản chụp phiếu lương đã ký duyệt'}</Text>
              </View>
              <Chip label={kind === 'pdf' ? 'PDF' : KIEU_D ? 'Ảnh' : 'ẢNH'} tone={kind === 'pdf' ? 'info' : 'mute'} />
            </View>
            {!linkOk ? (
              <View style={styles.linkWarn} accessibilityRole="alert">
                <Text style={styles.warnText}>Liên kết tệp đã hết hạn hoặc chưa lấy được (liên kết chỉ có hiệu lực 10 phút). Lấy liên kết mới để mở tệp.</Text>
                <Button title="Lấy liên kết mới" variant="secondary" size="sm" loading={renewing} onPress={onRenewLink} accessibilityLabel="Lấy liên kết mới cho tệp phiếu lương" />
              </View>
            ) : kind === 'pdf' ? (
              <>
                {/* D: the slip is a screen to read, so opening the file is the tonal pill, like Xem file ảnh beside it */}
                <Button title="Xem file PDF" variant={KIEU_D ? 'secondary' : 'primary'} icon={<ExternalLink size={16} color={KIEU_D ? c.ink : c.onNavy} />} onPress={onOpenFile} accessibilityLabel={openFileLabel('pdf')} />
                <Text style={styles.caption}>Tài liệu sẽ được mở trong ứng dụng xem PDF hoặc trình duyệt trên máy. Phóng to bằng trình xem của máy (Android và iOS).</Text>
              </>
            ) : (
              <>
                <View style={styles.row}>
                  <TouchableOpacity
                    onPress={onToggleImage}
                    style={styles.toggle}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: !!showImage }}
                    aria-expanded={!!showImage}
                  >
                    <Text style={styles.toggleText}>{showImage ? 'Thu gọn ảnh' : 'Xem file ảnh'}</Text>
                  </TouchableOpacity>
                  <Button title="Mở ảnh gốc" variant="ghost" size="sm" icon={<ExternalLink size={14} color={c.navy} />} onPress={onOpenFile} accessibilityLabel={openFileLabel('image')} />
                </View>
                {showImage ? (
                  <View style={styles.preview}>
                    <TouchableOpacity onPress={onZoom} accessibilityRole="imagebutton" accessibilityLabel={`Ảnh phiếu lương tháng ${slip.month}/${slip.year}, chạm để phóng to`}>
                      <Image
                        source={{ uri: url }}
                        style={styles.previewImage}
                        resizeMode="contain"
                        onLoadStart={() => onImageLoad?.(true)}
                        onLoadEnd={() => onImageLoad?.(false)}
                        onError={onImageError}
                      />
                      {imageLoading ? <ActivityIndicator style={styles.previewSpinner} color={c.navy} /> : null}
                    </TouchableOpacity>
                    <Button title="Phóng to" variant="secondary" size="sm" icon={<Maximize2 size={14} color={c.ink} />} onPress={onZoom} accessibilityLabel="Phóng to ảnh phiếu lương toàn màn hình" />
                    <Text style={styles.caption}>Chạm "Phóng to" để xem toàn màn hình; dùng 2 ngón tay hoặc nút +/− để thu phóng — chạy được trên cả Android và iOS.</Text>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </Card>
      ) : (
        <Text style={styles.caption}>Phiếu điện tử — kế toán không đính kèm tệp gốc, nên không có nút mở tệp.</Text>
      )}

      {/* MP-070 */}
      <Card variant="subtle" style={BLOOM ? styles.hCard : undefined} padding={BLOOM ? 'xl' : undefined}>
        <View style={styles.cardBody}>
          <View style={styles.row}>
            <ShieldCheck size={16} color={c.successText} />
            <Text style={styles.strong}>Thông tin bảo mật</Text>
          </View>
          <Text style={styles.caption}>Phiếu lương là tài liệu bảo mật riêng cho từng nhân viên. Vui lòng không chia sẻ thông tin thu nhập cho người khác để đảm bảo tính an toàn dữ liệu.</Text>
        </View>
      </Card>
    </View>
  );
}

/** MP-069: full-screen viewer. Pinch, drag and double-tap via gesture-handler (Android + iOS), plus −/Vừa màn hình/+ buttons. */
function ImageViewer({ uri, title, visible, onClose, onOpenOriginal, onError }: { uri: string; title: string; visible: boolean; onClose: () => void; onOpenOriginal: () => void; onError: () => void }) {
  const { width, height } = useWindowDimensions();
  const stageHeight = Math.max(240, height - 240);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const current = useRef(view);
  current.current = view;
  const pinchFrom = useRef(view);
  const panFrom = useRef(view);
  useEffect(() => { if (visible) setView({ zoom: 1, x: 0, y: 0 }); }, [visible]);

  const apply = (zoom: number, x: number, y: number) => {
    const z = clampZoom(zoom);
    const mx = (width * (z - 1)) / 2;
    const my = (stageHeight * (z - 1)) / 2;
    setView({ zoom: z, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) });
  };
  const pinch = Gesture.Pinch().runOnJS(true)
    .onStart(() => { pinchFrom.current = current.current; })
    .onUpdate(e => apply(pinchFrom.current.zoom * e.scale, current.current.x, current.current.y));
  const pan = Gesture.Pan().runOnJS(true).maxPointers(1)
    .onStart(() => { panFrom.current = current.current; })
    .onUpdate(e => { if (current.current.zoom > 1) apply(current.current.zoom, panFrom.current.x + e.translationX, panFrom.current.y + e.translationY); });
  const doubleTap = Gesture.Tap().numberOfTaps(2).runOnJS(true)
    .onEnd(() => apply(current.current.zoom > 1 ? 1 : 2, 0, 0));
  const pct = `${Math.round(view.zoom * 100)}%`;

  return (
    <Modal visible={visible} animationType={isReduceMotionEnabled() ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <GestureHandlerRootView style={styles.viewer}>
        <SafeAreaView style={styles.viewer} edges={['top', 'bottom', 'left', 'right']}>
          <View style={styles.viewerHead}>
            <Text style={styles.viewerTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.viewerClose} accessibilityRole="button" accessibilityLabel="Đóng trình xem ảnh">
              <X size={22} color={VIEWER_ON} />
            </TouchableOpacity>
          </View>
          <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
            <View style={styles.stage} accessible accessibilityLabel={`${title}, mức phóng ${pct}`}>
              <Image
                source={{ uri }}
                resizeMode="contain"
                onError={onError}
                style={{ width, height: stageHeight, transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.zoom }] }}
              />
            </View>
          </GestureDetector>
          <View style={styles.toolbar}>
            <Button title="−" variant={VIEWER_BTN} size="sm" disabled={view.zoom <= ZOOM_STEPS[0]} onPress={() => apply(stepZoom(view.zoom, -1), view.x, view.y)} accessibilityLabel="Thu nhỏ ảnh" />
            <Button title="Vừa màn hình" variant={VIEWER_BTN} size="sm" onPress={() => apply(1, 0, 0)} />
            <Button title="+" variant={VIEWER_BTN} size="sm" disabled={view.zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]} onPress={() => apply(stepZoom(view.zoom, 1), view.x, view.y)} accessibilityLabel="Phóng to ảnh" />
            <Text style={styles.viewerText} accessibilityLiveRegion="polite">{pct}</Text>
            <Button title="Mở ảnh gốc" variant={VIEWER_BTN} size="sm" onPress={onOpenOriginal} accessibilityLabel={openFileLabel('image')} />
          </View>
          <Text style={styles.viewerHint}>Dùng 2 ngón tay hoặc chạm đúp để thu phóng, kéo để di chuyển. Nút quay lại của Android đóng trình xem.</Text>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * Route `SalaryDetail` — params `{ slipId, latest?, notificationId? }` (list, push SALARY_SLIP, Hôm nay notice).
 * Same "MỚI" rule as the timesheet: only the newest slip is recorded as seen.
 */
export default function SalaryDetailScreen({ route, navigation }: any) {
  const { slipId, notificationId, latest } = route?.params || {};
  const [slip, setSlip] = useState<SalarySlipDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [failure, setFailure] = useState<{ error?: unknown; offline?: boolean; title?: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [linkBroken, setLinkBroken] = useState(false);
  const [showImage, setShowImage] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [viewer, setViewer] = useState(false);
  const fetchedAt = useRef(0);
  const marked = useRef(false);

  const fetchDetail = useCallback(async (): Promise<SalarySlipDetail | null> => {
    if (!slipId) {
      setFailure({ title: 'Thiếu mã phiếu lương' });
      setStatus('error');
      return null;
    }
    try {
      const data = await getMySalarySlipDetail(slipId);
      if (!data) {
        setFailure({ title: 'Phiếu lương không tồn tại hoặc chưa được phát hành' });
        setStatus('error');
        return null;
      }
      fetchedAt.current = Date.now();
      setSlip(data);
      setLinkBroken(false);
      setFailure(null);
      setStatus('ready');
      if (!marked.current) {
        marked.current = true;
        const newest = latest === true ? slipId : latest === false ? null : (await getMySalarySlips().catch(() => []))[0]?.id;
        await rememberSeenSlip(LAST_SEEN_SALARY_SLIP_KEY, slipId, newest);
        if (notificationId) markNotificationRead(notificationId).catch(() => {});
      }
      return data;
    } catch (error) {
      if (__DEV__) console.warn('[SalaryDetail] Error fetching slip detail:', error);
      setFailure({ error, offline: await isOffline() });
      setStatus('error');
      return null;
    } finally {
      setRefreshing(false);
    }
  }, [slipId, notificationId, latest]);

  useEffect(() => { void fetchDetail(); }, [fetchDetail]);

  const refresh = () => { hapticFeedback.touch(); setRefreshing(true); void fetchDetail(); };

  const renewLink = async () => {
    setRenewing(true);
    const fresh = await fetchDetail();
    setRenewing(false);
    if (!fresh?.salaryFileUrl) setLinkBroken(true);
  };

  // MP-049/066/068: an expired signed link is renewed first; a failure shows "Lấy liên kết mới" instead of failing silently.
  const openFile = async () => {
    hapticFeedback.action();
    let url = slip?.salaryFileUrl;
    if (!url || Date.now() - fetchedAt.current > LINK_TTL_MS) url = (await fetchDetail())?.salaryFileUrl;
    if (!url) { setLinkBroken(true); return; }
    try {
      await Linking.openURL(url);
    } catch (err) {
      if (__DEV__) console.warn('Could not open file URL:', err);
      setLinkBroken(true);
    }
  };

  const kind = slip ? salaryFileKind(slip) : 'none';
  const state = failure?.title ? { kind: 'error' as const, title: failure.title } : payErrorState(failure?.error, !!failure?.offline, 'Không thể tải chi tiết phiếu lương. Vui lòng thử lại sau.');
  const title = slip ? `Phiếu lương tháng ${slip.month}/${slip.year}` : undefined;

  return (
    <ScreenReveal><SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScreenHeader guide="SalaryDetail"
        title="Chi tiết phiếu lương"
        subtitle={title}
        onBack={() => { hapticFeedback.touch(); navigation.goBack(); }}
        right={slip?.salaryFileUrl && kind !== 'none' ? <PayIconButton icon={<ExternalLink size={20} color={c.ink} />} label={openFileLabel(kind)} onPress={() => void openFile()} /> : undefined}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.navy} colors={[c.navy]} />}
      >
        <Text style={styles.caption}>Kéo xuống để làm mới (lấy lại liên kết tệp, hiệu lực 10 phút)</Text>
        {status === 'loading' ? (
          <StateView kind="loading" title="Đang tải chi tiết phiếu lương..." skeletonRows={5} />
        ) : status === 'error' || !slip ? (
          <StateView
            {...state}
            onRetry={() => { setStatus('loading'); void fetchDetail(); }}
            action={errorStatus(failure?.error) === 404 ? { label: 'Về danh sách phiếu lương', onPress: () => navigation.navigate('SalaryList') } : undefined}
          />
        ) : (
          <SalaryDetailBody
            slip={slip}
            linkBroken={linkBroken}
            renewing={renewing}
            showImage={showImage}
            imageLoading={imageLoading}
            onOpenFile={() => void openFile()}
            onRenewLink={() => void renewLink()}
            onToggleImage={() => { hapticFeedback.touch(); setShowImage(v => !v); }}
            onZoom={() => setViewer(true)}
            onImageLoad={setImageLoading}
            onImageError={() => { setImageLoading(false); setLinkBroken(true); }}
          />
        )}
      </ScrollView>
      {slip?.salaryFileUrl && kind === 'image' ? (
        <ImageViewer
          uri={slip.salaryFileUrl}
          title={title || 'Phiếu lương'}
          visible={viewer && !linkBroken}
          onClose={() => setViewer(false)}
          onOpenOriginal={() => void openFile()}
          onError={() => { setViewer(false); setLinkBroken(true); }}
        />
      ) : null}
    </SafeAreaView></ScreenReveal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.screenGround },
  scroll: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.xxl, gap: theme.spacing.s3 },
  stack: { gap: KIEU_D ? theme.spacing.md : theme.spacing.s3 },
  cardBody: { gap: theme.spacing.s3 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.sm },
  headText: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.spacing.sm },
  strong: { ...theme.typography.bodyStrong, color: c.ink },
  text: { ...theme.typography.body, color: c.ink },
  caption: { ...theme.typography.caption, color: c.inkMuted },
  overline: { ...theme.typography.overline, color: c.inkMuted },
  // App v2: money in the app font with tabular figures (no monospace); the net amount is the screen's largest figure.
  net: { ...theme.typography.display, fontSize: 34, lineHeight: 42, color: c.ink },
  // D: each weight is its own font file (a stacked weight is drawn as a fake bold): a line's amount in the semibold file, a total in the bold one
  money: KIEU_D ? { ...theme.typography.bodyLg, fontVariant: ['tabular-nums'], color: c.ink } : { ...theme.typography.amount, fontWeight: '500', color: c.ink },
  moneyStrong: { ...theme.typography.amount, ...(KIEU_D ? null : { fontWeight: '700' }), color: c.ink },
  // D: no rule inside a tile; the person sits on a strip of the white ground
  userRow: KIEU_D ? { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, padding: theme.spacing.s3, borderRadius: theme.radius.sm, backgroundColor: c.canvas }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, paddingTop: theme.spacing.s3, borderTopWidth: 1, borderTopColor: c.line },
  avatar: { width: 40, height: 40, borderRadius: KIEU_D ? 20 : 16, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...theme.typography.bodyStrong, color: c.navy },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  emptyItems: { ...theme.typography.body, color: c.inkMuted, textAlign: 'center', paddingVertical: theme.spacing.md, paddingHorizontal: KIEU_D ? theme.spacing.s3 : 0, backgroundColor: KIEU_D ? c.canvas : c.surfaceSunken, borderRadius: theme.radius.sm },
  group: { gap: theme.spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.spacing.s3 },
  itemText: { flex: 1, minWidth: 0 },
  summary: { gap: theme.spacing.sm, paddingTop: theme.spacing.s3, borderTopWidth: 1, borderTopColor: c.line },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.s3 },
  linkWarn: { gap: theme.spacing.sm, padding: theme.spacing.s3, borderRadius: theme.radius.sm, backgroundColor: c.warningTint },
  warnText: { ...theme.typography.body, color: c.warningText },
  // D: a pale lime pill with ink words, as the look's secondary button (ui/Button)
  toggle: KIEU_D ? { minHeight: 56, paddingHorizontal: theme.spacing.xl, justifyContent: 'center', borderRadius: theme.radius.pill, backgroundColor: c.navyTint }
    : { minHeight: 44, paddingHorizontal: theme.spacing.s3, justifyContent: 'center', borderRadius: theme.radius.sm, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface },
  toggleText: { ...theme.typography.bodyStrong, color: c.ink },
  preview: { gap: theme.spacing.sm },
  previewImage: { width: '100%', height: 320, borderRadius: theme.radius.sm, backgroundColor: c.surfaceSunken },
  previewSpinner: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  // D: the viewer is the forest band in the light and in the dark (`ink` itself turns light in the dark)
  viewer: { flex: 1, backgroundColor: KIEU_D ? theme.hero.ground : c.ink },
  viewerHead: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, minHeight: 56 },
  viewerTitle: { ...theme.typography.routeTitle, color: VIEWER_ON, flex: 1 },
  viewerClose: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.sm },
  stage: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm },
  viewerText: { ...theme.typography.bodyStrong, color: VIEWER_ON, minWidth: 48, textAlign: 'center' },
  viewerHint: { ...theme.typography.caption, color: VIEWER_ON, textAlign: 'center', padding: theme.spacing.md },
  hLead: {},
  hCard: {},
  hTitle: {},
  hOn: {},
  hMute: {},
  hHead: {},
  hHeadText: {},
  // hướng H (B270-2o): the slip's net pay on a violet field round 44 (the person on a cell of its own shape colour), the
  // blocks under it quiet round 36, sums on a cell of the ground, the expired-link warning and the image switch tint
  // blocks; no word under 15
  ...(BLOOM ? {
    // the state label above the month so the title is not cut beside it
    hHead: { flexDirection: 'column-reverse', alignItems: 'flex-start', gap: 10 },
    hHeadText: { flex: 0, alignSelf: 'stretch' },
    stack: { gap: 16 },
    cardBody: { gap: 14 },
    strong: { ...T.strong, color: B.ink },
    text: { ...T.body, color: B.ink },
    caption: { ...T.small, color: B.mute },
    overline: { ...T.body, color: B.mute },
    net: { ...T.money, color: B.hue.violet.on },
    money: { ...T.strong, fontVariant: ['tabular-nums'], color: B.ink },
    moneyStrong: { ...T.title, fontVariant: ['tabular-nums'], color: B.ink },
    userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 28, backgroundColor: B.hue.violet.shape },
    avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: B.hue.violet.mute, alignItems: 'center', justifyContent: 'center' },
    avatarText: { ...T.strong, color: B.hue.violet.bg },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    emptyItems: { ...T.body, color: B.mute, textAlign: 'center', padding: 16, backgroundColor: B.ground, borderRadius: 24, overflow: 'hidden' },
    group: { gap: 10 },
    summary: { gap: 10, padding: 16, borderRadius: 24, backgroundColor: B.ground },
    linkWarn: { gap: 10, padding: 16, borderRadius: 24, backgroundColor: B.tint },
    warnText: { ...T.body, color: B.ink },
    toggle: { minHeight: 56, paddingHorizontal: 24, justifyContent: 'center', borderRadius: 28, backgroundColor: B.tint },
    toggleText: { ...T.key, color: B.ink },
    previewImage: { width: '100%', height: 320, borderRadius: 24, backgroundColor: B.ground },
    hLead: { borderRadius: 44, backgroundColor: B.hue.violet.bg },
    hCard: { borderRadius: 36, backgroundColor: B.hue.plain.bg, ...B.glass },
    hTitle: { ...T.title, color: B.hue.violet.on },
    hOn: { color: B.hue.violet.on },
    hMute: { color: B.hue.violet.mute },
  } as const : {}),
});
