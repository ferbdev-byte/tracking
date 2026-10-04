import { Request, Response } from 'express';
import { prisma } from '../db';
import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthorizedRequest } from '../middleware/authorization';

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
      { userId: user.id, role: effectiveRole },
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
