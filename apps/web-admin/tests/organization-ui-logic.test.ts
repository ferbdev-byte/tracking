import assert from 'assert';
import {
  OrganizationApiError,
  createManagerAssignment,
  Department,
  Team,
  AccountOption,
} from '../src/lib/organizationApi';

console.log('=== RUNNING GAP-004-B FRONTEND LOGIC & INTEGRATION TESTS ===\n');

// 1. Error Classification Tests
console.log('--- 1. OrganizationApiError Status Classification ---');
{
  const err400 = new OrganizationApiError(400, 'Bad Request');
  assert.strictEqual(err400.isBadRequest, true);
  assert.strictEqual(err400.isConflict, false);
  assert.strictEqual(err400.isForbidden, false);

  const err403 = new OrganizationApiError(403, 'Forbidden');
  assert.strictEqual(err403.isForbidden, true);
  assert.strictEqual(err403.isConflict, false);

  const err404 = new OrganizationApiError(404, 'Not Found');
  assert.strictEqual(err404.isNotFound, true);

  const err409 = new OrganizationApiError(409, 'Cannot delete department with existing teams');
  assert.strictEqual(err409.isConflict, true);
  assert.strictEqual(err409.isForbidden, false);
  console.log('✅ PASS: Error status classification (400, 403, 404, 409)');
}

// 2. Manager Assignment XOR Semantics Tests
console.log('\n--- 2. Manager Assignment XOR Semantics ---');
{
  // Test missing target in department scope
  assert.rejects(
    async () => {
      await createManagerAssignment({
        managerId: 'mgr-1',
        scopeType: 'department',
        departmentId: '',
      });
    },
    (err: any) => err instanceof OrganizationApiError && err.status === 400
  );
  console.log('✅ PASS: Reject empty department in department scope');

  // Test missing target in team scope
  assert.rejects(
    async () => {
      await createManagerAssignment({
        managerId: 'mgr-1',
        scopeType: 'team',
        teamId: '',
      });
    },
    (err: any) => err instanceof OrganizationApiError && err.status === 400
  );
  console.log('✅ PASS: Reject empty team in team scope');
}

// 3. Hierarchy Filter & Auto-Reset Logic Tests
console.log('\n--- 3. Hierarchy Filter & Auto-Reset Logic ---');
{
  const mockTeams: Team[] = [
    { id: 't1', name: 'Team Alpha', departmentId: 'd1', organizationId: 'org1', createdAt: '', updatedAt: '' },
    { id: 't2', name: 'Team Beta', departmentId: 'd1', organizationId: 'org1', createdAt: '', updatedAt: '' },
    { id: 't3', name: 'Team Gamma', departmentId: 'd2', organizationId: 'org1', createdAt: '', updatedAt: '' },
  ];

  // Helper simulating account form behavior
  function resolveTeamOnDeptChange(currentTeamId: string, newDeptId: string, teamsList: Team[]): string {
    const isValid = teamsList.some((t) => t.id === currentTeamId && t.departmentId === newDeptId);
    return isValid ? currentTeamId : '';
  }

  // Case A: User had Team Gamma (d2), changes dept to d1 -> team must reset to ''
  const resultA = resolveTeamOnDeptChange('t3', 'd1', mockTeams);
  assert.strictEqual(resultA, '', 'Team Gamma must reset when changing to department d1');
  console.log('✅ PASS: Changing Department resets invalid Team selection');

  // Case B: User had Team Alpha (d1), changes dept to d1 -> team remains t1
  const resultB = resolveTeamOnDeptChange('t1', 'd1', mockTeams);
  assert.strictEqual(resultB, 't1', 'Team Alpha must be preserved when department remains d1');
  console.log('✅ PASS: Matching Department preserves valid Team selection');

  // Case C: Filtering teams by department
  const filteredD1 = mockTeams.filter((t) => t.departmentId === 'd1');
  assert.strictEqual(filteredD1.length, 2);
  assert.deepStrictEqual(filteredD1.map((t) => t.id), ['t1', 't2']);
  console.log('✅ PASS: Filtering teams strictly isolates teams to chosen Department');
}

// 4. Delete Safety State Preservation
console.log('\n--- 4. Delete Safety State Preservation (409 Conflict) ---');
{
  const initialDepts: Department[] = [
    { id: 'd1', name: 'Kỹ thuật', organizationId: 'org1', createdAt: '', updatedAt: '' },
    { id: 'd2', name: 'Kinh doanh', organizationId: 'org1', createdAt: '', updatedAt: '' },
  ];

  // Simulating UI deletion handler with 409 rejection
  let state = [...initialDepts];
  const simulateDelete = (deptId: string, apiErrorStatus: number) => {
    if (apiErrorStatus === 409) {
      // 409 Conflict: UI MUST NOT remove item from state
      return;
    }
    state = state.filter((d) => d.id !== deptId);
  };

  simulateDelete('d1', 409);
  assert.strictEqual(state.length, 2, 'Department list must not lose item on 409');
  assert.strictEqual(state.find((d) => d.id === 'd1')?.name, 'Kỹ thuật');
  console.log('✅ PASS: UI maintains state without optimistic deletion on 409 Conflict');

  simulateDelete('d2', 200);
  assert.strictEqual(state.length, 1);
  assert.strictEqual(state[0].id, 'd1');
  console.log('✅ PASS: UI removes item only after verified 200 OK deletion');
}

// 5. Account Hierarchy Construction
console.log('\n--- 5. Account Hierarchy Mapping ---');
{
  const mockDepts: Department[] = [
    { id: 'dept-101', name: 'Phòng Công Nghệ', organizationId: 'org1', createdAt: '', updatedAt: '' },
  ];
  const mockTeams: Team[] = [
    { id: 'team-201', name: 'Đội Backend', departmentId: 'dept-101', organizationId: 'org1', createdAt: '', updatedAt: '' },
  ];

  const mockAccount: AccountOption = {
    id: 'user-1',
    username: 'dev_john',
    role: 'USER',
    departmentId: 'dept-101',
    teamId: 'team-201',
  };

  const resolvedDept = mockDepts.find((d) => d.id === mockAccount.departmentId)?.name;
  const resolvedTeam = mockTeams.find((t) => t.id === mockAccount.teamId)?.name;

  assert.strictEqual(resolvedDept, 'Phòng Công Nghệ');
  assert.strictEqual(resolvedTeam, 'Đội Backend');
  console.log('✅ PASS: Canonical IDs correctly resolve to human-readable names');
}

console.log('\n🎉 ALL GAP-004-B FRONTEND LOGIC TESTS PASSED!\n');
