const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count({where:{createdById:null}}).then(console.log).finally(()=>p.$disconnect());
