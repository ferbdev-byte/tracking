import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';

export const getTeams = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const teams = await prisma.team.findMany({
      where: { organizationId: authUser.organizationId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(teams);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getTeam = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    
    const team = await prisma.team.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    
    if (!team) {
      return res.status(404).json({ error: 'Team not found' });
    }
    
    res.json(team);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createTeam = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { name, departmentId } = req.body;
    
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Team name is required' });
    }
    if (!departmentId) {
      return res.status(400).json({ error: 'Department ID is required' });
    }
    
    const dept = await prisma.department.findUnique({
      where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
    });
    
    if (!dept) {
      return res.status(400).json({ error: 'Invalid department' });
    }
    
    const team = await prisma.team.create({
      data: {
        name,
        departmentId,
        organizationId: authUser.organizationId
      }
    });
    
    logAuditEvent({ req, action: 'TEAM_CREATE', resourceType: 'Team', resourceId: team.id, metadata: { name: team.name, department: dept.name } });
    res.status(201).json(team);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateTeam = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { name } = req.body;
    
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Team name is required' });
    }
    
    const existing = await prisma.team.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Team not found' });
    }
    
    const team = await prisma.team.update({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } },
      data: { name }
    });
    
    logAuditEvent({ req, action: 'TEAM_UPDATE', resourceType: 'Team', resourceId: id, metadata: { before: existing.name, name: team.name } });
    res.json(team);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteTeam = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    
    const existing = await prisma.team.findUnique({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Team not found' });
    }
    
    const userCount = await prisma.user.count({
      where: { teamId: id, organizationId: authUser.organizationId }
    });
    if (userCount > 0) {
      return res.status(409).json({ error: 'Cannot delete team with assigned users' });
    }
    
    const managerCount = await prisma.managerAssignment.count({ where: { teamId: id, organizationId: authUser.organizationId } });
    if (managerCount > 0) {
      return res.status(409).json({ error: 'Cannot delete team with assigned managers' });
    }
    
    await prisma.team.delete({
      where: { id_organizationId: { id, organizationId: authUser.organizationId } }
    });
    
    logAuditEvent({ req, action: 'TEAM_DELETE', resourceType: 'Team', resourceId: id, metadata: { name: existing.name } });
    res.json({ message: 'Team deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
