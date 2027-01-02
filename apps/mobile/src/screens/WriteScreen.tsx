import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, PenLine } from 'lucide-react-native';
import { Button, ListRow, ScreenHeader } from '../components/ui';
import { theme, slab, UI_KIEU } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';
import { MOI, Page, Key, tx } from '../components/desk/desk';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Kiểu D · Vòng Ngọc (B270-3): "Chụp giấy tờ" is this screen's one pearl button, drawn big (the pearl 12 px inside the pill)
const KIEU_D = UI_KIEU === 'd';
// Everything else Kế toán did stays one tap away; the full hub keeps Nộp / Rút tiền mặt, Số liệu tháng and the rest.
const MORE: { title: string; route: string }[] = [
  { title: 'Chuyển tiền ứng lương', route: 'AdvancePay' },
  { title: 'Chứng từ còn thiếu', route: 'Documents' },
  { title: 'Mở Kế toán đầy đủ', route: 'Finance' },
];

/** Ghi (đề xuất B240f, kế toán): two big buttons — a paper the machine reads, or one line written by hand. */
export default function WriteScreen({ navigation }: any) {
  const go = (route: string) => { hapticFeedback.touch(); navigation.navigate(route); };
  // Hướng mới (B270-3, components/desk): the two ways to write are the two halves of the screen; the rest are keys on the deck
  if (MOI) return (
    <Page title="Ghi" guide="Write" tab contentStyle={s.fill}
      deck={<>
        <Text style={tx.label}>Việc khác</Text>
        {MORE.map(m => <Key key={m.route} label={m.title} onPress={() => go(m.route)} haptic={false} />)}
      </>}>
      <View style={s.halves}>
        <Key huge tone="main" label="Chụp giấy tờ" sub="Hóa đơn, phiếu thu chi, ủy nhiệm chi: máy đọc và điền sẵn." onPress={() => go('ScanPaper')} haptic={false} style={s.half}
          a11y="Chụp giấy tờ" hint="Máy đọc hóa đơn, phiếu, ủy nhiệm chi và điền sẵn" />
        <Key huge label="Ghi nhanh 1 dòng" onPress={() => go('QuickEntry')} haptic={false} style={s.half} />
      </View>
    </Page>
  );
  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScreenHeader guide="Write" title="Ghi" inset={false} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 40 }]} showsVerticalScrollIndicator={false}>
        <Button title="Chụp giấy tờ" size="lg" variant="accent" pearl={KIEU_D ? Camera : undefined} icon={KIEU_D ? undefined : <Camera size={26} color={slab.onPlate} />} onPress={() => go('ScanPaper')}
          style={s.big} accessibilityHint="Máy đọc hóa đơn, phiếu, ủy nhiệm chi và điền sẵn" />
        <Text style={s.note}>Hóa đơn, phiếu thu chi, ủy nhiệm chi: máy đọc và điền sẵn.</Text>
        <Button title="Ghi nhanh 1 dòng" size="lg" variant="secondary" icon={<PenLine size={24} color={c.ink} />} onPress={() => go('QuickEntry')} style={s.big} />
        <Text style={s.more}>Việc khác</Text>
        <View style={s.list}>
          {/* D: no cut above the first row, or the white strip notches the group's round corners */}
          {MORE.map((m, i) => <ListRow key={m.route} first={KIEU_D && i === 0} title={m.title} onPress={() => go(m.route)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: sp.md, gap: sp.s3 },
  big: KIEU_D ? { minHeight: 76, padding: 12 } : { minHeight: 88 },
  note: { ...t.bodyLg, color: c.inkMuted, marginTop: -sp.xs },
  more: { ...t.sectionTitle, color: c.ink, marginTop: sp.md },
  list: { borderRadius: theme.radius.card, backgroundColor: c.surface, overflow: 'hidden' },
  fill: { flexGrow: 1, paddingBottom: 0 },
  halves: { flex: 1, padding: 12, gap: 12 },
  half: { flex: 1 },
});
