import { ErrorRequestHandler } from 'express';
import multer from 'multer';

// shortcut: one reason per multer code for every route here: all allow 5 MB a file, and a file under a field the route
// does not read also reads as "too many" (our apps never send one). Word them per route when a route differs.
const REASONS: Record<string, string> = {
  LIMIT_FILE_SIZE: 'Mỗi tệp tối đa 5 MB.',
  LIMIT_FILE_COUNT: 'Gửi quá số tệp cho phép.',
  LIMIT_UNEXPECTED_FILE: 'Gửi quá số tệp cho phép.',
};

// A fileFilter refusal the sender should read (a wrong file type): answered 400 with this message.
export const fileTypeError = (message: string) => Object.assign(new Error(message), { code: 'UPLOAD_FILE_TYPE' });

// multer's errors and fileFilter refusals are the sender's fault: a 400 with the reason. They used to reach Express's
// default handler (500 with an HTML page), which the phone's check-in queue retries without end. Other errors go on as before.
export const uploadErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ error: REASONS[error.code] ?? 'Tệp gửi lên không hợp lệ.' });
  if (error?.code === 'UPLOAD_FILE_TYPE') return res.status(400).json({ error: error.message });
  next(error);
};
