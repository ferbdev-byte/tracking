const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log("=== DB COUNTS & ORPHAN CHECKS ===");
  const counts = await prisma.$transaction([
    prisma.organization.count(),
    prisma.user.count(),
    prisma.location.count(),
    prisma.checkin.count(),
    prisma.attendance.count(),
    prisma.task.count()
  ]);
  console.log(`Counts: Org=${counts[0]}, Users=${counts[1]}, Locations=${counts[2]}, Checkins=${counts[3]}, Attendances=${counts[4]}, Tasks=${counts[5]}`);

  // Query 1: NOT NULL constraint check
  console.log("\n=== 1. NOT NULL VERIFICATION ===");
  const notNullCheck = await prisma.$queryRaw`
    SELECT table_name, column_name, is_nullable
    FROM information_schema.columns
    WHERE column_name = 'organizationId'
      AND table_schema = 'public'
      AND table_name IN ('User', 'Task', 'Location', 'Checkin', 'Attendance', 'Activity', 'Notification', 'AuditLog')
    ORDER BY table_name;
  `;
  console.log(notNullCheck);

  // Query 2: FK Verification
  console.log("\n=== 2. FK & COMPOSITE FK VERIFICATION ===");
  const fks = await prisma.$queryRaw`
    SELECT
      tc.table_name, 
      tc.constraint_name, 
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name 
    FROM 
      information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' 
      AND tc.table_name IN ('User', 'Team', 'ManagerAssignment')
    ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position;
  `;
  // Group FKs by constraint_name to display properly
  const groupedFks = {};
  fks.forEach(f => {
    if(!groupedFks[f.constraint_name]) {
      groupedFks[f.constraint_name] = {
        table: f.table_name,
        target_table: f.foreign_table_name,
        columns: [],
        target_columns: []
      };
    }
    groupedFks[f.constraint_name].columns.push(f.column_name);
    groupedFks[f.constraint_name].target_columns.push(f.foreign_column_name);
  });
  console.log(groupedFks);

  // Query 3: CHECK constraint verification
  console.log("\n=== 3. CHECK CONSTRAINT VERIFICATION ===");
  const checks = await prisma.$queryRaw`
    SELECT tc.table_name, tc.constraint_name, pg_get_constraintdef(c.oid) AS check_clause
    FROM information_schema.table_constraints tc
    JOIN pg_constraint c ON tc.constraint_name = c.conname
    WHERE tc.constraint_type = 'CHECK' AND tc.table_name = 'ManagerAssignment';
  `;
  console.log(checks);

  // Query 4: Role table verification
  console.log("\n=== 4. ROLE FIELD VERIFICATION ===");
  const roleFields = await prisma.$queryRaw`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name IN ('User', 'Role')
      AND column_name IN ('role', 'roleId', 'organizationId')
      AND table_schema = 'public'
    ORDER BY table_name, column_name;
  `;
  console.log(roleFields);

}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
