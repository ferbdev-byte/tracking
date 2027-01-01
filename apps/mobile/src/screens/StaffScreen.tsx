import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, RefreshControl, Image, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, Phone } from 'lucide-react-native';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { theme, TAB_BAR_HEIGHT, UI_KIEU } from '../theme';
import { Card, Chip, ScreenHeader, StateView, Toast, Skeleton, errorStateKind } from '../components/ui';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { hapticFeedback } from '../utils/haptics';
import { bloomLook as B } from '../theme/bloom';
import { T } from '../components/look/bloom';
import { DESK_H as H } from '../components/look/bloomDesk';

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

/** GET /admin/employees returns the array itself (00-BACKEND §3); a `{ data: [] }` wrapper is tolerated. */
export const staffFromResponse = (body: unknown): any[] =>
  Array.isArray(body) ? body : Array.isArray((body as any)?.data) ? (body as any).data : [];

const ROLE_LABELS: Record<string, string> = {
  EMPLOYEE: 'Nhân viên', USER: 'Nhân viên', STAFF: 'Nhân viên',
  MANAGER: 'Quản lý', ADMIN: 'Quản trị viên', SUPER_ADMIN: 'Chủ công ty', IT: 'IT', ACCOUNTANT: 'Kế toán', OFFICE: 'Văn phòng',
};
/** Real role first (rbacRole.name, or the flattened roleName), legacy `role` last. */
export function staffRoleLabel(person: any): string {
  const name = String(person?.rbacRole?.name || person?.roleName || person?.role || '').toUpperCase();
  return ROLE_LABELS[name] || (name ? name : 'Nhân viên');
}

/** Local search by name, employee code or phone. */
export function filterStaff(list: any[], query: string): any[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(u =>
    (u.fullName && String(u.fullName).toLowerCase().includes(q)) ||
    (u.employeeCode && String(u.employeeCode).toLowerCase().includes(q)) ||
    (u.phone && String(u.phone).includes(q))
  );
}

const getAvatarUrl = (url?: string) => {
  if (!url) return undefined;
  if (url.startsWith('http')) return url;
  return `${API_URL}${url.startsWith('/') ? url : '/' + url}`;
};

export function StaffCard({ item, onCall }: { item: any; onCall: (phone: string) => void }) {
  const name = item.fullName || 'Chưa cập nhật';
  return (
    <Card style={styles.card}>
      <View style={styles.cardRow}>
        {item.avatarUrl ? (
          <Image source={{ uri: getAvatarUrl(item.avatarUrl) }} style={styles.avatar} accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.avatarPlaceholder} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={styles.avatarText}>{(item.fullName || item.username || '?').charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <View style={styles.infoContainer}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.code}>{item.employeeCode ? `Mã NV: ${String(item.employeeCode).toUpperCase()}` : 'Chưa có mã'}</Text>
          <Chip label={staffRoleLabel(item)} tone="mute" />
        </View>
        {item.phone ? (
          <TouchableOpacity
            style={styles.phoneButton}
            onPress={() => onCall(item.phone)}
            accessibilityRole="button"
            accessibilityLabel={`Gọi điện thoại cho ${item.fullName || 'nhân viên'}`}
          >
            {/* H: the ink key of Đội, with its word (meaning never by the picture alone) */}
            <Phone size={20} color={H ? B.inkKey.on : theme.colors.navy} />
            {H ? <Text style={[T.key, { color: B.inkKey.on }]}>Gọi</Text> : null}
          </TouchableOpacity>
        ) : (
          <Text style={styles.noPhone}>Không có SĐT</Text>
        )}
      </View>
    </Card>
  );
}

/**
 * Danh bạ nhân sự: used by the StaffScreen route and by the "Danh bạ" segment of the Đội tab.
 * `header` scrolls with the list; `onLeave` is the way out on a 403.
 */
export function StaffDirectory({ header, onLeave, leaveLabel = 'Quay lại' }: { header?: React.ReactElement; onLeave: () => void; leaveLabel?: string }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async (isRetry = false) => {
    try {
      const token = await getAuthToken();
      const response = await axios.get(`${API_URL}/api/v1/admin/employees`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 60000
      });
      if (!mounted.current) return;
      setUsers(staffFromResponse(response.data));
      setLoadError(null);
      setLoading(false);
      setRefreshing(false);
    } catch (e: any) {
      if (e.response?.status !== 403 && !isRetry && isNetworkError(e)) {
        setTimeout(() => fetchUsers(true), 2000);
        return;
      }
      if (!mounted.current) return;
      getErrorMsg(e, `${API_URL}/api/v1/admin/employees`);
      setLoadError(e);
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchUsers();
  };

  const callPhone = (phone: string) => {
    if (!phone) return;
    hapticFeedback.action();
    Linking.openURL(`tel:${phone}`).catch(() => {
      setToast('Không thể thực hiện cuộc gọi');
    });
  };

  // The search term stays applied across pull-to-refresh (MW-086): the list is derived, not stored.
  const filtered = useMemo(() => filterStaff(users, search), [users, search]);
  const errorKind = loadError ? errorStateKind(loadError) : null;

  const searchBar = (
    <View style={styles.searchBar}>
      <Search size={18} color={theme.colors.inkMuted} style={styles.searchIcon} />
      <TextInput
        style={styles.searchInput}
        value={search}
        onChangeText={setSearch}
        placeholder="Tìm theo tên, mã NV, SĐT..."
        placeholderTextColor={theme.colors.inkSubtle}
        accessibilityLabel="Tìm theo tên, mã nhân viên, số điện thoại"
      />
    </View>
  );

  let empty: React.ReactElement;
  if (loading && !loadError) {
    empty = (
      <View style={{ gap: theme.spacing.s3 }} accessibilityLabel="Đang tải danh bạ…" accessibilityState={{ busy: true }}>
        {[1, 2, 3, 4].map((key) => (
          <Card key={key}>
            <View style={styles.cardRow}>
              <Skeleton width={44} height={44} variant="circle" />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width={140} height={16} />
                <Skeleton width={90} height={12} />
              </View>
            </View>
          </Card>
        ))}
      </View>
    );
  } else if (errorKind === 'noPermission') {
    empty = <StateView kind="noPermission" message="Bạn không có quyền xem mục này (cần users.view)." action={{ label: leaveLabel, onPress: onLeave }} />;
  } else if (loadError) {
    empty = (
      <StateView
        kind="error"
        error={loadError}
        title="Không tải được danh bạ"
        message={errorKind === 'error' ? `${getErrorMsg(loadError, '')} Đã tự thử lại 1 lần sau 2 giây.` : undefined}
        onRetry={onRefresh}
      />
    );
  } else {
    empty = (
      <StateView
        kind="empty"
        title="Không tìm thấy nhân viên"
        message="Hãy kiểm tra lại từ khóa tìm kiếm theo tên, mã nhân viên hoặc số điện thoại."
      />
    );
  }

  const showList = !loading && !loadError;
  return (
    <View style={{ flex: 1 }}>
      <FlatList initialNumToRender={12} maxToRenderPerBatch={12} windowSize={7}
        data={showList ? filtered : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.duration(250).delay(Math.min(index * 45, 300))}>
            <StaffCard item={item} onCall={callPhone} />
          </Animated.View>
        )}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.s3, marginBottom: theme.spacing.s3 }}>
            {header}
            {errorKind === 'noPermission' ? null : searchBar}
          </View>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={showList ? <Text style={styles.hint}>Kéo xuống để làm mới — từ khóa đang tìm được giữ và áp lại.</Text> : null}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.navy} />}
      />
      <Toast visible={!!toast} message={toast || ''} type="danger" onDismiss={() => setToast(null)} />
    </View>
  );
}

