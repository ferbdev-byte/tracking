import { Response } from 'express';
import { socketService } from '../services/SocketService';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';

export const getManagerAssignments = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const assignments = await prisma.managerAssignment.findMany({
      where: { organizationId: authUser.organizationId },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
        department: { select: { id: true, name: true } },
        team: { select: { id: true, name: true } }
      }
    });
    res.json(assignments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createManagerAssignment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { managerId, departmentId, teamId } = req.body;
    
    if (!managerId) {
      return res.status(400).json({ error: 'Manager ID is required' });
    }
    
    if (departmentId && teamId) {
      return res.status(400).json({ error: 'Cannot assign both department and team in the same assignment' });
    }
    
    if (!departmentId && !teamId) {
      return res.status(400).json({ error: 'Must assign either department or team' });
    }
    
    if (authUser.id === managerId) {
      return res.status(403).json({ error: 'Cannot self-assign manager scope' });
    }
    
    const user = await prisma.user.findUnique({
      where: { id_organizationId: { id: managerId, organizationId: authUser.organizationId } }
    });
    
    if (!user) {
      return res.status(400).json({ error: 'Invalid manager' });
    }
    
    if (departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
      });
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department' });
      }
    }
    
    if (teamId) {
      const team = await prisma.team.findUnique({
        where: { id_organizationId: { id: teamId, organizationId: authUser.organizationId } }
      });
      if (!team) {
        return res.status(400).json({ error: 'Invalid team' });
      }
    }
    
    const assignment = await prisma.managerAssignment.create({
      data: {
        userId: managerId,
        departmentId: departmentId || null,
        teamId: teamId || null,
        organizationId: authUser.organizationId
      }
    });
    
    socketService.disconnectUserSockets(authUser.organizationId, managerId);
    res.status(201).json(assignment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteManagerAssignment = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    
    const existing = await prisma.managerAssignment.findFirst({
      where: { id, organizationId: authUser.organizationId }
    });
    
    if (!existing) {
      return res.status(404).json({ error: 'Manager assignment not found' });
    }
    
    if (authUser.id === existing.userId) {
      return res.status(403).json({ error: 'Cannot revoke your own manager scope' });
    }
    
    await prisma.managerAssignment.delete({
      where: { id }
    });
    
    socketService.disconnectUserSockets(existing.organizationId, existing.userId);
    res.json({ message: 'Manager assignment deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
