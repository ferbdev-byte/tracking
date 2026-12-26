import React, { useState } from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { BookOpen } from 'lucide-react-native';
import { theme } from '../../theme';
import Button from './Button';
import Sheet from './Sheet';
import { SCREEN_GUIDES, GuideKey } from '../../utils/screenGuides';
import { UI_GON } from '../../navigation/uiGon';

// B116 app cho người mới: one line under the title says what the screen is for; "Xem cách làm" opens its steps.
// Đề xuất B240f: the slimmed app draws neither; the steps live only in Tôi › Xem lại hướng dẫn.
export default function ScreenPurpose({ guide, style }: { guide: GuideKey; style?: StyleProp<ViewStyle> }) {
  const [open, setOpen] = useState(false);
  const g = SCREEN_GUIDES[guide];
  if (!g || UI_GON) return null;
  return (
    <View style={[s.wrap, style]}>
      <Text style={s.text}>Màn này để {g.purpose}.</Text>
      <Button variant="ghost" size="sm" title="Xem cách làm" icon={<BookOpen size={18} color={c.navy} />} onPress={() => setOpen(true)}
        accessibilityHint="Mở các bước làm trên màn này" style={s.button} haptic={false} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={`Cách làm: ${g.title}`} closeLabel="Đóng cách làm">
        {g.steps.map((step, i) => (
          <View key={i} style={s.step}>
            <Text style={s.num}>{i + 1}</Text>
            <Text style={s.stepText}>{step}</Text>
          </View>
        ))}
        <Button title="Đã hiểu" onPress={() => setOpen(false)} style={s.done} />
      </Sheet>
    </View>
  );
}

const c = theme.colors;
const s = StyleSheet.create({
  wrap: { paddingHorizontal: theme.spacing.md, marginTop: -theme.spacing.xs, marginBottom: theme.spacing.sm, alignItems: 'flex-start' },
  text: { ...theme.typography.body, color: c.inkMuted },
  button: { paddingHorizontal: 0 },
  step: { flexDirection: 'row', gap: theme.spacing.s3, marginBottom: theme.spacing.md },
  num: { ...theme.typography.bodyStrong, color: c.navy, minWidth: 20 },
  stepText: { ...theme.typography.body, color: c.ink, flex: 1 },
  done: { marginTop: theme.spacing.sm },
});
