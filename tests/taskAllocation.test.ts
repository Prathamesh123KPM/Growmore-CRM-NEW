import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Staff } from '../src/types';
import {
  TaskItem,
  canUserDeleteTask,
  canUserEditOrReassignTask,
  canUserViewTask,
  changeTaskStatus,
  createAllocatedTask,
  getAllowedTaskAssignees,
  isBranchHeadRelatedTask,
  isBranchHeadUser,
  isSuperAdminUser,
  mergeTasksCollections,
  sanitizeTaskList,
  updateAllocatedTask,
} from '../src/utils/taskAllocationUtils';

const TEST_STAFF: Staff[] = [
  {
    id: 'emp_1',
    name: 'Sandeep Sharma',
    avatar: '',
    email: 'sandeep.sharma@growmore.com',
    phone: '9158256144',
    department: 'Management',
    designation: 'MD & CEO',
    role: 'Super Admin',
    status: 'Active',
    joiningDate: '2023-01-01',
    location: 'Head Office',
    idNo: '-',
  },
  {
    id: 'emp_3',
    name: 'Pooja Pandey',
    avatar: '',
    email: 'pooja.pandey@growmore.com',
    phone: '7972889852',
    department: 'Sales',
    designation: 'Branch Head Boisar',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-01-15',
    location: 'Boisar',
    idNo: '1',
  },
  {
    id: 'emp_5',
    name: 'Shubham Pandey',
    avatar: '',
    email: 'shubham.pandey@growmore.com',
    phone: '8788280377',
    department: 'Sales',
    designation: 'Branch Head Palghar',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-02-15',
    location: 'Palghar',
    idNo: '3',
  },
  {
    id: 'emp_6',
    name: 'Nandani Yadav',
    avatar: '',
    email: 'nandani.yadav@growmore.com',
    phone: '7219575370',
    department: 'Sales',
    designation: 'Branch Head Saphale',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-03-01',
    location: 'Saphale',
    idNo: '4',
  },
  {
    id: 'emp_8',
    name: 'Shashank Tiwari',
    avatar: '',
    email: 'shashank.tiwari@growmore.com',
    phone: '9172144932',
    department: 'Sales',
    designation: 'Sales Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-04-01',
    location: 'Palghar',
    idNo: '6',
  },
  {
    id: 'emp_13',
    name: 'Gaurav Sharma',
    avatar: '',
    email: 'gaurav.sharma@growmore.com',
    phone: '8446416632',
    department: 'Sales',
    designation: 'Business D. Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-06-15',
    location: 'Boisar',
    idNo: '11',
  },
  {
    id: 'emp_inactive',
    name: 'Former Exec',
    avatar: '',
    email: 'former@growmore.com',
    phone: '9000000000',
    department: 'Sales',
    designation: 'Sales Executive',
    role: 'Sales Executive',
    status: 'Inactive',
    joiningDate: '2024-01-01',
    location: 'Boisar',
    idNo: '99',
  },
  {
    id: 'emp_acc',
    name: 'Nandani Jha',
    avatar: '',
    email: 'nandani.jha@growmore.com',
    phone: '9888888888',
    department: 'Accounts',
    designation: 'Accountant',
    role: 'Accountant',
    status: 'Active',
    joiningDate: '2024-05-01',
    location: 'Boisar',
    idNo: '18',
  },
];

const admin = TEST_STAFF[0];
const boisarHead = TEST_STAFF[1];
const palgharHead = TEST_STAFF[2];
const saphaleHead = TEST_STAFF[3];
const palgharExec = TEST_STAFF[4];
const boisarExec = TEST_STAFF[5];
const accountantNandani = TEST_STAFF[7];

test('Role checks distinguish Branch Head Nandani Yadav from Accountant Nandani Jha and exclude inactive staff', () => {
  assert.strictEqual(isSuperAdminUser(admin), true);
  assert.strictEqual(isBranchHeadUser(boisarHead), true);
  assert.strictEqual(isBranchHeadUser(saphaleHead), true);
  assert.strictEqual(isBranchHeadUser(accountantNandani), false);
  assert.strictEqual(isBranchHeadUser(boisarExec), false);

  const adminAssignees = getAllowedTaskAssignees(admin, TEST_STAFF);
  assert.strictEqual(adminAssignees.some(s => s.id === 'emp_inactive'), false);
  assert.ok(adminAssignees.some(s => s.id === 'emp_8'));

  const boisarAssignees = getAllowedTaskAssignees(boisarHead, TEST_STAFF);
  assert.deepStrictEqual(
    boisarAssignees.map(s => s.id).sort(),
    ['emp_13', 'emp_3']
  );

  const execAssignees = getAllowedTaskAssignees(palgharExec, TEST_STAFF);
  assert.deepStrictEqual(execAssignees.map(s => s.id), ['emp_8']);
});

