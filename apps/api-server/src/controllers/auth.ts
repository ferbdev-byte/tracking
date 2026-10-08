import { Request, Response } from 'express';
import { prisma } from '../db';
import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthorizedRequest } from '../middleware/authorization';
import crypto from 'crypto';
import { sendMail } from '../utils/mailer';

export const login = async (req: Request, res: Response) => {
  const { username, password } = req.body;
  try {
    const user = await prisma.user.findUnique({ 
      where: { username },
      include: {
        rbacRole: true,
        orgDepartment: true,
        team: true,
        organization: true
      }
    });
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account has been disabled. Please contact your administrator.' });
    }

    let isValid = false;
    if (user.password.startsWith('$2')) {
      isValid = await bcrypt.compare(password, user.password);
    } else {
      isValid = (password === user.password);
      if (isValid) {
        // Upgrade legacy/plaintext password to bcrypt hash
        const upgraded = await bcrypt.hash(password, 10);
        await prisma.user.update({ where: { id: user.id }, data: { password: upgraded } }).catch(() => {});
      }
    }

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ error: 'Internal server error' });
    }

    const effectiveRole = user.rbacRole?.name || user.role;

    const token = jwt.sign(
      { userId: user.id, role: effectiveRole, username: user.username },
      secret,
      { expiresIn: '365d' }
    );

    res.json({
      token,
      user: { 
        id: user.id, 
        username: user.username, 
        fullName: user.fullName,
        role: effectiveRole,
        position: user.position,
        employeeCode: user.employeeCode,
        avatarUrl: user.avatarUrl,
        organizationId: user.organizationId,
        organizationName: user.organization?.name || null,
        departmentId: user.departmentId,
        departmentName: user.orgDepartment?.name || user.department || null,
        teamId: user.teamId,
        teamName: user.team?.name || null
      }
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getMe = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      include: {
        rbacRole: true,
        orgDepartment: true,
        team: true,
        organization: true
      }
    });

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: User not found' });
    }

    const effectiveRole = user.rbacRole?.name || user.role;

    res.json({ 
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        role: effectiveRole,
        position: user.position,
        employeeCode: user.employeeCode,
        organizationId: user.organizationId,
        organizationName: user.organization?.name || null,
        departmentId: user.departmentId,
        departmentName: user.orgDepartment?.name || user.department || null,
        teamId: user.teamId,
        teamName: user.team?.name || null
      } 
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateProfile = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { fullName, email, phone, avatarUrl, oldPassword, newPassword } = req.body;
    
    // Create an object to hold the fields we want to update
    const updateData: any = {};
    if (fullName !== undefined) updateData.fullName = fullName;
    if (email !== undefined) updateData.email = email;
    if (phone !== undefined) updateData.phone = phone;
    if (avatarUrl !== undefined) updateData.avatarUrl = avatarUrl;

    // Handle password change if requested
    if (oldPassword && newPassword) {
      const user = await prisma.user.findUnique({ where: { id: authUser.id } });
      if (!user) return res.status(404).json({ error: 'User not found' });
      
      let isOldPasswordValid = false;
      if (user.password.startsWith('$2')) {
        isOldPasswordValid = await bcrypt.compare(oldPassword, user.password);
      } else {
        isOldPasswordValid = (oldPassword === user.password);
      }
      
      if (!isOldPasswordValid) {
        return res.status(400).json({ error: 'Mật khẩu cũ không chính xác' });
      }
      
      updateData.password = await bcrypt.hash(newPassword, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id: authUser.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phone: true,
        avatarUrl: true,
        role: true,
        position: true,
        employeeCode: true
      }
    });

    res.json({ message: 'Cập nhật hồ sơ thành công', user: updatedUser });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật hồ sơ' });
  }
};

import { uploadAvatarToStorage } from '../utils/storage';

