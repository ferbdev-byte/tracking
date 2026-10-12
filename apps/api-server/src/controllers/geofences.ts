import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';

export const getGeofences = async (req: AuthorizedRequest, res: Response) => {
  try {
    const auth = req.authUser!;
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

export const createGeofence = async (req: AuthorizedRequest, res: Response) => {
  try {
    const auth = req.authUser!;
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
    
    logAuditEvent({
      req,
      action: 'GEOFENCE_CREATE',
      resourceType: 'Geofence',
      resourceId: geofence.id,
      metadata: { name: geofence.name, radius: geofence.radius }
    });

    res.status(201).json(geofence);
  } catch (error) {
    console.error('[Geofences] Error creating geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateGeofence = async (req: AuthorizedRequest, res: Response) => {
  try {
    const auth = req.authUser!;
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
    
    logAuditEvent({
      req,
      action: 'GEOFENCE_UPDATE',
      resourceType: 'Geofence',
      resourceId: id,
      metadata: { name: geofence.name, radius: geofence.radius, isActive: geofence.isActive }
    });

    res.json(geofence);
  } catch (error) {
    console.error('[Geofences] Error updating geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteGeofence = async (req: AuthorizedRequest, res: Response) => {
  try {
    const auth = req.authUser!;
    const { id } = req.params;
    
    // Check if exists and belongs to org
    const existing = await prisma.geofence.findUnique({ where: { id } });
    if (!existing || existing.organizationId !== auth.organizationId) {
      return res.status(404).json({ error: 'Geofence not found' });
    }

    await prisma.geofence.delete({ where: { id } });

    logAuditEvent({
      req,
      action: 'GEOFENCE_DELETE',
      resourceType: 'Geofence',
      resourceId: id,
      metadata: { name: existing.name }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('[Geofences] Error deleting geofence:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
