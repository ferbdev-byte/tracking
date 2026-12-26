import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, PenLine } from 'lucide-react-native';
import { Button, ListRow, ScreenHeader } from '../components/ui';
import { theme, slab } from '../theme';
import { hapticFeedback } from '../utils/haptics';
import { CUSTOM_TAB_BAR_HEIGHT } from '../navigation/AppNavigator';

const c = theme.colors, t = theme.typography, sp = theme.spacing;
// Everything else Kế toán did stays one tap away; the full hub keeps Nộp / Rút tiền mặt, Số liệu tháng and the rest.
const MORE: { title: string; route: string }[] = [
  { title: 'Chuyển tiền ứng lương', route: 'AdvancePay' },
  { title: 'Chứng từ còn thiếu', route: 'Documents' },
  { title: 'Mở Kế toán đầy đủ', route: 'Finance' },
];

/** Ghi (đề xuất B240f, kế toán): two big buttons — a paper photo into the old inbox (B252a; the machine reads it after B252b), or one line by hand. */
export default function WriteScreen({ navigation }: any) {
  const go = (route: string) => { hapticFeedback.touch(); navigation.navigate(route); };
  return (
    <SafeAreaView style={s.container} edges={['top', 'left', 'right']}>
      <ScreenHeader guide="Write" title="Ghi" inset={false} />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: CUSTOM_TAB_BAR_HEIGHT + 40 }]} showsVerticalScrollIndicator={false}>
        <Button title="Chụp giấy tờ" size="lg" variant="accent" icon={<Camera size={26} color={slab.onPlate} />} onPress={() => go('SendDocument')}
          style={s.big} accessibilityHint="Chụp ảnh giấy tờ, gửi vào hộp giấy tờ" />
        <Text style={s.note}>Hóa đơn, phiếu thu chi, ủy nhiệm chi: ảnh vào hộp giấy tờ, xử lý trên web như cũ.</Text>
        <Button title="Ghi nhanh 1 dòng" size="lg" variant="secondary" icon={<PenLine size={24} color={c.ink} />} onPress={() => go('QuickEntry')} style={s.big} />
        <Text style={s.more}>Việc khác</Text>
        <View style={s.list}>
          {MORE.map(m => <ListRow key={m.route} title={m.title} onPress={() => go(m.route)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.canvas },
  content: { paddingHorizontal: sp.md, gap: sp.s3 },
  big: { minHeight: 88 },
  note: { ...t.bodyLg, color: c.inkMuted, marginTop: -sp.xs },
  more: { ...t.sectionTitle, color: c.ink, marginTop: sp.md },
  list: { borderRadius: theme.radius.card, backgroundColor: c.surface, overflow: 'hidden' },
});
