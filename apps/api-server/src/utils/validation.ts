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

// Fund Ledger Schemas (multipart form: mọi giá trị đều đến dạng string)
const MAX_FUND_AMOUNT = 1_000_000_000_000; // 1.000 tỷ VND
const toIntegerOrNull = (val: unknown) => {
  if (val === '' || val === null || val === undefined) return null;
  const cleaned = typeof val === 'string' ? val.replace(/[.,\s]/g, '') : val;
  return Number(cleaned);
};

const fundTypeSchema = z.enum(['IN', 'OUT'], { errorMap: () => ({ message: 'Loại giao dịch phải là THU hoặc CHI' }) });

export const createFundTransactionSchema = z.object({
  type: fundTypeSchema,
  categoryId: z.string({ required_error: 'Vui lòng chọn hạng mục' }).min(1, 'Vui lòng chọn hạng mục').max(255),
  amount: z.preprocess(
    toIntegerOrNull,
    z.number({ invalid_type_error: 'Vui lòng nhập số tiền' })
      .int('Số tiền phải là số nguyên (VND)')
      .positive('Số tiền phải lớn hơn 0')
      .max(MAX_FUND_AMOUNT, 'Số tiền vượt giới hạn cho phép')
  ),
  transactionDate: z.string().refine((val) => !isNaN(new Date(val).getTime()), 'Ngày giao dịch không hợp lệ')
    .refine((val) => new Date(val).getTime() <= Date.now() + 5 * 60 * 1000, 'Ngày giao dịch không được ở tương lai'),
  description: z.string().trim().min(1, 'Vui lòng nhập nội dung').max(500),
  recipientUserId: z.preprocess((val) => (val === '' ? null : val), z.string().max(255).nullable().optional()),
  recipientName: z.preprocess((val) => (val === '' ? null : val), z.string().trim().max(150).nullable().optional()),
  bankBalanceAfter: z.preprocess(
    toIntegerOrNull,
    z.number().int('Số dư ngân hàng phải là số nguyên (VND)')
      .min(-MAX_FUND_AMOUNT).max(MAX_FUND_AMOUNT).nullable().optional()
  ),
});

export const createFundCategorySchema = z.object({
  type: fundTypeSchema,
  name: z.string().trim().min(1, 'Vui lòng nhập tên hạng mục').max(60, 'Tên hạng mục tối đa 60 ký tự'),
});

export const updateFundCategorySchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên hạng mục').max(60, 'Tên hạng mục tối đa 60 ký tự').optional(),
  isActive: z.boolean().optional(),
}).refine((data) => data.name !== undefined || data.isActive !== undefined, 'Không có thay đổi nào');

export const voidFundTransactionSchema = z.object({
  reason: z.string().trim().min(3, 'Vui lòng nhập lý do hủy (ít nhất 3 ký tự)').max(500),
});

export const fundTransactionQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from phải có dạng YYYY-MM-DD').optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to phải có dạng YYYY-MM-DD').optional(),
  type: z.enum(['IN', 'OUT']).optional(),
  categoryId: z.string().max(255).optional(),
  includeVoided: z.enum(['true', 'false']).optional(),
});

export const timesheetQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Vui lòng cung cấp startDate và endDate (YYYY-MM-DD)'),
  department: z.string().optional(),
  userId: z.string().optional(),
});
