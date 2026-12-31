import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/** Local directory used by the mock storage; tests point it at a temp folder via TEST_MOCK_STORAGE_ROOT. */
const mockUploadsRoot = () => process.env.TEST_MOCK_STORAGE_ROOT || path.join(__dirname, '../../uploads');
/** A mock-storage file path that cannot climb out of the bucket's folder (an object key with ".." is refused). */
const mockObjectPath = (bucket: string, objectKey: string) => {
  const root = path.resolve(mockUploadsRoot(), bucket);
  const target = path.resolve(root, objectKey);
  if (!target.startsWith(root + path.sep)) throw new Error('Invalid storage object key.');
  return target;
};

let supabase: any = null;
if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey);
}

export function describeError(err: any): string {
  if (!err) return '';
  const traces = [];
  let current = err;
  for (let i = 0; i < 5; i++) {
    if (!current) break;
    traces.push(`[L${i}: ${current.name || 'Unknown'}|${current.code || 'NO_CODE'}|${current.message}]`);
    current = current.originalError || current.cause;
  }
  return traces.join(' -> ');
}

/**
 * Uploads a file to Supabase Storage. Throws an error if Supabase is not configured.
 */
export const uploadAvatarToStorage = async (filePath: string, filename: string, mimeType: string): Promise<string> => {
  if (!supabase) {
    // Delete the temp file to prevent disk leak
    try { fs.unlinkSync(filePath); } catch (e) {}
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY). Local fallback is disabled.');
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(filename, fileBuffer, {
        contentType: mimeType,
        upsert: true
      });
    
    if (error) {
      console.error('[storage] avatar upload failed:', describeError(error));
      throw new Error(`Supabase upload failed: ${error.message}`);
    }
    
    const { data: publicUrlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(filename);
      
    // Remove local temp file
    try {
      fs.unlinkSync(filePath);
    } catch (e) {
      console.warn('Failed to delete temp file:', e);
    }
    
    return publicUrlData.publicUrl + '?t=' + Date.now();
  } catch (err) {
    // Ensure temp file is removed even on error
    try { fs.unlinkSync(filePath); } catch (e) {}
    throw err;
  }
};

export const uploadCheckinPhotoBuffer = async (fileBuffer: Buffer, objectKey: string, mimeType: string): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = path.join(__dirname, '../../uploads/checkins', objectKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, fileBuffer);
    return;
  }

  if (!supabase) {
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }

  const { error } = await supabase.storage
    .from('checkins')
    .upload(objectKey, fileBuffer, {
      contentType: mimeType,
      upsert: true
    });
  
  if (error) {
    console.error('[storage] checkin upload failed:', describeError(error));
    throw new Error(`Supabase checkin upload failed: ${error.message}`);
  }
};

export const getSignedUrl = async (bucket: string, objectKey: string, expiresInSeconds: number): Promise<string> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    return `${API_URL}/api/v1/files/local/${bucket}/${objectKey}`;
  }

  if (!supabase) {
    throw new Error('Supabase Storage is not configured.');
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(objectKey, expiresInSeconds);

  if (error || !data) {
    console.error(`[storage] getSignedUrl failed: ${describeError(error)}`);
    throw new Error(`Failed to generate signed URL.`);
  }

  return data.signedUrl;
};

export const deleteStorageObject = async (bucket: string, objectKey: string): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = mockObjectPath(bucket, objectKey);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return;
  }

  if (!supabase) {
    return;
  }

  const { error } = await supabase.storage
    .from(bucket)
    .remove([objectKey]);

  if (error) {
    throw new Error(`Failed to delete storage object: ${error.message}`);
  }
};

const privateBuckets = new Set<string>();
/**
 * B266: a file nobody may open without a signed link. The bucket is created private on first use (never public: a bucket that
 * exists already public is refused rather than used).
 */
