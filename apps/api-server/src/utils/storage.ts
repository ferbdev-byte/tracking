import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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
    const targetPath = path.join(__dirname, '../../uploads', bucket, objectKey);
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

export const SALARY_STORAGE_BUCKET = process.env.SUPABASE_SALARY_BUCKET || 'salary-slips';

export const uploadSalarySlipBuffer = async (
  fileBuffer: Buffer,
  objectKey: string,
  mimeType: string
): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = path.join(__dirname, '../../uploads', SALARY_STORAGE_BUCKET, objectKey);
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

export const deleteSalarySlipObject = async (objectKey: string): Promise<void> => {
  return deleteStorageObject(SALARY_STORAGE_BUCKET, objectKey);
};

export const FUND_PROOF_STORAGE_BUCKET = process.env.SUPABASE_FUND_BUCKET || 'fund-proofs';

export const uploadFundProofBuffer = async (
  fileBuffer: Buffer,
  objectKey: string,
  mimeType: string
): Promise<void> => {
  if (process.env.TEST_MODE_MOCK_STORAGE === 'true') {
    const targetPath = path.join(__dirname, '../../uploads', FUND_PROOF_STORAGE_BUCKET, objectKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, fileBuffer);
    return;
  }

  if (!supabase) {
    throw new Error('Supabase Storage is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }

  const { error } = await supabase.storage
    .from(FUND_PROOF_STORAGE_BUCKET)
    .upload(objectKey, fileBuffer, {
      contentType: mimeType,
      upsert: false
    });

  if (error) {
    console.error('[storage] fund proof upload failed:', describeError(error));
    throw new Error(`Supabase fund proof upload failed: ${error.message}`);
  }
};

export const getFundProofSignedUrl = async (
  objectKey: string,
  expiresInSeconds: number = 600
): Promise<string> => {
  return getSignedUrl(FUND_PROOF_STORAGE_BUCKET, objectKey, expiresInSeconds);
};

export const deleteFundProofObject = async (objectKey: string): Promise<void> => {
  return deleteStorageObject(FUND_PROOF_STORAGE_BUCKET, objectKey);
};

