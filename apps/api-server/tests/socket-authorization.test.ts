import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { io as Client, Socket as ClientSocket } from 'socket.io-client';
import { PrismaClient } from '@prisma/client';
import { SocketService } from '../src/services/SocketService';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();
const PORT = 4010; // Use a specific port for testing
let io: SocketIOServer;
let server: any;
let socketService: SocketService;

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';

const generateToken = (userId: string, role: string) => {
  return jwt.sign({ userId, role }, process.env.JWT_SECRET as string, { expiresIn: '1h' });
};

const waitForEvent = (socket: ClientSocket, event: string, timeout = 1000): Promise<any> => {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      resolve(null); // Return null instead of rejecting on timeout to check for "not received"
    }, timeout);

    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
};

  let orgA: any, orgB: any;
  let adminA: any, managerA: any, employeeA1: any, employeeA2: any;
  let adminB: any, managerB: any, employeeB: any;
  let deptA1: any, deptA2: any, teamA1: any;

  let clientAdminA: ClientSocket;
  let clientManagerA: ClientSocket;
  let clientEmployeeA1: ClientSocket;
  let clientEmployeeA2: ClientSocket;
  let clientAdminB: ClientSocket;

  const runTests = async () => {
    try {
      console.log('1. Setup Server...');
      server = createServer();
      io = new SocketIOServer(server);
      socketService = new SocketService(io);

      io.on('connection', (socket) => {
        console.log(`[Server] connection from ${socket.id}`);
        socketService.handleConnection(socket);
      });

      server.listen(PORT, '127.0.0.1');

      console.log('2. Setup Database Data...');
      const ts = Date.now();
      assertTestDbStillActive();
      orgA = await prisma.organization.create({ data: { name: `Org A ${ts}` } });
      orgB = await prisma.organization.create({ data: { name: `Org B ${ts}` } });

      deptA1 = await prisma.department.create({ data: { name: 'Dept A1', organizationId: orgA.id } });
      deptA2 = await prisma.department.create({ data: { name: 'Dept A2', organizationId: orgA.id } });
      teamA1 = await prisma.team.create({ data: { name: 'Team A1', organizationId: orgA.id, departmentId: deptA1.id } });

      const roleAdminA = await prisma.role.create({ data: { name: 'ADMIN', organizationId: orgA.id } });
      const roleManagerA = await prisma.role.create({ data: { name: 'MANAGER', organizationId: orgA.id } });
      const roleEmployeeA = await prisma.role.create({ data: { name: 'EMPLOYEE', organizationId: orgA.id } });
      const roleAdminB = await prisma.role.create({ data: { name: 'ADMIN', organizationId: orgB.id } });

      // Role code comes from User.role, not the RBAC name (0e6a4697 "Mã vai trò lấy từ User.role, không lấy tên vai RBAC"), so set it with roleId.
      adminA = await prisma.user.create({ data: { username: `adminA_${ts}`, password: 'x', organizationId: orgA.id, role: 'ADMIN', roleId: roleAdminA.id } });
      managerA = await prisma.user.create({ data: { username: `managerA_${ts}`, password: 'x', organizationId: orgA.id, role: 'MANAGER', roleId: roleManagerA.id } });
      employeeA1 = await prisma.user.create({ data: { username: `empA1_${ts}`, password: 'x', organizationId: orgA.id, role: 'EMPLOYEE', roleId: roleEmployeeA.id, departmentId: deptA1.id, teamId: teamA1.id } });
      employeeA2 = await prisma.user.create({ data: { username: `empA2_${ts}`, password: 'x', organizationId: orgA.id, role: 'EMPLOYEE', roleId: roleEmployeeA.id, departmentId: deptA2.id } });
      adminB = await prisma.user.create({ data: { username: `adminB_${ts}`, password: 'x', organizationId: orgB.id, role: 'ADMIN', roleId: roleAdminB.id } });

      await prisma.managerAssignment.create({
        data: { userId: managerA.id, organizationId: orgA.id, departmentId: deptA1.id }
      });

      console.log('3. Connect Clients...');
      clientAdminA = Client(`http://127.0.0.1:${PORT}`, { auth: { token: generateToken(adminA.id, 'ADMIN') }, forceNew: true });
      clientManagerA = Client(`http://127.0.0.1:${PORT}`, { auth: { token: generateToken(managerA.id, 'MANAGER') }, forceNew: true });
      clientEmployeeA1 = Client(`http://127.0.0.1:${PORT}`, { auth: { token: generateToken(employeeA1.id, 'EMPLOYEE') }, forceNew: true });
      clientEmployeeA2 = Client(`http://127.0.0.1:${PORT}`, { auth: { token: generateToken(employeeA2.id, 'EMPLOYEE') }, forceNew: true });
      clientAdminB = Client(`http://127.0.0.1:${PORT}`, { auth: { token: generateToken(adminB.id, 'ADMIN') }, forceNew: true });

      const connectClient = (client: any, name: string) => new Promise(resolve => {
        client.on('ready', () => {
          console.log(`${name} is ready and in rooms.`);
          resolve(true);
        });
        client.on('connect_error', (err: any) => {
          console.error(`${name} connection error:`, err);
          resolve(false);
        });
      });

      await Promise.all([
        connectClient(clientAdminA, 'AdminA'),
        connectClient(clientManagerA, 'ManagerA'),
        connectClient(clientEmployeeA1, 'EmployeeA1'),
        connectClient(clientEmployeeA2, 'EmployeeA2'),
        connectClient(clientAdminB, 'AdminB'),
      ]);

      console.log('All clients ready. Proceeding to tests.');

      console.log('--- TEST 1: Employee A1 Checkin ---');
      const pAdminA = waitForEvent(clientAdminA, 'new_checkin', 200);
      const pEmpA1 = waitForEvent(clientEmployeeA1, 'new_checkin', 200);
      const pEmpA2 = waitForEvent(clientEmployeeA2, 'new_checkin', 200);
      const pAdminB = waitForEvent(clientAdminB, 'new_checkin', 200);
      const pManagerA = waitForEvent(clientManagerA, 'new_checkin', 200);

      socketService.emitToAuthorizedScope('new_checkin', { data: 'checkin_A1' }, orgA.id, employeeA1.id, deptA1.id, teamA1.id);

      const resAdminA = await pAdminA;
      const resEmpA1 = await pEmpA1;
      const resEmpA2 = await pEmpA2;
      const resAdminB = await pAdminB;
      const resManagerA = await pManagerA;

      console.log({
        resAdminA: !!resAdminA,
        resEmpA1: !!resEmpA1,
        resEmpA2: !!resEmpA2,
        resAdminB: !!resAdminB,
        resManagerA: !!resManagerA
      });

      if (resAdminA && resEmpA1 && resManagerA && !resEmpA2 && !resAdminB) {
        console.log('✅ PASS: Event delivered correctly to Admin A, Employee A1, Manager A (Dept A1). Blocked from Emp A2 and Admin B.');
      } else {
        throw new Error('❌ FAIL: Leak detected or missing delivery in TEST 1');
      }

      console.log('--- TEST 2: Employee A2 Checkin (Dept A2) ---');
      const pManagerA2 = waitForEvent(clientManagerA, 'new_checkin', 200);
      const pAdminA2 = waitForEvent(clientAdminA, 'new_checkin', 200);

      socketService.emitToAuthorizedScope('new_checkin', { data: 'checkin_A2' }, orgA.id, employeeA2.id, deptA2.id, null);

      const resManagerA2 = await pManagerA2;
      const resAdminA2 = await pAdminA2;

      if (!resManagerA2 && resAdminA2) {
        console.log('✅ PASS: Manager A (Dept A1) blocked from Employee A2 (Dept A2) event. Admin A received it.');
      } else {
        throw new Error('❌ FAIL: Leak detected or missing delivery in TEST 2');
      }

      console.log('--- TEST 3: Unauthorized socket rejection ---');
      const badClient = Client(`http://127.0.0.1:${PORT}`, { forceNew: true });
      const rejected = await new Promise(resolve => {
        badClient.on('disconnect', () => resolve(true));
        setTimeout(() => resolve(false), 500);
      });

      if (rejected) {
        console.log('✅ PASS: Unauthorized socket disconnected immediately.');
      } else {
        throw new Error('❌ FAIL: Unauthorized socket remained connected.');
      }

      console.log('\n✅ ALL SOCKET TESTS PASSED');
    } catch (e) {
      console.error(e);
      process.exit(1);
    } finally {
      clientAdminA?.disconnect();
      clientManagerA?.disconnect();
      clientEmployeeA1?.disconnect();
      clientEmployeeA2?.disconnect();
      clientAdminB?.disconnect();
      io?.close();
      server?.close();
      await prisma.$disconnect();
    }
  };

  runTests();
