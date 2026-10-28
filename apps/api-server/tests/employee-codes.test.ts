import { employeeCodeChanges } from '../src/utils/employeeCodes';
test('normalizes casing while retaining digits and leading zeros', () => {
  expect(employeeCodeChanges([{ id: 'it', employeeCode: 'nv000025' }, { id: 'other', employeeCode: 'NV000033' }]))
    .toEqual([{ id: 'it', before: 'nv000025', after: 'NV000025' }]);
});
test('aborts on conflicting employee codes rather than changing identity mapping', () => {
  expect(() => employeeCodeChanges([{ id: 'a', employeeCode: 'nv000025' }, { id: 'b', employeeCode: 'NV000025' }]))
    .toThrow('EMPLOYEE_CODE_COLLISION');
});