test('Task creation assigns exact selected staff member and blocks unauthorized/inactive/duplicate assignments', () => {
  const res = createAllocatedTask(
    [],
    {
      title: 'Confirm site visit cab for Ravi',
      leadName: 'Ravi (#31221)',
      targetStaffId: 'emp_8',
      priority: 'High',
      dueDate: '2026-12-28',
      dueTime: '11:30',
      notes: 'Call before 10 AM',
    },
    admin,
    TEST_STAFF
  );

  assert.strictEqual(res.ok, true);
  assert.ok(res.task);
  assert.strictEqual(res.task!.assignedTo, 'Shashank Tiwari');
  assert.strictEqual(res.task!.assignedToId, 'emp_8');
  assert.strictEqual(res.task!.assignedBy, 'Sandeep Sharma');
  assert.strictEqual(res.task!.assignedById, 'emp_1');
  assert.strictEqual(res.task!.branch, 'Palghar');
  assert.strictEqual(res.task!.dueOn, '2026-12-28 at 11:30');

  // Duplicate active task is prevented
  const dupRes = createAllocatedTask(
    res.tasks,
    {
      title: 'confirm site visit cab for ravi',
      leadName: 'Ravi (#31221)',
      targetStaffId: 'emp_8',
      dueDate: '2026-12-28',
      dueTime: '11:30',
    },
    admin,
    TEST_STAFF
  );
  assert.strictEqual(dupRes.ok, false);
  assert.strictEqual(dupRes.duplicate, true);
  assert.strictEqual(dupRes.tasks.length, 1);

  // Branch Head in Boisar cannot allocate to Palghar executive or inactive user (never falls back to self!)
  const crossBranch = createAllocatedTask(
    res.tasks,
    {
      title: 'Cross branch attempt',
      targetStaffId: 'emp_8',
      dueDate: '2026-12-28',
    },
    boisarHead,
    TEST_STAFF
  );
  assert.strictEqual(crossBranch.ok, false);

  const inactiveAttempt = createAllocatedTask(
    res.tasks,
    {
      title: 'Inactive user attempt',
      targetStaffId: 'emp_inactive',
      dueDate: '2026-12-28',
    },
    admin,
    TEST_STAFF
  );
  assert.strictEqual(inactiveAttempt.ok, false);
});

test('Allocated tasks appear strictly for assigned user and authorized managers', () => {
  const step1 = createAllocatedTask(
    [],
    {
      title: 'Palghar booking follow-up',
      targetStaffId: 'emp_8',
      dueDate: '2026-12-29',
    },
    admin,
    TEST_STAFF
  );
  const step2 = createAllocatedTask(
    step1.tasks,
    {
      title: 'Boisar walkthrough prep',
      targetStaffId: 'emp_13',
      dueDate: '2026-12-29',
    },
    boisarHead,
    TEST_STAFF
  );

  const palgharTask = step2.tasks.find(t => t.assignedToId === 'emp_8')!;
  const boisarTask = step2.tasks.find(t => t.assignedToId === 'emp_13')!;

  // Assigned user sees own task, NOT other branch/colleague tasks
  assert.strictEqual(canUserViewTask(palgharTask, palgharExec, TEST_STAFF), true);
  assert.strictEqual(canUserViewTask(boisarTask, palgharExec, TEST_STAFF), false);

  // Authorized Branch Head sees their own branch tasks, NOT other branches
  assert.strictEqual(canUserViewTask(palgharTask, palgharHead, TEST_STAFF), true);
  assert.strictEqual(canUserViewTask(boisarTask, palgharHead, TEST_STAFF), false);
  assert.strictEqual(canUserViewTask(boisarTask, boisarHead, TEST_STAFF), true);
  assert.strictEqual(canUserViewTask(palgharTask, boisarHead, TEST_STAFF), false);

  // Admin sees all branches
  assert.strictEqual(canUserViewTask(palgharTask, admin, TEST_STAFF), true);
  assert.strictEqual(canUserViewTask(boisarTask, admin, TEST_STAFF), true);

  // Branch Head related check matches real Branch Head tasks only, not Accountant
  assert.strictEqual(isBranchHeadRelatedTask(boisarTask, TEST_STAFF), true);
  assert.strictEqual(
    isBranchHeadRelatedTask(
      {
        id: 'T-ACC',
        title: 'Invoice check',
        leadName: 'General Task',
        assignedTo: accountantNandani.name,
        assignedToId: accountantNandani.id,
        assignedBy: admin.name,
        assignedById: admin.id,
        status: 'Pending',
        priority: 'Low',
        createdOn: '26 Dec 2026',
        dueOn: '2026-12-29 at 11:00',
      },
      TEST_STAFF
    ),
    false
  );
});

