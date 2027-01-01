import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionStub, { stubInk, stubInkMuted, stubMain, stubMark, stubSlide } from '../home/ActionStub';
import SlideToStart from '../home/SlideToStart';
import HoldPlate from '../home/HoldPlate';
import { Button, HeroFigure, LivePulse } from '../ui';
import PearlRing from '../ui/PearlRing';
import { theme, dockTop, slab, stateBlocks, UI_KIEU } from '../../theme';
import { ringModel } from '../../utils/homeToday';

// B240c kiểu C: the stub is the top of the forest slab, full width and run on under the tab bar (as on Hôm nay); the time
// worked is set at the smaller 68 px figure so the slab leaves the route in view.
// Kiểu D · Vòng Ngọc (B270): the stub is the state's block (forest in shift, pale gold on a break) with the day ring beside
// the time worked; the shift ends with the quiet hold, so the screen's one pearl stays with Check-in on the page.
const KIEU_C = UI_KIEU === 'c', KIEU_D = UI_KIEU === 'd';

/** Words for the latest fix's speed (m/s, as the phone reports it); empty when the phone gave none. */
export function motionLine(speed?: number | null) {
  if (speed == null || !Number.isFinite(speed) || speed < 0) return '';
  return speed >= 1 ? `Đang di chuyển · ${Math.round(speed * 3.6)} km/h` : 'Đang đứng yên';
}

/**
 * The bottom sheet of Theo dõi (đề xuất B240, 25/12/2026): the same cobalt action stub as Hôm nay, pinned in the thumb zone
 * above the dock. It says the state and how the phone is moving, carries the time worked as the screen's big figure, and
 * the one action: "Trượt để kết thúc ca" in shift (the slide is the confirmation; a screen reader's tap still asks first;
 * kiểu D holds instead, "Giữ để kết thúc ca"), "Tiếp tục làm việc" on a break. After the 17:30 cut-off it only shows the time.
 */
export default function ShiftAction({ status, elapsed, speed, paused, locked, ending, endingLabel, resumeOpen, resuming, insetBottom, shiftStart, onEnd, onConfirmEnd, onResume, onHeight }: {
  status: string; elapsed: string; speed?: number | null; paused: boolean; locked: boolean;
  ending: boolean; endingLabel?: string; resumeOpen: boolean; resuming: boolean; insetBottom: number;
  /** Kiểu D: when the shift started (ms), where the day ring's worked span begins; without it the ring starts at 07:30. */
  shiftStart?: number | null;
  onEnd: () => void; onConfirmEnd: () => void; onResume: () => void; onHeight?: (height: number) => void;
}) {
  const onBreak = status === 'ON_BREAK';
  const live = !onBreak && !paused;
  const state = onBreak ? 'Đang tạm nghỉ' : status === 'OVERTIME' ? 'Đang tăng ca' : 'Đang trong ca';
  const moving = onBreak ? '' : paused ? 'Tạm dừng ghi vị trí' : motionLine(speed);
  const [hms, secs] = [elapsed.slice(0, -3), elapsed.slice(-3)];
  const tone = KIEU_D ? stateBlocks[onBreak ? 'pause' : 'live'] : null;
  const day = tone ? ringModel(status, Date.now(), status === 'OVERTIME', shiftStart) : null;
  const head = <View style={s.head}>
    <LivePulse live={live} color={tone ? tone.accent : stubMark} size={8} />
    <Text style={[s.headText, tone && { color: tone.on }]} numberOfLines={2}>{moving ? `${state} · ${moving}` : state}</Text>
  </View>;
  return <View pointerEvents="box-none" style={[KIEU_C ? s.slab : s.pin, { bottom: dockTop(insetBottom) + (KIEU_C ? -slab.overlap : 8) }]}>
    <ActionStub shape={onBreak ? 'resume' : locked ? 'locked' : 'end'} live={live} head={head} onHeight={onHeight} style={KIEU_C ? s.slabRoom : undefined} fill={tone?.bg}>
      <View style={day ? s.beside : undefined}>
        <View style={day ? s.grow : undefined} accessible accessibilityLabel={`Thời gian làm việc ${elapsed}`}>
          <Text style={[s.k, tone && { color: tone.onMuted }]}>Thời gian làm việc</Text>
          <HeroFigure value={hms} tail={secs} color={tone ? tone.on : stubInk} tailColor={tone ? tone.onMuted : stubInkMuted} size={KIEU_C || KIEU_D ? 'sm' : 'lg'} />
        </View>
        {day && tone ? <PearlRing size={64} stroke={9} from={day.from} to={day.to} rest={[day.lunchFrom, day.lunchTo]} track={tone.track} fill={tone.accent} pearl={tone.accent} ground={tone.bg} /> : null}
      </View>
      {onBreak ? <Button title="Tiếp tục làm việc" variant={KIEU_D ? 'primary' : stubMain} pearl={KIEU_D} size="lg" onPress={onResume} loading={resuming} disabled={!resumeOpen} accessibilityLabel="Tiếp tục làm việc" />
        : locked ? null
        : KIEU_D ? <HoldPlate tone="band" block="live" label={ending ? endingLabel || 'Đang kết thúc ca...' : 'Giữ để kết thúc ca'} sub={ending ? undefined : 'Giữ nút khoảng 1 giây'} onComplete={onEnd} onActivate={onConfirmEnd}
          disabled={ending} accessibilityLabel="Kết thúc ca" accessibilityHint="Giữ nút khoảng 1 giây để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />
        : <SlideToStart ground={stubSlide} label={ending ? endingLabel || 'Đang kết thúc ca...' : 'Trượt để kết thúc ca'} onComplete={onEnd} onActivate={onConfirmEnd}
          disabled={ending} accessibilityLabel="Kết thúc ca" accessibilityHint="Trượt hết thanh để kết thúc ca; với trình đọc màn hình, app hỏi lại trước khi kết thúc" />}
    </ActionStub>
  </View>;
}

const t = theme.typography;
const s = StyleSheet.create({
  pin: { position: 'absolute', left: KIEU_D ? 16 : 12, right: KIEU_D ? 16 : 12 },
  slab: { position: 'absolute', left: 0, right: 0 },
  slabRoom: { paddingBottom: slab.overlap },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  headText: { ...t.bodyStrong, color: stubInk, flex: 1 },
  k: { ...t.caption, color: stubInkMuted },
  // D: the time worked on the left, the day ring on the right
  beside: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1, minWidth: 0 },
});
