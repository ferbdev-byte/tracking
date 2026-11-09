import { getTrackingPolicy } from '../src/utils/trackingPolicy';

async function runMobileLifecycleTests() {
  console.log('================================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ POLICY VÀ TÍNH TOÁN CA LÀM MOBILE');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // NHÓM 1: TRACKING POLICY CA THƯỜNG (08:00 - 17:30)
  // ----------------------------------------------------
  console.log('📋 NHÓM 1: Chính sách tracking ca thường');
  const dMorningBefore = new Date('2026-10-25T07:15:00.000+07:00');
  const dWorkMorning = new Date('2026-10-25T09:30:00.000+07:00');
  const dLunch = new Date('2026-10-25T12:00:00.000+07:00');
  const dWorkAfternoon = new Date('2026-10-25T15:00:00.000+07:00');
  const dAfterWork = new Date('2026-10-25T17:30:00.000+07:00');
  const dEvening = new Date('2026-10-25T18:00:00.000+07:00');

  assert(getTrackingPolicy(dMorningBefore) === 'BEFORE_WORK', '1.1 Trước 07:30 trả về BEFORE_WORK');
  assert(getTrackingPolicy(dWorkMorning) === 'ALLOWED', '1.2 Lúc 09:30 trả về ALLOWED');
  assert(getTrackingPolicy(dLunch) === 'LUNCH_BREAK', '1.3 Nghỉ trưa 12:00 trả về LUNCH_BREAK');
  assert(getTrackingPolicy(dWorkAfternoon) === 'ALLOWED', '1.4 Chiều 15:00 trả về ALLOWED');
  assert(getTrackingPolicy(dAfterWork) === 'AFTER_WORK', '1.5 Đúng 17:30 trả về AFTER_WORK');
  assert(getTrackingPolicy(dEvening) === 'AFTER_WORK', '1.6 Lúc 18:00 trả về AFTER_WORK');

  // ----------------------------------------------------
  // NHÓM 2: TRACKING POLICY CA TĂNG CA (OVERTIME)
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 2: Chính sách tracking ca tăng ca (OVERTIME không còn kéo dài theo dõi sau 17:30)');
  assert(getTrackingPolicy(dAfterWork, 'OVERTIME') === 'AFTER_WORK', '2.1 Lúc 17:30 ca OVERTIME vẫn AFTER_WORK (OVERTIME không kéo dài theo dõi)');
  assert(getTrackingPolicy(dEvening, 'OVERTIME') === 'AFTER_WORK', '2.2 Lúc 18:00 ca OVERTIME vẫn AFTER_WORK');

  const dLateEvening = new Date('2026-10-25T21:45:00.000+07:00');
  const dCutoffOt = new Date('2026-10-25T22:00:00.000+07:00');
  const dPastCutoffOt = new Date('2026-10-25T22:15:00.000+07:00');

  assert(getTrackingPolicy(dLateEvening, 'OVERTIME') === 'AFTER_WORK', '2.3 Lúc 21:45 ca OVERTIME vẫn AFTER_WORK');
  assert(getTrackingPolicy(dCutoffOt, 'OVERTIME') === 'AFTER_WORK', '2.4 Đúng 22:00 ca OVERTIME chuyển sang AFTER_WORK');
  assert(getTrackingPolicy(dPastCutoffOt, 'OVERTIME') === 'AFTER_WORK', '2.5 Lúc 22:15 ca OVERTIME chuyển sang AFTER_WORK');

  // ----------------------------------------------------
  // NHÓM 3: TÍNH TOÁN ELAPSED TIME TRỪ THỜI GIAN BREAK
  // ----------------------------------------------------
  console.log('\n📋 NHÓM 3: Tính toán thời gian làm việc trừ các khoảng tạm rời ca');
  const shiftStartMs = new Date('2026-10-25T08:00:00.000+07:00').getTime();
  const sampleBreaks = [
    {
      startTime: '2026-10-25T10:00:00.000+07:00',
      endTime: '2026-10-25T10:20:00.000+07:00', // 20 phút
    },
    {
      startTime: '2026-10-25T12:00:00.000+07:00',
      endTime: '2026-10-25T12:40:00.000+07:00', // 40 phút
    }
  ];

  function calcElapsed(nowMs: number, startMs: number, breaksList: typeof sampleBreaks): number {
    let breakDurationMs = 0;
    for (const b of breaksList) {
      const bStart = new Date(b.startTime).getTime();
      const bEnd = b.endTime ? new Date(b.endTime).getTime() : nowMs;
      breakDurationMs += Math.max(0, bEnd - bStart);
    }
    return Math.max(0, nowMs - startMs - breakDurationMs);
  }

  // Tổng thời gian trôi qua từ 08:00 đến 13:00 là 5 giờ = 300 phút.
  // 2 break tổng cộng 60 phút = 1 giờ.
  // Thời gian làm việc thực tế phải là 4 giờ = 240 phút = 14,400,000 ms.
  const checkAt1300 = new Date('2026-10-25T13:00:00.000+07:00').getTime();
  const elapsedMs = calcElapsed(checkAt1300, shiftStartMs, sampleBreaks);
  assert(elapsedMs === 4 * 3600000, `3.1 Thời gian làm việc thực tế trừ 60 phút nghỉ là đúng 4 giờ (${elapsedMs / 3600000}h)`);

  // Break đang diễn ra (endTime = null)
  const ongoingBreak = [
    ...sampleBreaks,
    {
      startTime: '2026-10-25T13:00:00.000+07:00',
      endTime: null as any,
    }
  ];
  // Đến 13:15 -> break đang chạy thêm 15 phút, elapsed vẫn giữ nguyên 4 giờ
  const checkAt1315 = new Date('2026-10-25T13:15:00.000+07:00').getTime();
  const elapsedOngoing = calcElapsed(checkAt1315, shiftStartMs, ongoingBreak);
  assert(elapsedOngoing === 4 * 3600000, '3.2 Trong khi đang tạm rời ca, thời gian làm việc không bị tăng thêm');

  console.log('\n====================================================');
  console.log(`🏁 KẾT QUẢ KIỂM THỬ MOBILE: ${passed} PASS, ${failed} FAIL`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runMobileLifecycleTests().catch(err => {
  console.error('Unhandled error in mobile lifecycle tests:', err);
  process.exit(1);
});
