import React from 'react';
import { Staff, Lead, Property, Booking, ActivityLog, FollowUpSchedule, Branch } from './types';
import { ensureTodayAnd24HourLeads } from './leadRouting';

const poojaImg = new URL('./Pooja.jpeg', import.meta.url).href;
const shubhamImg = new URL('./shubham.jpeg', import.meta.url).href;
const nandaniImg = new URL('./Nandani.jpeg', import.meta.url).href;
const yogeshImg = new URL('./Yogesh.jpeg', import.meta.url).href;
const shashankImg = new URL('./Shashank.jpeg', import.meta.url).href;
const nileshImg = new URL('./Nilesh.jpeg', import.meta.url).href;
const naveenImg = new URL('./naveen.jpeg', import.meta.url).href;
const vaibhaviImg = new URL('./vaibhavi.jpeg', import.meta.url).href;

import { getInitialPasswordHash, migrateStaffMember, migrateStaffList } from './auth/passwordService';

/**
 * DEPRECATED: Plain text passwords are no longer stored or exposed in Growmore CRM.
 * All staff credentials are stored strictly as bcrypt hashes via passwordService.
 */
export function getEmployeePassword(_identifier: string): string {
  // Plain text passwords are no longer accessible
  return '';
}

export function createInitialsAvatar(name: string, bgHex: string = '00AFD1'): string {
  const initials = name
    .trim()
    .split(' ')
    .map(p => p[0])
    .filter(Boolean)
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="grad_${initials}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#${bgHex}" />
        <stop offset="100%" stop-color="#090d16" />
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="32" fill="url(#grad_${initials})" />
    <circle cx="64" cy="64" r="54" fill="none" stroke="#${bgHex}" stroke-width="2.5" stroke-opacity="0.4" />
    <text x="64" y="74" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="44" font-weight="800" fill="#ffffff" text-anchor="middle">${initials}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const INITIAL_BRANCHES: Branch[] = [
  {
    id: 'br_boisar',
    name: 'Boisar',
    branchHeadId: 'emp_3',
    headName: 'Pooja Pandey',
    phone: '+91 79728 89852',
    email: 'pooja.pandey@growmore.com',
    address: 'Shop 12-15, GrowMore Complex, Station Road, Boisar West - 401501',
    targetSales: 50000000,
    achievedSales: 42000000,
    status: 'Active',
  },
  {
    id: 'br_saphale',
    name: 'Saphale',
    branchHeadId: 'emp_6',
    headName: 'Nandani Yadav',
    phone: '+91 72195 75370',
    email: 'nandani.yadav@growmore.com',
    address: 'Plot 4, Market Hub, Station Highway, Saphale East - 401102',
    targetSales: 45000000,
    achievedSales: 35000000,
    status: 'Active',
  },
  {
    id: 'br_palghar',
    name: 'Palghar',
    branchHeadId: 'emp_5',
    headName: 'Shubham Pandey',
    phone: '+91 87882 80377',
    email: 'shubham.pandey@growmore.com',
    address: '3rd Floor, GrowMore Trade Center, Mahim Road, Palghar West - 401404',
    targetSales: 50000000,
    achievedSales: 46000000,
    status: 'Active',
  },
  {
    id: 'br_virar',
    name: 'Virar',
    branchHeadId: 'emp_4',
    headName: 'Arvind Sharma',
    phone: '+91 80073 66707',
    email: 'arvind.sharma@growmore.com',
    address: 'Suite 201, Royal Heights, Bolinj Naka, Virar West - 401303',
    targetSales: 50000000,
    achievedSales: 39000000,
    status: 'Active',
  }
];

export const RAW_STAFF_LIST: Staff[] = [
  {
    id: 'emp_1',
    name: 'Sandeep Sharma',
    avatar: createInitialsAvatar('Sandeep Sharma', '00AFD1'),
    email: 'sandeep.sharma@growmore.com',
    phone: '+91 91582 56144',
    department: 'Management',
    designation: 'MD & CEO',
    role: 'Super Admin',
    status: 'Active',
    joiningDate: '2023-01-01',
    location: 'Head Office',
    idNo: '-',
    salesTarget: 100000000,
    salesAchieved: 85000000,
  },
  {
    id: 'emp_2',
    name: 'Hemlata Sharma',
    avatar: createInitialsAvatar('Hemlata Sharma', '8B5CF6'),
    email: 'hemlata.sharma@growmore.com',
    phone: '+91 74988 98723',
    department: 'Management',
    designation: 'Director',
    role: 'Director',
    status: 'Active',
    joiningDate: '2023-01-01',
    location: 'Head Office',
    idNo: '-',
    salesTarget: 80000000,
    salesAchieved: 65000000,
  },
  {
    id: 'emp_3',
    name: 'Pooja Pandey',
    avatar: poojaImg,
    email: 'pooja.pandey@growmore.com',
    phone: '+91 79728 89852',
    department: 'Sales',
    designation: 'Branch Head Boisar',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-01-15',
    location: 'Boisar',
    idNo: '1',
    targetLeads: 50,
    completedLeads: 42,
    salesTarget: 50000000,
    salesAchieved: 42000000,
  },
  {
    id: 'emp_4',
    name: 'Arvind Sharma',
    avatar: createInitialsAvatar('Arvind Sharma', '6366F1'),
    email: 'arvind.sharma@growmore.com',
    phone: '+91 80073 66707',
    department: 'Sales',
    designation: 'Branch Head Virar',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-02-01',
    location: 'Virar',
    idNo: '2',
    targetLeads: 50,
    completedLeads: 38,
    salesTarget: 50000000,
    salesAchieved: 39000000,
  },
  {
    id: 'emp_5',
    name: 'Shubham Pandey',
    avatar: shubhamImg,
    email: 'shubham.pandey@growmore.com',
    phone: '+91 87882 80377',
    department: 'Sales',
    designation: 'Branch Head Palghar',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-02-15',
    location: 'Palghar',
    idNo: '3',
    targetLeads: 50,
    completedLeads: 45,
    salesTarget: 50000000,
    salesAchieved: 46000000,
  },
  {
    id: 'emp_6',
    name: 'Nandani Yadav',
    avatar: nandaniImg,
    email: 'nandani.yadav@growmore.com',
    phone: '+91 72195 75370',
    department: 'Sales',
    designation: 'Branch Head Saphale',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-03-01',
    location: 'Saphale',
    idNo: '4',
    targetLeads: 45,
    completedLeads: 36,
    salesTarget: 45000000,
    salesAchieved: 35000000,
  },
  {
    id: 'emp_7',
    name: 'Yogesh Sharma',
    avatar: yogeshImg,
    email: 'yogesh.sharma@growmore.com',
    phone: '+91 90265 55199',
    department: 'Sales',
    designation: 'Sales Head',
    role: 'Sales Manager',
    status: 'Active',
    joiningDate: '2024-03-10',
    location: 'Boisar',
    idNo: '5',
    targetLeads: 60,
    completedLeads: 52,
    salesTarget: 60000000,
    salesAchieved: 54000000,
  },
  {
    id: 'emp_8',
    name: 'Shashank Tiwari',
    avatar: shashankImg,
    email: 'shashank.tiwari@growmore.com',
    phone: '+91 91721 44932',
    department: 'Sales',
    designation: 'Sales Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-04-01',
    location: 'Palghar',
    idNo: '6',
    targetLeads: 40,
    completedLeads: 31,
    salesTarget: 30000000,
    salesAchieved: 26000000,
  },
  {
    id: 'emp_9',
    name: 'Nitu Rajbhar',
    avatar: createInitialsAvatar('Nitu Rajbhar', '10B981'),
    email: 'nitu.rajbhar@growmore.com',
    phone: '+91 89833 55700',
    department: 'Telecalling',
    designation: 'Telecalling Head',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-04-15',
    location: 'Palghar',
    idNo: '7',
    targetLeads: 80,
    completedLeads: 71,
  },
  {
    id: 'emp_10',
    name: 'Nilesh Bhagat',
    avatar: nileshImg,
    email: 'nilesh.bhagat@growmore.com',
    phone: '+91 93565 81472',
    department: 'Sales',
    designation: 'Sales Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-05-01',
    location: 'Virar',
    idNo: '8',
    targetLeads: 40,
    completedLeads: 28,
    salesTarget: 30000000,
    salesAchieved: 22000000,
  },
  {
    id: 'emp_11',
    name: 'Sneha Tiwari',
    avatar: createInitialsAvatar('Sneha Tiwari', 'F43F5E'),
    email: 'sneha.tiwari@growmore.com',
    phone: '+91 90963 87318',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-05-15',
    location: 'Saphale',
    idNo: '9',
    targetLeads: 70,
    completedLeads: 58,
  },
  {
    id: 'emp_12',
    name: 'Tanvi Jadhav',
    avatar: createInitialsAvatar('Tanvi Jadhav', 'F59E0B'),
    email: 'tanvi.jadhav@growmore.com',
    phone: '+91 89834 95386',
    department: 'Sales',
    designation: 'Telecaller & Sales Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-06-01',
    location: 'Palghar',
    idNo: '10',
    targetLeads: 40,
    completedLeads: 33,
    salesTarget: 25000000,
    salesAchieved: 20000000,
  },
  {
    id: 'emp_13',
    name: 'Gaurav Sharma',
    avatar: createInitialsAvatar('Gaurav Sharma', '3B82F6'),
    email: 'gaurav.sharma@growmore.com',
    phone: '+91 84464 16632',
    department: 'Sales',
    designation: 'Business D. Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-06-15',
    location: 'Boisar',
    idNo: '11',
    targetLeads: 35,
    completedLeads: 25,
    salesTarget: 25000000,
    salesAchieved: 18000000,
  },
  {
    id: 'emp_14',
    name: 'Naveen Padihar',
    avatar: naveenImg,
    email: 'naveen.padihar@growmore.com',
    phone: '+91 88303 07448',
    department: 'Sales',
    designation: 'Business D. Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-07-01',
    location: 'Palghar',
    idNo: '12',
    targetLeads: 35,
    completedLeads: 22,
    salesTarget: 25000000,
    salesAchieved: 15000000,
  },
  {
    id: 'emp_15',
    name: 'Pinki Sahani',
    avatar: createInitialsAvatar('Pinki Sahani', 'EC4899'),
    email: 'pinki.sahani@growmore.com',
    phone: '+91 95556 49088',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-07-15',
    location: 'Palghar',
    idNo: '13',
    targetLeads: 60,
    completedLeads: 48,
  },
  {
    id: 'emp_16',
    name: 'Vaibhavi Mehar',
    avatar: vaibhaviImg,
    email: 'vaibhavi.mehar@growmore.com',
    phone: '+91 77559 05504',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-08-01',
    location: 'Virar',
    idNo: '14',
    targetLeads: 60,
    completedLeads: 44,
  },
  {
    id: 'emp_17',
    name: 'Devanshi Dhotre',
    avatar: createInitialsAvatar('Devanshi Dhotre', '14B8A6'),
    email: 'devanshi.dhotre@growmore.com',
    phone: '+91 82910 48094',
    department: 'Sales',
    designation: 'Telecaller & Sales Executive',
    role: 'Sales Executive',
    status: 'Active',
    joiningDate: '2024-08-15',
    location: 'Virar',
    idNo: '15',
    targetLeads: 40,
    completedLeads: 29,
    salesTarget: 20000000,
    salesAchieved: 14000000,
  },
  {
    id: 'emp_18',
    name: 'Puspa Gupta',
    avatar: createInitialsAvatar('Puspa Gupta', 'F97316'),
    email: 'puspa.gupta@growmore.com',
    phone: '+91 72494 20348',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-09-01',
    location: 'Boisar',
    idNo: '16',
    targetLeads: 50,
    completedLeads: 39,
  },
  {
    id: 'emp_19',
    name: 'Sonal Rana',
    avatar: createInitialsAvatar('Sonal Rana', '7C3AED'),
    email: 'sonal.rana@growmore.com',
    phone: '+91 72081 79647',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-09-15',
    location: 'Virar',
    idNo: '17',
    targetLeads: 50,
    completedLeads: 36,
  },
  {
    id: 'emp_accounts',
    name: 'Nandani Jha',
    avatar: createInitialsAvatar('Nandani Jha', '10B981'),
    email: 'accounts@growmore.com',
    phone: '+91 98200 11223',
    department: 'Accounts & Finance',
    designation: 'Accounts Manager',
    role: 'Accountant',
    status: 'Active',
    joiningDate: '2024-01-01',
    location: 'Head Office',
    idNo: '99',
    salesTarget: 0,
    salesAchieved: 0,
    targetLeads: 0,
    completedLeads: 0,
  },
  {
    id: 'emp_21',
    name: 'Khushi Singh',
    avatar: createInitialsAvatar('Khushi Singh', 'D97706'),
    email: 'khushi.singh@growmore.com',
    phone: '+91 96963 15855',
    department: 'Telecalling',
    designation: 'Telecaller',
    role: 'Telecaller',
    status: 'Active',
    joiningDate: '2024-10-15',
    location: 'Palghar',
    idNo: '18',
    targetLeads: 50,
    completedLeads: 32,
  }
];

export const INITIAL_STAFF: Staff[] = RAW_STAFF_LIST.map(st => migrateStaffMember({
  ...st,
  targetLeads: 0,
  completedLeads: 0,
  salesTarget: 0,
  salesAchieved: 0,
  passwordHash: getInitialPasswordHash(st.email || st.id || st.name),
  mustChangePassword: false
}));

export const INITIAL_LEADS: Lead[] = [];

export const INITIAL_PROPERTIES: Property[] = [
  // Block A (Apartments)
  { id: 'prop_A101', block: 'Block A', unitNo: '101', type: '2 BHK', area: '1,150 sq.ft.', floor: 1, facing: 'East', price: 9500000, status: 'Booked', builder: 'GrowMore Developers', features: ['Pool View', 'Covered Parking', 'RERA Approved'] },
  { id: 'prop_A102', block: 'Block A', unitNo: '102', type: '3 BHK', area: '1,650 sq.ft.', floor: 1, facing: 'West', price: 13500000, status: 'Available', builder: 'GrowMore Developers', features: ['Garden View', 'Vastu Compliant', 'Dual Balcony'] },
  { id: 'prop_A201', block: 'Block A', unitNo: '201', type: '2 BHK', area: '1,150 sq.ft.', floor: 2, facing: 'East', price: 9700000, status: 'Available', builder: 'GrowMore Developers', features: ['Pool View', 'Covered Parking', 'Elevator Access'] },
  { id: 'prop_A202', block: 'Block A', unitNo: '202', type: '3 BHK', area: '1,650 sq.ft.', floor: 2, facing: 'North', price: 13800000, status: 'Hold', builder: 'GrowMore Developers', features: ['Clubhouse Facing', 'Semi-furnished', 'Premium Flooring'] },
  { id: 'prop_A301', block: 'Block A', unitNo: '301', type: '2 BHK', area: '1,150 sq.ft.', floor: 3, facing: 'East', price: 9900000, status: 'Available', builder: 'GrowMore Developers', features: ['Sea-breeze View', 'Solar backup', 'Smart Lock'] },
  { id: 'prop_A302', block: 'Block A', unitNo: '302', type: '4 BHK', area: '2,400 sq.ft.', floor: 3, facing: 'North-East', price: 21000000, status: 'Available', builder: 'GrowMore Developers', features: ['Penthouse style', 'Terrace access', '3 Parking slots', 'Luxury Fittings'] },

  // Block B (Apartments)
  { id: 'prop_B101', block: 'Block B', unitNo: '101', type: '1 BHK', area: '680 sq.ft.', floor: 1, facing: 'South', price: 5800000, status: 'Available', builder: 'GrowMore Developers', features: ['Compact design', 'Balcony Garden'] },
  { id: 'prop_B102', block: 'Block B', unitNo: '102', type: '2 BHK', area: '1,200 sq.ft.', floor: 1, facing: 'East', price: 10200000, status: 'Booked', builder: 'GrowMore Developers', features: ['Corner Unit', 'Main Road Access'] },
  { id: 'prop_B201', block: 'Block B', unitNo: '201', type: '1 BHK', area: '680 sq.ft.', floor: 2, facing: 'South', price: 5900000, status: 'Available', builder: 'GrowMore Developers', features: ['Solar ventilation', 'Laminated tiles'] },
  { id: 'prop_B202', block: 'Block B', unitNo: '202', type: '2 BHK', area: '1,200 sq.ft.', floor: 2, facing: 'East', price: 10400000, status: 'Available', builder: 'GrowMore Developers', features: ['High Ventilation', 'RERA Registered'] },

  // Block V (Villas & Land Plots)
  { id: 'prop_V12', block: 'Villa Greens', unitNo: 'Plot 12', type: 'Villa', area: '3,800 sq.ft.', floor: 0, facing: 'South', price: 42000000, status: 'Hold', builder: 'GrowMore Luxury Homes', features: ['Private Backyard', 'Independent Pool', 'Corner plot', 'Premium Italian Marble'] },
  { id: 'prop_V15', block: 'Villa Greens', unitNo: 'Plot 15', type: 'Villa', area: '4,200 sq.ft.', floor: 0, facing: 'East', price: 46000000, status: 'Available', builder: 'GrowMore Luxury Homes', features: ['South-East entry', 'Home Theatre room', 'Solar roof', 'Automation pre-installed'] }
];

export const INITIAL_BOOKINGS: Booking[] = [];

export const INITIAL_FOLLOW_UPS: FollowUpSchedule[] = [];

export const INITIAL_ACTIVITY_LOGS: ActivityLog[] = [];

export function getStoredStaffList(): Staff[] {
  if (typeof window === 'undefined') return INITIAL_STAFF;
  try {
    const deletedRaw = localStorage.getItem('boss_crm_deleted_staff_ids_v1');
    const deletedSet = new Set<string>(deletedRaw ? JSON.parse(deletedRaw) : []);
    const saved = localStorage.getItem('boss_crm_staff_v4');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return migrateStaffList(parsed).filter(s => s && !deletedSet.has(s.id));
      }
    }
    return INITIAL_STAFF.filter(s => s && !deletedSet.has(s.id));
  } catch (e) {
    return INITIAL_STAFF;
  }
}

