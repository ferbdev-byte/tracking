import { Request, Response } from 'express';
import { prisma } from '../db';
import { AuthContext } from '../middleware/authorization';

export const getGeofences = async (req: Request, res: Response) => {
  try {
    const auth = (req as any).authContext as AuthContext;
    const geofences = await prisma.geofence.findMany({
      where: { organizationId: auth.organizationId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(geofences);
  } catch (error) {
    console.error('[Geofences] Error fetching geofences:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createGeofence = async (req: Request, res: Response) => {
  try {
    const auth = (req as any).authContext as AuthContext;
    const { name, description, polygon, radius, centerLat, centerLng, isActive } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const geofence = await prisma.geofence.create({
      data: {
        organizationId: auth.organizationId,
        name,
        description,
        polygon,
        radius,
        centerLat,
        centerLng,
        isActive: isActive !== undefined ? isActive : true
      }
    });
    
    res.status(201).json(geofence);
  } catch (error) {
    console.error('[Geofences] Error creating geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateGeofence = async (req: Request, res: Response) => {
  try {
    const auth = (req as any).authContext as AuthContext;
    const { id } = req.params;
    const { name, description, polygon, radius, centerLat, centerLng, isActive } = req.body;
    
    // Check if exists and belongs to org
    const existing = await prisma.geofence.findUnique({ where: { id } });
    if (!existing || existing.organizationId !== auth.organizationId) {
      return res.status(404).json({ error: 'Geofence not found' });
    }

    const geofence = await prisma.geofence.update({
      where: { id },
      data: {
        name,
        description,
        polygon,
        radius,
        centerLat,
        centerLng,
        isActive
      }
    });
    
    res.json(geofence);
  } catch (error) {
    console.error('[Geofences] Error updating geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteGeofence = async (req: Request, res: Response) => {
  try {
    const auth = (req as any).authContext as AuthContext;
    const { id } = req.params;
    
    // Check if exists and belongs to org
    const existing = await prisma.geofence.findUnique({ where: { id } });
    if (!existing || existing.organizationId !== auth.organizationId) {
      return res.status(404).json({ error: 'Geofence not found' });
    }

    await prisma.geofence.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    console.error('[Geofences] Error deleting geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