export const uploadPrivateFile = async (bucket: string, objectKey: string, fileBuffer: Buffer, mimeType: string): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = mockObjectPath(bucket, objectKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, fileBuffer);
    return;
  }
  if (!supabase) {
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }
  if (!privateBuckets.has(bucket)) {
    const { data } = await supabase.storage.getBucket(bucket);
    if (!data) {
      const { error } = await supabase.storage.createBucket(bucket, { public: false });
      if (error && !/exist/i.test(error.message || '')) throw new Error(`Supabase bucket create failed: ${error.message}`);
    } else if (data.public) {
      throw new Error(`Supabase bucket "${bucket}" is public; private files are not stored there.`);
    }
    privateBuckets.add(bucket);
  }
  const { error } = await supabase.storage.from(bucket).upload(objectKey, fileBuffer, { contentType: mimeType, upsert: false });
  if (error && !/exist/i.test(error.message || '')) {
    console.error('[storage] private upload failed:', describeError(error));
    throw new Error(`Supabase upload failed: ${error.message}`);
  }
};
/** B266: the bytes of a private file (the Host's contract reader gets them through its gate). */
export const downloadPrivateFile = async (bucket: string, objectKey: string): Promise<Buffer> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') return fs.readFileSync(mockObjectPath(bucket, objectKey));
  if (!supabase) throw new Error('Supabase Storage is not configured.');
  const { data, error } = await supabase.storage.from(bucket).download(objectKey);
  if (error || !data) throw new Error(`Supabase download failed: ${error?.message ?? 'no data'}`);
  return Buffer.from(await data.arrayBuffer());
};

export const SALARY_STORAGE_BUCKET = process.env.SUPABASE_SALARY_BUCKET || 'salary-slips';

export const uploadSalarySlipBuffer = async (
  fileBuffer: Buffer,
  objectKey: string,
  mimeType: string
): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = path.join(mockUploadsRoot(), SALARY_STORAGE_BUCKET, objectKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, fileBuffer);
    return;
  }

  if (!supabase) {
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }

  const { error } = await supabase.storage
    .from(SALARY_STORAGE_BUCKET)
    .upload(objectKey, fileBuffer, {
      contentType: mimeType,
      upsert: true
    });

  if (error) {
    console.error('[storage] salary slip upload failed:', describeError(error));
    throw new Error(`Supabase salary slip upload failed: ${error.message}`);
  }
};

export const getSalarySlipSignedUrl = async (
  objectKey: string,
  expiresInSeconds: number = 600
): Promise<string> => {
  return getSignedUrl(SALARY_STORAGE_BUCKET, objectKey, expiresInSeconds);
};

/**
 * True only when the object really exists in the salary bucket. Fails closed: when existence cannot be
 * established (storage not configured or the lookup errors) it throws instead of guessing.
 */
export const salarySlipObjectExists = async (objectKey: string): Promise<boolean> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const root = path.resolve(mockUploadsRoot(), SALARY_STORAGE_BUCKET);
    const target = path.resolve(root, objectKey);
    return (target === root || target.startsWith(root + path.sep)) && fs.existsSync(target) && fs.statSync(target).isFile();
  }
  if (!supabase) {
    throw new Error('Supabase Storage is not configured; cannot verify the file.');
  }
  const dir = path.posix.dirname(objectKey);
  const name = path.posix.basename(objectKey);
  const { data, error } = await supabase.storage.from(SALARY_STORAGE_BUCKET).list(dir === '.' ? '' : dir, { limit: 100, search: name });
  if (error) {
    console.error('[storage] salary slip existence check failed:', describeError(error));
    throw new Error('Không xác minh được file trong kho lưu trữ.');
  }
  return Array.isArray(data) && data.some((entry: any) => entry?.name === name);
};

export const deleteSalarySlipObject = async (objectKey: string): Promise<void> => {
  return deleteStorageObject(SALARY_STORAGE_BUCKET, objectKey);
};