export default function StaffScreen({ navigation }: any) {
  const goBack = () => {
    hapticFeedback.touch();
    navigation.goBack();
  };
  return (
    <ScreenReveal><SafeAreaView style={styles.container} edges={['left', 'right']}>
      <ScreenHeader guide="Staff" title="Danh bạ nhân sự" onBack={goBack} />
      <StaffDirectory onLeave={goBack} />
    </SafeAreaView></ScreenReveal>
  );
}

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): round avatars, and the call button is a round pale lime disc (the same lime as "Gọi" on Đội)
const KIEU_D = UI_KIEU === 'd';
// Hướng H (B270-3o): a big pale disc with the initial, the name in the key size, the search field tall and round, and
// "Gọi" as the ink key of Đội with its word
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  searchBar: H ? { flexDirection: 'row', alignItems: 'center', backgroundColor: B.field, borderWidth: 3, borderColor: B.fieldLine, borderRadius: 24, paddingHorizontal: 18, minHeight: 64 }
    : { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderControl, borderRadius: theme.radius.control, paddingHorizontal: theme.spacing.s3, minHeight: 48 },
  searchIcon: { marginRight: theme.spacing.sm },
  searchInput: H ? { flex: 1, ...T.body, color: B.ink, paddingVertical: theme.spacing.sm } : { flex: 1, ...theme.typography.body, color: c.ink, paddingVertical: theme.spacing.sm },
  list: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: TAB_BAR_HEIGHT + 30 },
  hint: H ? { ...T.body, color: B.mute, marginTop: theme.spacing.xs } : { ...theme.typography.caption, color: c.inkMuted, marginTop: theme.spacing.xs },
  card: { marginBottom: theme.spacing.s3 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3 },
  avatar: H ? { width: 56, height: 56, borderRadius: 28 } : { width: 44, height: 44, borderRadius: KIEU_D ? 22 : 16, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line },
  avatarPlaceholder: H ? { width: 56, height: 56, borderRadius: 28, backgroundColor: B.tint, alignItems: 'center', justifyContent: 'center' }
    : { width: 44, height: 44, borderRadius: KIEU_D ? 22 : 16, backgroundColor: KIEU_D ? c.canvas : c.navyTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: H ? { ...T.title, color: B.ink } : { ...theme.typography.bodyStrong, color: c.navy },
  infoContainer: { flex: 1, gap: 2 },
  name: H ? { ...T.key, color: B.ink } : { ...theme.typography.bodyStrong, color: c.ink },
  code: H ? { ...T.small, color: B.mute, marginBottom: theme.spacing.xs } : { ...theme.typography.caption, color: c.inkMuted, marginBottom: theme.spacing.xs },
  noPhone: H ? { ...T.small, color: B.mute } : { ...theme.typography.caption, color: c.inkSubtle },
  phoneButton: H ? { minHeight: 56, borderRadius: 28, paddingHorizontal: 18, flexDirection: 'row', gap: 8, backgroundColor: B.inkKey.bg, alignItems: 'center', justifyContent: 'center' }
    : KIEU_D ? { width: 44, height: 44, borderRadius: 22, backgroundColor: c.navyTint, alignItems: 'center', justifyContent: 'center' }
    : { width: 44, height: 44, borderRadius: theme.radius.control, borderWidth: 1, borderColor: c.borderControl, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
});
