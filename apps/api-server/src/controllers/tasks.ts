import { Request, Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { AuthorizationService } from '../services/AuthorizationService';
import { updateTaskStatusSchema, updateTaskPointStatusSchema } from '../utils/validation';

export const getTasks = async (req: AuthorizedRequest, res: Response) => {
  const { userId } = req.params;
  const authUser = req.authUser;
  
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Use AuthorizationService for scope check instead of manual role check.
  // Use tracking.view as a proxy permission for tasks since tasks.view is missing.
  const authService = new AuthorizationService();
  try {
    const canView = await authService.canAccessResource(authUser, 'tracking.view', 'User', userId);
    if (!canView) {
      return res.status(403).json({ error: 'Forbidden: Outside of allowed scope or missing permission' });
    }
    const tasks = await prisma.task.findMany({
      where: { 
        assignedTo: userId,
        organizationId: authUser.organizationId 
      },
      include: { points: true },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json(tasks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
};

export const updateTaskStatus = async (req: AuthorizedRequest, res: Response) => {
  const { taskId } = req.params;
  const authUser = req.authUser;
  
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const parsed = updateTaskStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task status' });
  }
  const { status } = parsed.data;

  try {
    const task = await prisma.task.findUnique({ where: { id: taskId } });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    
    // Quick ownership/org check
    if (task.organizationId !== authUser.organizationId || task.assignedTo !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const updatedTask = await prisma.task.update({
      where: { id: taskId },
      data: { status }
    });
    res.json(updatedTask);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update task status' });
  }
};

export const updateTaskPointStatus = async (req: AuthorizedRequest, res: Response) => {
  const { pointId } = req.params;
  const authUser = req.authUser;
  
  if (!authUser) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const parsed = updateTaskPointStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task point status' });
  }
  const { status } = parsed.data;

  try {
    const point = await prisma.taskPoint.findUnique({ 
      where: { id: pointId },
      include: { task: true }
    });
    if (!point) return res.status(404).json({ error: 'TaskPoint not found' });
    
    // Quick ownership/org check
    if (point.task.organizationId !== authUser.organizationId || point.task.assignedTo !== authUser.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const updatedPoint = await prisma.taskPoint.update({
      where: { id: pointId },
      data: { status }
    });
    res.json(updatedPoint);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update task point status' });
  }
};
