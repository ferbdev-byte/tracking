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

export const cleanOldDataSchema = z.object({
  days: z.preprocess((val) => (val === '' || val === null || val === undefined ? NaN : Number(val)), z.number().min(90, 'Dữ liệu phải lưu trữ ít nhất 90 ngày').max(3650, 'Days must be less than 3650')),
});