export const uploadMyAvatar = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const avatarUrl = await uploadAvatarToStorage(file.path, file.filename, file.mimetype);

    await prisma.user.update({
      where: { id: authUser.id },
      data: { avatarUrl }
    });

    res.json({ avatarUrl });
  } catch (error: any) {
    console.error('Error uploading avatar:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

export const savePushToken = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { pushToken } = req.body;
    
    if (!pushToken) {
      return res.status(400).json({ error: 'Push token is required' });
    }

    await prisma.user.update({
      where: { id: authUser.id },
      data: { pushToken }
    });

    res.json({ message: 'Push token saved successfully' });
  } catch (error: any) {
    console.error('Error saving push token:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const resetCodeRateLimit = new Map<string, number>();
const confirmRateLimit = new Map<string, { count: number, resetAt: number }>();

export const requestPasswordCode = async (req: AuthorizedRequest, res: Response) => {
  const userId = req.authUser!.id;
  const RESET_SECRET = process.env.RESET_SECRET || process.env.JWT_SECRET;
  if (!RESET_SECRET) return res.status(503).json({ error: 'Hệ thống chưa cấu hình' });

  const now = Date.now();
  const lastReq = resetCodeRateLimit.get(userId);
  if (lastReq && now - lastReq < 60000) {
    return res.status(429).json({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau 60 giây.' });
  }

  if (!process.env.MAIL_USER || !process.env.MAIL_APP_PASSWORD) {
    return res.status(503).json({ error: 'Hệ thống gửi email chưa được cấu hình' });
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.email) {
    return res.status(400).json({ error: 'Tài khoản chưa có email, liên hệ quản lý để cập nhật' });
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const exp = now + 10 * 60 * 1000;
  
  const hmac = crypto.createHmac('sha256', RESET_SECRET);
  const userPasswordSha = crypto.createHash('sha256').update(user.password).digest('hex');
  const sig = hmac.update(`${userId}.${code}.${exp}.${userPasswordSha}`).digest('base64url');

  try {
    await sendMail(user.email, 'Mã xác nhận đổi mật khẩu', `Mã của bạn là: ${code}`);
    resetCodeRateLimit.set(userId, now);
  } catch (err) {
    console.error('Mail error:', err);
    return res.status(503).json({ error: 'Không thể gửi email' });
  }

  const maskedEmail = user.email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => { 
    return gp1 + gp2.replace(/./g, '*') + gp3; 
  });

  res.json({
    resetToken: Buffer.from(`${exp}.${sig}`).toString('base64url'),
    maskedEmail
  });
};

export const confirmPasswordReset = async (req: AuthorizedRequest, res: Response) => {
  const userId = req.authUser!.id;
  const { code, newPassword, resetToken } = req.body;
  
  const RESET_SECRET = process.env.RESET_SECRET || process.env.JWT_SECRET;
  if (!RESET_SECRET) return res.status(503).json({ error: 'Hệ thống chưa cấu hình' });

  if (!code || !newPassword || !resetToken) {
    return res.status(400).json({ error: 'Thiếu thông tin' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 8 ký tự' });
  }

  const now = Date.now();
  const limit = confirmRateLimit.get(userId);
  if (limit && now < limit.resetAt) {
    if (limit.count >= 5) {
      return res.status(429).json({ error: 'Vượt quá số lần thử. Vui lòng thử lại sau 10 phút.' });
    }
  } else {
    confirmRateLimit.set(userId, { count: 0, resetAt: now + 10 * 60 * 1000 });
  }

  let decodedToken = '';
  try {
    decodedToken = Buffer.from(resetToken, 'base64url').toString('utf8');
  } catch(e) {
    return res.status(400).json({ error: 'Mã không đúng hoặc đã hết hạn' });
  }
  
  const parts = decodedToken.split('.');
  if (parts.length !== 2) return res.status(400).json({ error: 'Mã không đúng hoặc đã hết hạn' });
  const expStr = parts[0];
  const sig = parts[1];
  const exp = parseInt(expStr, 10);

  if (isNaN(exp) || now > exp) {
    return res.status(400).json({ error: 'Mã không đúng hoặc đã hết hạn' });
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  const userPasswordSha = crypto.createHash('sha256').update(user.password).digest('hex');
  const hmac = crypto.createHmac('sha256', RESET_SECRET);
  const expectedSig = hmac.update(`${userId}.${code}.${exp}.${userPasswordSha}`).digest('base64url');

  try {
    const expectedBuffer = Buffer.from(expectedSig);
    const providedBuffer = Buffer.from(sig);
    if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
      throw new Error('Invalid signature');
    }
  } catch (e) {
    const l = confirmRateLimit.get(userId)!;
    l.count++;
    return res.status(400).json({ error: 'Mã không đúng hoặc đã hết hạn' });
  }

  // Token is valid and signature matches. This inherently proves the code is correct.
  const upgraded = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: userId },
    data: { password: upgraded }
  });

  confirmRateLimit.delete(userId);

  res.json({ success: true });
};
