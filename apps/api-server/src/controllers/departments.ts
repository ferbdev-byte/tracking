import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';

export const getDepartments = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const departments = await prisma.department.findMany({
      where: { organizationId: authUser.organizationId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(departments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getDepartment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    
    const department = await prisma.department.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    
    if (!department) {
      return res.status(404).json({ error: 'Department not found' });
    }
    
    res.json(department);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createDepartment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { name } = req.body;
    
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Department name is required' });
    }
    
    const department = await prisma.department.create({
      data: {
        name,
        organizationId: authUser.organizationId
      }
    });
    
    logAuditEvent({ req, action: 'DEPARTMENT_CREATE', resourceType: 'Department', resourceId: department.id, metadata: { name: department.name } });
    res.status(201).json(department);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateDepartment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { name } = req.body;
    
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Department name is required' });
    }
    
    const existing = await prisma.department.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Department not found' });
    }
    
    const department = await prisma.department.update({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } },
      data: { name }
    });
    
    logAuditEvent({ req, action: 'DEPARTMENT_UPDATE', resourceType: 'Department', resourceId: id, metadata: { before: existing.name, name: department.name } });
    res.json(department);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteDepartment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    
    const existing = await prisma.department.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Department not found' });
    }
    
    const teamCount = await prisma.team.count({
      where: { departmentId: id, organizationId: authUser.organizationId }
    });
    if (teamCount > 0) {
      return res.status(409).json({ error: 'Cannot delete department with existing teams' });
    }
    
    const userCount = await prisma.user.count({
      where: { departmentId: id, organizationId: authUser.organizationId }
    });
    if (userCount > 0) {
      return res.status(409).json({ error: 'Cannot delete department with assigned users' });
    }
    
    const managerCount = await prisma.managerAssignment.count({
      where: { departmentId: id, organizationId: authUser.organizationId }
    });
    if (managerCount > 0) {
      return res.status(409).json({ error: 'Cannot delete department with assigned managers' });
    }
    
    await prisma.department.delete({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    
    logAuditEvent({ req, action: 'DEPARTMENT_DELETE', resourceType: 'Department', resourceId: id, metadata: { name: existing.name } });
    res.json({ message: 'Department deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
