import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBulkTransferBranchOptions,
  buildBulkTransferLeadUpdates,
} from '../src/utils/bulkLeadTransferUtils';
import type { Lead, Staff } from '../src/types';

const mockStaff: Staff[] = [
  { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', location: 'Head Office', status: 'Active' } as any,
  { id: 'emp_3', name: 'Pooja Pandey', role: 'Branch Head', designation: 'Branch Head Boisar', location: 'Boisar', branch: 'Boisar', status: 'Active' } as any,
  { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Head', designation: 'Branch Head Virar', location: 'Virar', branch: 'Virar', status: 'Active' } as any,
  { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Head', designation: 'Branch Head Palghar', location: 'Palghar', branch: 'Palghar', status: 'Active' } as any,
  { id: 'emp_6', name: 'Nandani Yadav', role: 'Branch Head', designation: 'Branch Head Saphale', location: 'Saphale', branch: 'Saphale', status: 'Active' } as any,
  { id: 'emp_8', name: 'Shashank Tiwari', role: 'Sales Executive', location: 'Boisar', branch: 'Boisar', status: 'Active' } as any,
  { id: 'emp_9', name: 'Nitu Rajbhar', role: 'Telecaller', location: 'Palghar', branch: 'Palghar', status: 'Active' } as any,
  { id: 'emp_accounts', name: 'Nandani Jha', role: 'Accountant', department: 'Accounts', location: 'Palghar', status: 'Active' } as any,
];

const mockLeads: Lead[] = [
  { id: 'lead_1', displayId: '1', name: 'Dnyandeep Kadam', status: 'New Lead', assignedStaffId: 'emp_6', assignedTo: 'Nandani Yadav', branch: 'Saphale', changeLogs: [] } as any,
  { id: 'lead_2', displayId: '2', name: 'Yashaswi Pawar', status: 'New Lead', assignedStaffId: 'emp_3', assignedTo: 'Pooja Pandey', branch: 'Boisar', changeLogs: [] } as any,
  { id: 'lead_3', displayId: '3', name: 'Disha Nalavade', status: 'New Lead', assignedStaffId: 'emp_4', assignedTo: 'Arvind Sharma', branch: 'Virar', changeLogs: [] } as any,
];

test('buildBulkTransferBranchOptions maps all standard branches to their Branch Heads excluding Accountants', () => {
  const options = buildBulkTransferBranchOptions(mockStaff);
  const virar = options.find(o => o.branch === 'Virar');
  const boisar = options.find(o => o.branch === 'Boisar');
  const palghar = options.find(o => o.branch === 'Palghar');

  assert.equal(virar?.branchHead?.id, 'emp_4');
  assert.equal(boisar?.branchHead?.id, 'emp_3');
  assert.equal(boisar?.staffCount, 2); // Pooja + Shashank
  assert.equal(palghar?.branchHead?.id, 'emp_5');
  assert.equal(palghar?.staffCount, 2); // Shubham + Nitu (Accountant excluded)
});

test('buildBulkTransferLeadUpdates transfers selected leads to a target Branch cleanly', () => {
  const res = buildBulkTransferLeadUpdates({
    leads: mockLeads,
    selectedLeadIds: ['lead_1', '2'], // Supports both raw id and displayId selection
    staffList: mockStaff,
    mode: 'branch',
    targetBranch: 'Virar',
    actor: mockStaff[0],
  });

  assert.equal(res.transferredCount, 2);
  assert.equal(res.targetLabel, 'Virar Branch (Arvind Sharma)');
  assert.deepEqual(res.updatedLeads.map(l => l.id), ['lead_1', 'lead_2']);
  for (const updated of res.updatedLeads) {
    assert.equal(updated.branch, 'Virar');
    assert.equal(updated.assignedStaffId, 'emp_4');
    assert.equal(updated.assignedTo, 'Arvind Sharma');
    assert.equal((updated as any).isManuallyAssigned, true);
    assert.equal((updated as any).transferLocked, true);
    assert.equal(updated.changeLogs[0]?.action, 'Bulk Transferred to Branch');
  }
});

test('buildBulkTransferLeadUpdates transfers selected leads to an individual Employee cleanly', () => {
  const resExec = buildBulkTransferLeadUpdates({
    leads: mockLeads,
    selectedLeadIds: ['lead_1', 'lead_3'],
    staffList: mockStaff,
    mode: 'employee',
    targetStaffId: 'emp_8',
    actor: mockStaff[0],
  });

  assert.equal(resExec.transferredCount, 2);
  assert.equal(resExec.targetLabel, 'Shashank Tiwari (Boisar)');
  assert.equal(resExec.updatedLeads[0].assignedStaffId, 'emp_8');
  assert.equal(resExec.updatedLeads[0].assignedTo, 'Shashank Tiwari');
  assert.equal(resExec.updatedLeads[0].branch, 'Boisar');
  assert.equal((resExec.updatedLeads[0] as any).salesExecutiveStaffId, 'emp_8');
  assert.equal(resExec.updatedLeads[0].changeLogs[0]?.action, 'Bulk Transferred to Employee');

  const resTele = buildBulkTransferLeadUpdates({
    leads: mockLeads,
    selectedLeadIds: ['lead_2'],
    staffList: mockStaff,
    mode: 'employee',
    targetStaffId: 'emp_9',
    actor: mockStaff[0],
  });
  assert.equal(resTele.updatedLeads[0].assignedStaffId, 'emp_9');
  assert.equal((resTele.updatedLeads[0] as any).telecallerStaffId, 'emp_9');
  assert.equal(resTele.updatedLeads[0].branch, 'Palghar');
});
