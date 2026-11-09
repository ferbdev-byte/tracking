import { prisma } from '../src/db';
import { closeShiftInTransaction, isShiftExpired } from '../src/utils/shiftExpiry';
jest.mock('../src/db', () => ({ prisma: { $transaction: jest.fn() } }));
jest.mock('../src/services/SocketService', () => ({ socketService: { emitToAuthorizedScope: jest.fn() } }));
const at = (time: string) => new Date(`2026-10-27T${time}+07:00`);
test('automatic lunch ends at13 even if afternoon confirmation is forgotten', async () => {
 const tx = { attendanceBreak: { findMany: jest.fn().mockResolvedValue([{id:'lunch',startTime:at('11:30:00')}]), updateMany: jest.fn().mockResolvedValue({count:1}) }, attendance: { updateMany: jest.fn().mockResolvedValue({count:1}) } };
 (prisma.$transaction as jest.Mock).mockImplementation(run=>run(tx));
 await closeShiftInTransaction({attendanceId:'dummy',endTime:at('17:30:00')});
 expect(tx.attendanceBreak.updateMany).toHaveBeenCalledWith({where:{id:'lunch',endTime:null},data:{endTime:at('13:00:00')}});
 expect(tx.attendance.updateMany).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({status:'ENDED',endTime:at('17:30:00')})}));
});
// Product decision 2026-11-03 (MOBILE-TARGET-IA §5.3): overtime is tracked until 22:00; a normal shift still ends at 17:30.
test('overtime cutoff is 22:00, normal shift cutoff stays 17:30',()=>{
 expect(isShiftExpired(at('08:00:00'),at('17:30:00'),'OVERTIME')).toBe(false);
 expect(isShiftExpired(at('08:00:00'),at('21:59:59'),'OVERTIME')).toBe(false);
 expect(isShiftExpired(at('08:00:00'),at('22:00:00'),'OVERTIME')).toBe(true);
 expect(isShiftExpired(at('08:00:00'),at('17:29:59'),'ACTIVE')).toBe(false);
 expect(isShiftExpired(at('08:00:00'),at('17:30:00'),'ACTIVE')).toBe(true);
});