test('Updating, reassignment, status changes, prerequisites, and permissions work accurately', () => {
  const first = createAllocatedTask(
    [],
    {
      title: 'Step 1 call',
      targetStaffId: 'emp_13',
      dueDate: '2026-12-29',
    },
    boisarHead,
    TEST_STAFF
  );
  const firstTask = first.task!;

  const second = createAllocatedTask(
    first.tasks,
    {
      title: 'Step 2 site visit',
      targetStaffId: 'emp_13',
      dueDate: '2026-12-30',
      prerequisiteTaskId: firstTask.id,
    },
    boisarHead,
    TEST_STAFF
  );
  const secondTask = second.task!;

  // Completing second task while prerequisite is pending is blocked
  const blocked = changeTaskStatus(second.tasks, secondTask.id, 'Completed');
  assert.strictEqual(blocked.ok, false);
  assert.strictEqual(blocked.blockedByPrerequisite?.id, firstTask.id);

  // Resolve prerequisite & complete
  const resolved = changeTaskStatus(second.tasks, secondTask.id, 'Completed', { resolvePrerequisite: true });
  assert.strictEqual(resolved.ok, true);
  const completedSecond = resolved.tasks.find(t => t.id === secondTask.id)!;
  assert.strictEqual(completedSecond.status, 'Completed');
  assert.ok(completedSecond.completedAt);

  // Reopening to In Progress clears completedAt
  const reopened = changeTaskStatus(resolved.tasks, secondTask.id, 'In Progress');
  assert.strictEqual(reopened.ok, true);
  const inProgressSecond = reopened.tasks.find(t => t.id === secondTask.id)!;
  assert.strictEqual(inProgressSecond.status, 'In Progress');
  assert.strictEqual(inProgressSecond.completedAt, undefined);

  // Reassign from Gaurav Sharma (Boisar exec) to Pooja Pandey (Boisar Head)
  const reassigned = updateAllocatedTask(
    reopened.tasks,
    secondTask.id,
    { targetStaffId: 'emp_3', title: 'Step 2 VIP site visit' },
    boisarHead,
    TEST_STAFF
  );
  assert.strictEqual(reassigned.ok, true);
  assert.strictEqual(reassigned.task!.assignedTo, 'Pooja Pandey');
  assert.strictEqual(reassigned.task!.assignedToId, 'emp_3');
  assert.strictEqual(reassigned.task!.title, 'Step 2 VIP site visit');

  // Regular staff cannot reassign or delete
  assert.strictEqual(canUserEditOrReassignTask(firstTask, boisarExec, TEST_STAFF), true);
  assert.strictEqual(canUserDeleteTask(firstTask, boisarExec, TEST_STAFF), false);
  const staffReassign = updateAllocatedTask(
    reassigned.tasks,
    firstTask.id,
    { targetStaffId: 'emp_3' },
    boisarExec,
    TEST_STAFF
  );
  assert.strictEqual(staffReassign.ok, false);
});

