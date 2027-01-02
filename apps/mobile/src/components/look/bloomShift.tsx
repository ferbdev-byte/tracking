// Hướng H · Expressive (chosen 02/01/2027 01:45): Ca làm in shift. The time worked is the largest block at the top (the
// words of kiểu E's ShiftSign: Thời gian làm việc, the state, the figure), the mascot cheers beside the state when the shift
// has just started (look/bloomVui), and every action of the shift stands on one floating deck above the tab bar (the keys,
// states and rules of kiểu E's ShiftKeys; TrackingScreen drops them from the page when UI_HUONG is not 'd').
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Camera } from 'lucide-react-native';
import { dockTop } from '../../theme';
import { bloomLook as B } from '../../theme/bloom';
import HoldPlate, { type HoldSkin } from '../home/HoldPlate';
import { BloomKey, Cookie, Rise, Spin, T, s } from './bloom';
import { Vui } from './bloomVui';

const STATUS: Record<string, string> = { ACTIVE: 'Đang trong ca', ON_BREAK: 'Đang tạm rời', OVERTIME: 'Đang tăng ca' };

/** The time worked, as the shift's block: violet while working, glass on a break. `cheer`: the shift has just started. */
export function BloomShiftSign({ status, elapsed, hours, cheer }: { status: string; elapsed: string; hours?: string; cheer?: boolean }) {
  const rest = status === 'ON_BREAK', h = B.hue[rest ? 'plain' : 'violet'];
  const word = STATUS[status] || 'Đang trong ca';
  const pill = (
    <View style={[s.pill, x.pill, rest && { backgroundColor: B.inkKey.bg }]}>
      <Text style={[T.small, { color: rest ? B.inkKey.on : B.hue.lime.on }]}>{word}</Text>
    </View>
  );
  return (
    <Rise style={x.wrap}>
      <View style={[s.hero, x.hero, { backgroundColor: h.bg }]} accessible accessibilityLabel={`Thời gian làm việc ${elapsed}, ${word}`}>
        <Spin style={s.heroShape}><Cookie size={230} color={h.shape} /></Spin>
        {cheer ? <Vui kind="vao-ca" size={72}>{pill}</Vui> : pill}
        <Text style={[T.strong, { color: h.mute }]}>Thời gian làm việc{hours ? ` · Ca ${hours}` : ''}</Text>
        <Text style={[T.giant, { color: h.on }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {elapsed.slice(0, -3)}<Text style={[T.big, { color: h.mute }]}>{elapsed.slice(-3)}</Text>
        </Text>
      </View>
    </Rise>
  );
}

/** Giữ để vào ca (and Hôm nay's Giữ để kết thúc ca) in the page: the lime plate of look/bloomHome's HOLD, for Ca làm's start
 *  block and the full Hôm nay, so the hold looks the same wherever it is. */
export const BLOOM_HOLD: HoldSkin = {
  plate: { minHeight: 76, borderRadius: 38, backgroundColor: B.hue.lime.bg, paddingHorizontal: 20, paddingVertical: 8, overflow: 'hidden' },
  sweep: { backgroundColor: B.limeDeep },
  label: { ...T.keyBig, color: B.hue.lime.on, textAlign: 'center' },
  sub: { ...T.small, color: B.hue.lime.mute, textAlign: 'center' },
  off: { plate: { backgroundColor: B.hue.plain.shape }, label: { color: B.hue.plain.mute } },
};

// Giữ để kết thúc ca: a quiet glass plate with ink words that fills with the pale violet tint while held (ink on both 7:1 and up)
const END: HoldSkin = {
  plate: { minHeight: 72, borderRadius: 36, backgroundColor: B.hue.plain.bg, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
  sweep: { backgroundColor: B.tint },
  label: { ...T.key, color: B.hue.plain.on, textAlign: 'center' },
  sub: { ...T.small, color: B.hue.plain.on, textAlign: 'center' },
  off: { plate: { backgroundColor: B.hue.plain.bg }, label: { color: B.hue.plain.mute } },
};

/** Every action of the shift on one deck above the tab bar (kiểu E's ShiftKeys: the same props, keys and rules). */
export function BloomShiftKeys(p: {
  status: string; locked: boolean; ending: boolean; endingLabel?: string; resumeOpen: boolean; resuming: boolean; breaking: boolean; online: boolean; checkinBlocked: boolean;
  insetBottom: number; onCheckin: () => void; onBreak: () => void; onEnd: () => void; onConfirmEnd: () => void; onResume: () => void; onHeight?: (height: number) => void;
}) {
  const endLabel = p.ending ? p.endingLabel || 'Đang kết thúc ca...' : null;
  return (
    <View pointerEvents="box-none" style={[x.pin, { bottom: dockTop(p.insetBottom) }]}>
      <View style={x.deck} onLayout={e => p.onHeight?.(e.nativeEvent.layout.height)}>
        {p.status === 'ON_BREAK' ? (
          <>
            <BloomKey big label="Tiếp tục làm việc" onPress={p.onResume} loading={p.resuming} disabled={!p.resumeOpen} />
            <BloomKey tone="bad" label={endLabel || 'Kết thúc ca'} onPress={p.onConfirmEnd} disabled={p.ending} a11y="Kết thúc ca" />
          </>
        ) : (
          <>
            <BloomKey big icon={Camera} label="Chụp ảnh check-in" onPress={p.onCheckin} disabled={p.checkinBlocked} a11y="Check In hiện trường" />
            {p.locked ? null : (
              <View style={s.keyRow}>
                <BloomKey big tone="plain" label="Tạm rời ca" onPress={p.onBreak} loading={p.breaking} disabled={!p.online} style={s.grow} />
                <View style={s.grow}>
                  {/* the break by hand: half a row wrapped it as "Giữ để kết thúc" over a lone "ca" */}
                  <HoldPlate skin={END} label={endLabel || 'Giữ để\nkết thúc ca'} onComplete={p.onEnd} onActivate={p.onConfirmEnd} disabled={p.ending} accessibilityLabel="Kết thúc ca"
                    accessibilityHint="Giữ nút khoảng 1 giây để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />
                </View>
              </View>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const x = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  hero: { minHeight: 0, gap: 4 },
  pill: { alignSelf: 'flex-start' },
  pin: { position: 'absolute', left: 0, right: 0 },
  // the round white plate the keys float on (a lift shadow, no ring), as Hôm nay's deck was
  deck: { gap: 8, marginHorizontal: 12, marginBottom: 8, padding: 10, borderRadius: 46, backgroundColor: B.float, ...B.glass,
    shadowColor: B.shadow, shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
});
