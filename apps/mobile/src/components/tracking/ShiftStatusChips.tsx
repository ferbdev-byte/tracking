import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, ChipTone } from '../ui';
import { privacyDay, SHIFT_HOURS, SHIFT_TIMES, trackingWindowOpen } from '../../services/ShiftPrivacy';
import { getTrackingPolicy } from '../../utils/trackingPolicy';

export interface ShiftChipInput {
  status: string; now: number; overtimeStart: number | null;
  /** canCollectLocation() lúc này (gồm khung giờ, xác nhận chiều, tạm dừng của developer, cờ không cần ca). */
  collecting: boolean; devPaused: boolean; shiftless: boolean; hasLocation: boolean;
  online: boolean; pending: number;
}
type ChipSpec = { label: string; tone: ChipTone };

/** Ba chip trạng thái của Ca làm: GPS · đồng bộ/offline · khung riêng tư. Chỉ diễn giải, không quyết định ghi vị trí. */
export function shiftChips(i: ShiftChipInput): [ChipSpec, ChipSpec, ChipSpec] {
  const policy = getTrackingPolicy(i.now), open = ['ACTIVE', 'OVERTIME'].includes(i.status);
  const overtimeNow = policy === 'AFTER_WORK' && trackingWindowOpen(i.now, i.overtimeStart);
  let gps: ChipSpec;
  if (i.devPaused) gps = { label: 'GPS tạm dừng (Phòng kỹ thuật)', tone: 'warn' };
  else if (i.collecting) gps = !i.hasLocation && open ? { label: 'Đang chờ tín hiệu GPS', tone: 'warn' }
    : !open ? { label: 'GPS đang ghi · không cần ca', tone: 'ok' }
    : overtimeNow ? { label: `GPS đang ghi · tăng ca tới ${SHIFT_HOURS.overtimeEnd}`, tone: 'ok' } : { label: 'GPS đang ghi', tone: 'ok' };
  else if (i.status === 'ON_BREAK') gps = policy === 'LUNCH_BREAK' ? { label: 'GPS tạm dừng · nghỉ trưa', tone: 'mute' } : { label: 'GPS tạm dừng · tạm rời ca', tone: 'warn' };
  else if (open && policy === 'LUNCH_BREAK') gps = { label: 'GPS tạm dừng · nghỉ trưa', tone: 'mute' };
  else if (open && (policy === 'ALLOWED' || overtimeNow) && i.now >= privacyDay(i.now) + SHIFT_TIMES.afternoon) gps = { label: 'GPS tắt · chờ xác nhận chiều', tone: 'warn' };
  else if (open && policy === 'AFTER_WORK') gps = { label: `GPS đã dừng lúc ${i.overtimeStart == null ? SHIFT_HOURS.end : SHIFT_HOURS.overtimeEnd}`, tone: 'mute' };
  else if (i.status === 'ENDED') gps = { label: 'GPS tắt · ca đã kết thúc', tone: 'mute' };
  else if (policy !== 'ALLOWED') gps = { label: 'GPS tắt · ngoài khung giờ', tone: 'mute' };
  else gps = { label: i.shiftless ? 'GPS tắt · chưa đủ quyền vị trí' : 'GPS tắt · chưa vào ca', tone: 'mute' };

  const sync: ChipSpec = !i.online ? { label: `Ngoại tuyến${i.pending ? ` · ${i.pending} mục chờ đồng bộ` : ''}`, tone: 'warn' }
    : i.pending ? { label: `${i.pending} mục chờ đồng bộ`, tone: 'info' } : { label: 'Đã đồng bộ', tone: 'ok' };

  const privacy: ChipSpec = overtimeNow && open ? { label: `Tăng ca · khung GPS tới ${SHIFT_HOURS.overtimeEnd}`, tone: 'info' }
    : policy === 'ALLOWED' ? { label: 'Trong khung giờ riêng tư', tone: 'info' }
    : policy === 'LUNCH_BREAK' ? { label: `Nghỉ trưa ${SHIFT_HOURS.lunch}`, tone: 'mute' }
    : { label: `Ngoài khung giờ riêng tư (${SHIFT_HOURS.morning}, ${SHIFT_HOURS.afternoon})`, tone: 'mute' };
  return [gps, sync, privacy];
}

export default function ShiftStatusChips(props: ShiftChipInput) {
  return <View style={s.row} accessibilityRole="summary" accessibilityLabel="Trạng thái ghi nhận">
    {shiftChips(props).map(chip => <Chip key={chip.label} label={chip.label} tone={chip.tone} />)}
  </View>;
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 } });
