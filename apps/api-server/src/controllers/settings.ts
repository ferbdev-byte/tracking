import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { getIo } from '../index'; 
import { AuthorizedRequest } from '../middleware/authorization';

const prisma = new PrismaClient();

export const getSettings = async (req: AuthorizedRequest, res: Response) => {
  try {
    const organizationId = req.authUser?.organizationId;
    if (!organizationId) {
      return res.status(403).json({ error: 'Not associated with an organization' });
    }

    const settings = await prisma.systemSetting.findMany({
      where: { organizationId }
    });

    const settingsMap = settings.reduce((acc, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {} as Record<string, any>);

    res.json(settingsMap);
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateSettings = async (req: AuthorizedRequest, res: Response) => {
  try {
    const organizationId = req.authUser?.organizationId;
    if (!organizationId) {
      return res.status(403).json({ error: 'Not associated with an organization' });
    }

    const updates = req.body;
    const updatedKeys = Object.keys(updates);

    if (updatedKeys.length === 0) {
      return res.status(400).json({ error: 'No settings provided' });
    }

    await prisma.$transaction(
      updatedKeys.map(key => 
        prisma.systemSetting.upsert({
          where: {
            organizationId_key: {
              organizationId,
              key
            }
          },
          update: {
            value: updates[key]
          },
          create: {
            organizationId,
            key,
            value: updates[key]
          }
        })
      )
    );

    const io = getIo();
    if (io) {
      io.to(`org_${organizationId}`).emit('settings:updated', updates);
    }

    const settings = await prisma.systemSetting.findMany({
      where: { organizationId }
    });

    const settingsMap = settings.reduce((acc, curr) => {
      acc[curr.key] = curr.value;
      return acc;
    }, {} as Record<string, any>);

    res.json(settingsMap);
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
