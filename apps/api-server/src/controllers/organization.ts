import { Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthorizedRequest } from '../middleware/authorization';

const prisma = new PrismaClient();

export const getOrganization = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const organization = await prisma.organization.findUnique({
      where: { id: authUser.organizationId }
    });
    
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    
    res.json(organization);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateOrganization = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { name } = req.body;
    
    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'Organization name is required' });
    }
    
    const organization = await prisma.organization.update({
      where: { id: authUser.organizationId },
      data: { name }
    });
    
    res.json(organization);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
