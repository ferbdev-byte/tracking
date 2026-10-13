/**
 * Cấu hình chỉ số mục tiêu KPI cho Dashboard FieldPulse.
 * 
 * LƯU Ý QUAN TRỌNG:
 * Các hằng số dưới đây là giá trị mặc định tạm thời để hiển thị trên giao diện theo dõi,
 * CHƯA PHẢI MỤC TIÊU CHÍNH THỨC của tổ chức/doanh nghiệp.
 * 
 * Đề xuất tương lai: Khi cần tùy biến động theo từng tổ chức hoặc chi nhánh,
 * có thể lưu và tải từ bảng cấu hình hệ thống `systemSetting` hiện có trong cơ sở dữ liệu.
 */

/**
 * Mục tiêu tỷ lệ chuyên cần mặc định tạm thời (%)
 * (mặc định, chưa phải mục tiêu chính thức)
 */
export const DEFAULT_ATTENDANCE_TARGET_PERCENT = 90;

/**
 * Mục tiêu tỷ lệ đi làm đúng giờ mặc định tạm thời (%)
 * (mặc định, chưa phải mục tiêu chính thức)
 */
export const DEFAULT_ON_TIME_TARGET_PERCENT = 95;

/**
 * Mục tiêu tỷ lệ kết nối GPS trực tuyến trong ca mặc định tạm thời (%)
 * (mặc định, chưa phải mục tiêu chính thức)
 */
export const DEFAULT_LIVE_SIGNAL_TARGET_PERCENT = 85;

/**
 * Format nhãn hiển thị mục tiêu thống nhất trên toàn bộ giao diện UI
 * Luôn hiển thị theo định dạng: "Mục tiêu: X%"
 */
export function formatKpiTargetLabel(percent: number): string {
  return `Mục tiêu: ${percent}%`;
}
