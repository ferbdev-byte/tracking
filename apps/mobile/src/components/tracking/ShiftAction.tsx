import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionStub, { stubInk, stubInkMuted, stubMain, stubMark, stubSlide } from '../home/ActionStub';
import SlideToStart from '../home/SlideToStart';
import { Button, HeroFigure, LivePulse } from '../ui';
import { theme, dockTop } from '../../theme';

/** Words for the latest fix's speed (m/s, as the phone reports it); empty when the phone gave none. */
export function motionLine(speed?: number | null) {
  if (speed == null || !Number.isFinite(speed) || speed < 0) return '';
  return speed >= 1 ? `Đang di chuyển · ${Math.round(speed * 3.6)} km/h` : 'Đang đứng yên';
}

/**
 * The bottom sheet of Theo dõi (đề xuất B240, 25/12/2026): the same cobalt action stub as Hôm nay, pinned in the thumb zone
 * above the dock. It says the state and how the phone is moving, carries the time worked as the screen's big figure, and
 * the one action: "Trượt để kết thúc ca" in shift (the slide is the confirmation; a screen reader's tap still asks first),
 * "Tiếp tục làm việc" on a break. After the 17:30 cut-off it only shows the time.
 */
export default function ShiftAction({ status, elapsed, speed, paused, locked, ending, endingLabel, resumeOpen, resuming, insetBottom, onEnd, onConfirmEnd, onResume, onHeight }: {
  status: string; elapsed: string; speed?: number | null; paused: boolean; locked: boolean;
  ending: boolean; endingLabel?: string; resumeOpen: boolean; resuming: boolean; insetBottom: number;
  onEnd: () => void; onConfirmEnd: () => void; onResume: () => void; onHeight?: (height: number) => void;
}) {
  const onBreak = status === 'ON_BREAK';
  const live = !onBreak && !paused;
  const state = onBreak ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Đang tăng ca' : 'Đang trong ca';
  const moving = onBreak ? '' : paused ? 'Tạm dừng ghi vị trí' : motionLine(speed);
  const [hms, secs] = [elapsed.slice(0, -3), elapsed.slice(-3)];
  const head = <View style={s.head}>
    <LivePulse live={live} color={stubMark} size={8} />
    <Text style={s.headText} numberOfLines={2}>{moving ? `${state} · ${moving}` : state}</Text>
  </View>;
  return <View pointerEvents="box-none" style={[s.pin, { bottom: dockTop(insetBottom) + 8 }]}>
    <ActionStub shape={onBreak ? 'resume' : locked ? 'locked' : 'end'} live={live} head={head} onHeight={onHeight}>
      <View accessible accessibilityLabel={`Thời gian làm việc ${elapsed}`}>
        <Text style={s.k}>Thời gian làm việc</Text>
        <HeroFigure value={hms} tail={secs} color={stubInk} tailColor={stubInkMuted} />
      </View>
      {onBreak ? <Button title="Tiếp tục làm việc" variant={stubMain} size="lg" onPress={onResume} loading={resuming} disabled={!resumeOpen} accessibilityLabel="Tiếp tục làm việc" />
        : !locked && <SlideToStart ground={stubSlide} label={ending ? endingLabel || 'Đang kết thúc ca...' : 'Trượt để kết thúc ca'} onComplete={onEnd} onActivate={onConfirmEnd}
          disabled={ending} accessibilityLabel="Kết thúc ca" accessibilityHint="Trượt hết thanh để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />}
    </ActionStub>
  </View>;
}

const t = theme.typography;
const s = StyleSheet.create({
  pin: { position: 'absolute', left: 12, right: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  headText: { ...t.bodyStrong, color: stubInk, flex: 1 },
  k: { ...t.caption, color: stubInkMuted },
});
