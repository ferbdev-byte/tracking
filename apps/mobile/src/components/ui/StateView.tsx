import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { theme, UI_KIEU } from '../../theme';
import Button from './Button';
import Skeleton from './Skeleton';

// One block for every non-data state (MOBILE-TARGET-IA §3, design README "Từ vựng trạng thái").
// Never a bare spinner, a blank or a zero in their place; an error is never shown as "empty".
export type StateKind = 'loading' | 'empty' | 'error' | 'rateLimited' | 'noPermission' | 'offline' | 'outOfHours';

export interface StateViewProps {
  kind: StateKind;
  /** Overrides the default Vietnamese title for the kind. */
  title?: string;
  /** Overrides the default message; for kind="error" the server message is used when this is absent. */
  message?: string;
  /** The caught error (axios-like). kind="error" with HTTP 429 renders rateLimited, 403 renders noPermission. */
  error?: unknown;
  /** Shows "Thử lại" on error / rateLimited (and offline when given). */
  onRetry?: () => void;
  retryLabel?: string;
  /** Secondary action: first step on empty, way out on noPermission, etc. */
  action?: { label: string; onPress: () => void; accessibilityLabel?: string };
  /** offline: number of queued items waiting to sync. */
  pendingCount?: number;
  /** outOfHours: allowed window, e.g. "07:30–08:15". */
  hours?: string;
  /** noPermission: the viewer's role, named in the message. */
  role?: string;
  /** loading: number of skeleton bars (default 3). */
  skeletonRows?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

type ErrorLike = { response?: { status?: number; data?: { message?: unknown; error?: unknown } }; status?: number; message?: unknown; code?: unknown; isAxiosError?: boolean };

export function errorStatus(error: unknown): number | undefined {
  const e = error as ErrorLike | undefined;
  return e?.response?.status ?? (typeof e?.status === 'number' ? e.status : undefined);
}

/** Maps a caught request error onto the state block to show. */
export function errorStateKind(error: unknown): 'error' | 'rateLimited' | 'noPermission' {
  const status = errorStatus(error);
  if (status === 429) return 'rateLimited';
  if (status === 403) return 'noPermission';
  return 'error';
}

function serverMessage(error: unknown): string | undefined {
  const e = error as ErrorLike | undefined;
  if (!e) return undefined;
  if (!e.response && (e.message === 'Network Error' || e.code === 'ECONNABORTED' || e.isAxiosError === true)) {
    return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.';
  }
  const text = e.response?.data?.message ?? e.response?.data?.error;
  return typeof text === 'string' && text.trim() ? text : undefined;
}

const c = theme.colors;

export default function StateView({
  kind: requested,
  title,
  message,
  error,
  onRetry,
  retryLabel = 'Thử lại',
  action,
  pendingCount,
  hours,
  role,
  skeletonRows = 3,
  style,
  testID,
}: StateViewProps) {
  const kind: StateKind = requested === 'error' && error !== undefined ? errorStateKind(error) : requested;

  if (kind === 'loading') {
    return (
      <View
        style={[styles.block, style]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={title || 'Đang tải…'}
        accessibilityState={{ busy: true }}
        aria-busy
        testID={testID}
      >
        {title ? <Text style={styles.message}>{title}</Text> : null}
        {Array.from({ length: Math.max(1, skeletonRows) }, (_, i) => (
          <Skeleton key={i} height={i === 0 ? 16 : 12} width={i === 0 ? '55%' : i % 2 ? '90%' : '70%'} />
        ))}
      </View>
    );
  }

  const copy = defaults(kind, { error, pendingCount, hours, role });
  const heading = title ?? copy.title;
  const body = message ?? copy.message;
  const isAlert = kind === 'error' || kind === 'rateLimited' || kind === 'noPermission';
  const showRetry = !!onRetry && (kind === 'error' || kind === 'rateLimited' || kind === 'offline');

  return (
    <View
      style={[styles.block, toneStyle[kind], style]}
      accessibilityRole={isAlert ? 'alert' : undefined}
      accessibilityLiveRegion={isAlert ? 'assertive' : 'polite'}
      testID={testID}
    >
      <Text style={[styles.title, { color: titleColor[kind] }]} accessibilityRole="header">{heading}</Text>
      {body ? <Text style={[styles.message, { color: messageColor[kind] }]}>{body}</Text> : null}
      {showRetry || action ? (
        <View style={styles.actions}>
          {showRetry ? <Button title={retryLabel} variant="secondary" size="sm" onPress={onRetry!} accessibilityLabel={heading ? `${retryLabel}: ${heading}` : retryLabel} /> : null}
          {action ? <Button title={action.label} variant={showRetry ? 'ghost' : 'secondary'} size="sm" onPress={action.onPress} accessibilityLabel={action.accessibilityLabel} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function defaults(kind: Exclude<StateKind, 'loading'>, o: { error?: unknown; pendingCount?: number; hours?: string; role?: string }): { title: string; message?: string } {
  switch (kind) {
    case 'empty':
      return { title: 'Chưa có dữ liệu.' };
    case 'rateLimited':
      return { title: 'Máy chủ đang bận', message: 'Máy chủ đang bận, vui lòng thử lại sau ít phút.' };
    case 'noPermission':
      return {
        title: 'Bạn không có quyền xem mục này',
        message: o.role ? `Vai trò ${o.role} không được phép xem nội dung này. Liên hệ quản lý nếu bạn cần quyền.` : 'Tài khoản của bạn không được phép xem nội dung này. Liên hệ quản lý nếu bạn cần quyền.',
      };
    case 'offline': {
      const n = o.pendingCount ?? 0;
      return { title: 'Ngoại tuyến', message: n > 0 ? `${n} mục đang chờ đồng bộ. Dữ liệu được giữ trên thiết bị.` : 'Dữ liệu được giữ trên thiết bị và gửi khi có mạng.' };
    }
    case 'outOfHours':
      return { title: 'Ngoài khung giờ', message: o.hours ? `Chỉ thực hiện được trong khung ${o.hours}.` : undefined };
    case 'error':
    default:
      return { title: 'Chưa tải được dữ liệu.', message: serverMessage(o.error) ?? 'Kiểm tra mạng rồi thử lại.' };
  }
}

const titleColor: Record<Exclude<StateKind, 'loading'>, string> = {
  empty: c.ink, error: c.dangerText, rateLimited: c.warningText, noPermission: c.ink, offline: c.warningText, outOfHours: c.warningText,
};
const messageColor: Record<Exclude<StateKind, 'loading'>, string> = {
  empty: c.inkMuted, error: c.inkMuted, rateLimited: c.inkMuted, noPermission: c.inkMuted, offline: c.warningText, outOfHours: c.warningText,
};

const styles = StyleSheet.create({
  // Kiểu D (B270): a tonal block without an outline, like every card; an error or a busy server still draws its coloured edge
  block: { gap: theme.spacing.sm, padding: theme.spacing.md, borderRadius: theme.radius.card, borderWidth: 1, borderColor: UI_KIEU === 'd' ? c.surface : c.line, backgroundColor: c.surface },
  title: { ...theme.typography.bodyStrong },
  message: { ...theme.typography.body, color: c.inkMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.xs },
});

const toneStyle = StyleSheet.create({
  empty: {},
  error: { borderColor: c.dangerText },
  rateLimited: { borderColor: c.warningText },
  noPermission: {},
  offline: { backgroundColor: c.warningTint, borderColor: c.warningTint },
  outOfHours: { backgroundColor: c.warningTint, borderColor: c.warningTint },
});
