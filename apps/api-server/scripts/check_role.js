const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.findFirst({where:{createdById:null}}).then(res => console.log(res.role)).finally(()=>p.$disconnect());