export function useLiveStaff(overrideStaff?: Staff[]): Staff[] {
  const [storedStaff, setStoredStaff] = React.useState<Staff[]>(() =>
    overrideStaff && overrideStaff.length > 0 ? overrideStaff : getStoredStaffList()
  );

  React.useEffect(() => {
    if (overrideStaff && overrideStaff.length > 0) {
      setStoredStaff(overrideStaff);
      return;
    }
    const refresh = () => setStoredStaff(getStoredStaffList());
    refresh();
    window.addEventListener('growmore_staff_updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('growmore_staff_updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [overrideStaff]);

  return overrideStaff && overrideStaff.length > 0 ? overrideStaff : storedStaff;
}

export function updateStoredStaff(updated: Staff): void {
  try {
    const migrated = migrateStaffMember({
      ...updated,
      branch: updated.branch || updated.location
    });
    const idx = RAW_STAFF_LIST.findIndex(s => s.id === migrated.id || s.name.toLowerCase() === migrated.name.toLowerCase());
    if (idx !== -1) {
      RAW_STAFF_LIST[idx] = { ...RAW_STAFF_LIST[idx], ...migrated };
    }
    const initIdx = INITIAL_STAFF.findIndex(s => s.id === migrated.id || s.name.toLowerCase() === migrated.name.toLowerCase());
    if (initIdx !== -1) {
      INITIAL_STAFF[initIdx] = { ...INITIAL_STAFF[initIdx], ...migrated };
    }
    const saved = localStorage.getItem('boss_crm_staff_v4');
    let staffList: Staff[] = saved ? migrateStaffList(JSON.parse(saved)) : [...RAW_STAFF_LIST.map(migrateStaffMember)];
    const sIdx = staffList.findIndex(s => s.id === migrated.id || s.name.toLowerCase() === migrated.name.toLowerCase());
    if (sIdx !== -1) {
      staffList[sIdx] = { ...staffList[sIdx], ...migrated };
    } else {
      staffList.unshift(migrated);
    }
    localStorage.setItem('boss_crm_staff_v4', JSON.stringify(staffList));
    window.dispatchEvent(new CustomEvent('growmore_staff_updated', { detail: migrated }));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {
    console.error('Error updating stored staff:', e);
  }
}

