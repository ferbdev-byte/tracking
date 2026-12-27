import { z } from 'zod';

export const gpsSchema = z.object({
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined ? NaN : Number(val)), z.number().min(-90).max(90)),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined ? NaN : Number(val)), z.number().min(-180).max(180)),
  accuracy: z.preprocess((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null), z.number().min(0).nullable().optional()),
  speed: z.preprocess((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null), z.number().min(0).nullable().optional()),
  heading: z.preprocess((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null), z.number().min(0).nullable().optional()),
});

export const timeSchema = z.string().or(z.number()).or(z.date()).refine(val => {
  const date = new Date(val);
  return !isNaN(date.getTime());
}, 'Invalid date format')
.refine(val => {
  const date = new Date(val);
  const now = new Date();
  // Prevent future dates (allow 5 mins drift)
  const maxFuture = new Date(now.getTime() + 5 * 60 * 1000);
  return date <= maxFuture;
}, 'deviceTime cannot be in the future')
.refine(val => {
  const date = new Date(val);
  const now = new Date();
  // Prevent dates older than 30 days (offline retention policy)
  const minPast = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  return date >= minPast;
}, 'deviceTime is too old (max 30 days)');

export const locationItemSchema = gpsSchema.extend({
  eventId: z.string().max(255).optional().nullable(),
  userId: z.string().max(255),
  taskId: z.string().max(255).optional().nullable(),
  deviceTime: timeSchema,
});

export const locationBatchSchema = z.object({
  locations: z.array(locationItemSchema).min(1, 'Batch cannot be empty').max(100, 'Batch size exceeds limit of 100'),
});

export const checkinItemSchema = z.object({
  latitude: z.preprocess((val) => (val === '' || val === null || val === undefined ? null : Number(val)), z.number().min(-90).max(90).nullable().optional()),
  longitude: z.preprocess((val) => (val === '' || val === null || val === undefined ? null : Number(val)), z.number().min(-180).max(180).nullable().optional()),
  accuracy: z.preprocess((val) => (val !== undefined && val !== null && val !== '' ? Number(val) : null), z.number().min(0).nullable().optional()),
  type: z.string().optional(),
  eventId: z.string().max(255).optional().nullable(),
  userId: z.string().max(255),
  deviceTime: timeSchema,
});

export const checkinBatchSchema = z.object({
  checkins: z.array(checkinItemSchema).min(1, 'Batch cannot be empty').max(100, 'Batch size exceeds limit of 100'),
});

export const checkinSingleSchema = checkinItemSchema;

export const attendanceSchema = gpsSchema.extend({
  eventId: z.string().max(255).optional().nullable(),
  userId: z.string().max(255),
  deviceTime: timeSchema.optional(), // Can default to Date.now() if missing
  // B254: the Wi-Fi the phone is on. Lenient: a bad value is dropped, it never refuses the shift.
  wifi: z.object({ bssid: z.string().max(64).optional().nullable(), ssid: z.string().max(80).optional().nullable() }).optional().nullable().catch(undefined),
});

export const breakStartSchema = z.object({
  reason: z.string().max(255).optional().nullable(),
});

export const breakEndSchema = z.object({ deviceTime: timeSchema.optional() }).passthrough();

export const cleanOldDataSchema = z.object({
  days: z.preprocess((val) => (val === '' || val === null || val === undefined ? NaN : Number(val)), z.number().min(90, 'Dữ liệu phải lưu trữ ít nhất 90 ngày').max(3650, 'Days must be less than 3650')),
});

// Auth Schemas (strip unknown fields for 100% backward compatibility)
export const loginSchema = z.object({
  username: z.string().min(1, 'Vui lòng nhập tên đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  totpCode: z.string().max(32).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Thiếu thông tin mật khẩu'),
  newPassword: z.string().min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự'),
});

export const savePushTokenSchema = z.object({
  pushToken: z.string().trim().min(1, 'Push token is required').max(200),
});

export const updateProfileSchema = z.object({
  fullName: z.string().max(100).optional(),
  phone: z.string().max(20).optional().nullable(),
  email: z.string().email('Email không hợp lệ').max(100).optional().nullable().or(z.literal('')),
  position: z.string().max(100).optional().nullable(),
});

// Task Schemas
export const updateTaskStatusSchema = z.object({
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED'], {
    errorMap: () => ({ message: 'Trạng thái công việc không hợp lệ' })
  }),
});

export const createTasksSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên việc').max(200, 'Tên việc tối đa 200 ký tự'),
  description: z.string().trim().max(1000, 'Ghi chú tối đa 1000 ký tự').optional().nullable(),
  assigneeIds: z.array(z.string().min(1)).min(1, 'Chọn ít nhất một người').max(50, 'Tối đa 50 người một lần'),
  dueAt: z.string().datetime({ offset: true, message: 'Hạn không hợp lệ' }).optional().nullable(),
  requirePhoto: z.boolean().optional().default(false),
  points: z.array(z.object({
    name: z.string().trim().min(1, 'Nhập tên điểm').max(120, 'Tên điểm tối đa 120 ký tự'),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })).max(10, 'Tối đa 10 điểm cần đến').optional().default([]),
});

export const completeTaskSchema = z.object({
  note: z.string().trim().max(1000, 'Ghi chú tối đa 1000 ký tự').optional().nullable(),
});

export const updateTaskPointStatusSchema = z.object({
  status: z.enum(['PENDING', 'ARRIVED', 'COMPLETED'], {
    errorMap: () => ({ message: 'Trạng thái điểm công việc không hợp lệ' })
  }),
});

// Admin Query Schemas
export const dateQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Missing or invalid date parameter (YYYY-MM-DD)'),
});

export const timesheetQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)'),
  department: z.string().optional(),
  userId: z.string().optional(),
});