test('mergeTasksCollections prevents missing tasks and deduplicates/respects deleted tombstones', () => {
  const local: TaskItem[] = [
    {
      id: 'T-1',
      title: 'Local New Task',
      leadName: 'Lead A',
      assignedTo: 'Shashank Tiwari',
      assignedToId: 'emp_8',
      status: 'Pending',
      priority: 'High',
      createdOn: '26 Dec 2026',
      dueOn: '2026-12-27 at 11:00',
      updatedAt: '2026-12-26T10:00:00.000Z',
    },
    {
      id: 'T-2',
      title: 'Shared Task (Older Local)',
      leadName: 'Lead B',
      assignedTo: 'Gaurav Sharma',
      assignedToId: 'emp_13',
      status: 'Pending',
      priority: 'Medium',
      createdOn: '26 Dec 2026',
      dueOn: '2026-12-27 at 12:00',
      updatedAt: '2026-12-26T09:00:00.000Z',
    },
    // Legacy hardcoded demo ID must be stripped
    {
      id: 'T-101',
      title: 'Demo task',
      leadName: 'Demo',
      assignedTo: 'Nilesh Bhagat',
      assignedToId: 'emp_10',
      status: 'Pending',
      priority: 'High',
      createdOn: 'Jul 23, 2026',
      dueOn: 'Jul 24, 2026',
    },
  ];

  const remote: TaskItem[] = [
    {
      id: 'T-2',
      title: 'Shared Task (Completed Remotely)',
      leadName: 'Lead B',
      assignedTo: 'Gaurav Sharma',
      assignedToId: 'emp_13',
      status: 'Completed',
      priority: 'Medium',
      createdOn: '26 Dec 2026',
      dueOn: '2026-12-27 at 12:00',
      updatedAt: '2026-12-26T11:00:00.000Z',
    },
    {
      id: 'T-3',
      title: 'Admin Allocated Remote Task',
      leadName: 'Lead C',
      assignedTo: 'Shashank Tiwari',
      assignedToId: 'emp_8',
      status: 'Pending',
      priority: 'High',
      createdOn: '26 Dec 2026',
      dueOn: '2026-12-28 at 10:00',
      updatedAt: '2026-12-26T10:30:00.000Z',
    },
    {
      id: 'T-DELETED',
      title: 'Deleted task',
      leadName: 'Lead D',
      assignedTo: 'Shashank Tiwari',
      assignedToId: 'emp_8',
      status: 'Pending',
      priority: 'Low',
      createdOn: '26 Dec 2026',
      dueOn: '2026-12-28 at 10:00',
      updatedAt: '2026-12-26T10:30:00.000Z',
    },
  ];

  const cleanedLocal = sanitizeTaskList(local);
  assert.strictEqual(cleanedLocal.some(t => t.id === 'T-101'), false);

  const merged = mergeTasksCollections(local, remote, ['T-DELETED']);
  assert.deepStrictEqual(merged.map(t => t.id).sort(), ['T-1', 'T-2', 'T-3']);
  assert.strictEqual(merged.find(t => t.id === 'T-2')?.status, 'Completed');
});

test('UI, Dashboard, App notification & Server endpoints wire Task Allocation cleanly', () => {
  const root = process.cwd();
  const tasksPages = fs.readFileSync(path.join(root, 'src/pages/tasks/TasksPages.tsx'), 'utf8');
  const dashboardPages = fs.readFileSync(path.join(root, 'src/pages/dashboard/DashboardPages.tsx'), 'utf8');
  const dashboardView = fs.readFileSync(path.join(root, 'src/components/DashboardView.tsx'), 'utf8');
  const tasksView = fs.readFileSync(path.join(root, 'src/components/TasksView.tsx'), 'utf8');
  const appTsx = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
  const serverTs = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');

  assert.ok(tasksPages.includes('createAllocatedTask'));
  assert.ok(tasksPages.includes('updateAllocatedTask'));
  assert.ok(tasksPages.includes('openCreateOnMount'));
  assert.ok(tasksPages.includes('syncTasksToCloudAndServer'));
  assert.ok(!tasksView.includes("assignedToId: 'emp_2'"));
  assert.ok(dashboardPages.includes('scopedDashboardOpenTasks'));
  assert.ok(dashboardPages.includes("activeAgendaTab === 'tasks'"));
  assert.ok(dashboardView.includes('openAllocatedTasks'));
  assert.ok(appTsx.includes('subscribeCloudTasks'));
  assert.ok(appTsx.includes('assignedOpenTasks'));
  assert.ok(serverTs.includes("app.get('/api/tasks'"));
  assert.ok(serverTs.includes("app.post('/api/tasks'"));
  assert.ok(serverTs.includes("app.put('/api/tasks/:id'"));
  assert.ok(serverTs.includes("app.delete('/api/tasks/:id'"));
});
