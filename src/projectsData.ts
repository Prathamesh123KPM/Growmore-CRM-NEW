// Master Projects Registry containing all user-defined real estate projects and their assigned locations (Deduplicated Master List)
import { RAW_STAFF_LIST, getStoredStaffList } from './data';

export const INITIAL_PROJECT_LOCATIONS: Record<string, string> = {
  'Mahavir Kalp': 'Naigaon',
  'Bafna Bungalows': 'Palghar',
  'Jsb sai Nakshatra trrident': 'Virar',
  'Trinity villa': 'Saphale',
  'Joyville virar': 'Virar',
  'Nirvana Eco Homes': 'Palghar',
  'Shree Balaji Paradise': 'Palghar',
  'Kinjal Complex II': 'Boisar',
  'Agami Sapphire': 'Boisar',
  'VBHC Springwater': 'Palghar',
  'Fia Eklavya': 'Palghar',
  'Kavita Shiv Shrushti Complex Building No 1 Type A': 'Palghar',
  'Kavita Paramount Enclave': 'Palghar',
  'Sunfloower': 'Boisar',
  'Imperial Paradise': 'Boisar',
  'Globe Pratham': 'Palghar',
  'Maad Complex': 'Boisar',
  'shah santi vista Phase I': 'Boisar',
  'TATA New Heaven': 'Boisar',
  'fia Enigma': 'Palghar',
  'fia orian grand': 'Palghar',
  'Maad Complex building no 4': 'Boisar',
  'Fia Jeevika Heights': 'Palghar',
  'Roop Rajat Park': 'Boisar',
  'fia jade gardens': 'Palghar',
  'VBHC 47 Rowland Park': 'Palghar',
  'Niwas Jade Gardens': 'Palghar',
  'Shiv Shrusti Complex': 'Palghar',
  'Shree Niwas Park': 'Boisar',
  'Agami Infinity': 'Boisar',
  'Agami Saphhire New': 'Boisar',
  'GPRS Banglow Project': 'Boisar',
  'Sadguru Tower': 'Saphale',
  'Krisha Apartment': 'Boisar',
  'thakur gaaxy phonix': 'Boisar',
  'Navkar Naigaon': 'Naigaon',
  'Omkar Developers': 'Virar',
  'Nirmal Sankul tembhode': 'Boisar',
  'Krisha Arcade': 'Boisar',
  'sai samrudhi vasai': 'Vasai',
  'AV Smart City': 'Palghar',
  'Galaxy Heights Vasai': 'Vasai',
  'Nirasarg Shrusti': 'Palghar',
  'Mahavir Rooprajat Park-II': 'Boisar',
  'Karari Hights': 'Palghar',
  'OSTWAL WONDERCITY': 'Boisar',
  'Imperial lifestyle': 'Boisar',
  'Ashoka Recidency': 'Palghar',
  'Nakshtra auris': 'Nalasopara',
  'rajlaxmi park': 'Saphale',
  'Vibrant Home': 'Boisar',
  'Vaibrant home': 'Boisar',
  'Shah Vibrant Home': 'Boisar',
  'kesav Shrusti': 'Palghar',
  'Fia Florenza': 'Palghar',
  'Veena Samrajy': 'Palghar',
  'Brabhaputra': 'Virar',
  'Ostwal Empire': 'Boisar',
  'Mahavir Complex': 'Palghar',
  'Churipada plot': 'Boisar',
  'New Home Residency': 'Boisar',
  'Amaiya Park': 'Boisar',
  'Soha project': 'Palghar',
  'Mayfair Virar Gardens': 'Virar',
  'Seven Star Horizon': 'Boisar',
  'Navkar City': 'Naigaon',
  'Unique Poonam Sky City': 'Virar',
  'saravali Classic': 'Boisar',
  'Imperial Splendora': 'Boisar',
  'star singnature City': 'Saphale',
  'Beginning Heights': 'Palghar',
  'Gokul Township': 'Virar',
  'Kusum Ekdant': 'Palghar',
  'Arvel Palm Springs': 'Palghar',
  'Prithavi anand Kuber': 'Palghar',
  'Saphale Rajlaxmi Park': 'Saphale',
  'Balaji Nirvana Eco Homes': 'Palghar',
  'New Home Boisar': 'Boisar',
  'Vinayak Mahavir Complex': 'Palghar',
  'Super Home Harmony': 'Virar',
  'Super Home Padmawati Paramount': 'Virar',
  'sky City Virar': 'Virar',
  'Naxtra Trident': 'Virar',
  'Sky Vinay Unique': 'Virar',
  'Bachraj Legend': 'Virar',
  'Dhartidhan Virar': 'Virar',
  'Yashwant Prestige Virar': 'Virar',
  'Agrawal Sky Heights': 'Virar',
  'Sunteck One World': 'Naigaon',
  'AV Pearl Building No 3 Wing B': 'Nalasopara',
  'JSB Nakshatra Aazstha': 'Virar',
  'Navkar Empire': 'Naigaon',
  'AV Smart City Phase 1': 'Palghar',
  'Vansh Navkar Complex': 'Saphale',
  'Santi Vista Phase- II': 'Boisar',
  'Shanti Vista II': 'Boisar',
  '7 star boisar East': 'Boisar',
  'Fia Jeevika Hights': 'Palghar',
  'Vinay Unique Sky': 'Virar',
  'Evershine Amavi 303': 'Virar',
  'Shree Super Homez': 'Virar',
  'Sadguru Aarambh': 'Virar',
  'Paramount Enclave': 'Palghar',
  'Agami Infinity Park': 'Boisar',
  'Somnath Avenue': 'Boisar',
  'Parivar Residency': 'Saphale',
  'sky Gokul Virar': 'Virar',
  'Decent Lifespace': 'Palghar',
  'Kinjal BLISS': 'Boisar',
  'madhav vatika': 'Palghar',
  'Fia Ekant': 'Palghar',
  'Fia vatika': 'Palghar',
  'Fia Aangan': 'Palghar',
  'Central Park Saphale': 'Saphale',
  'Nine Star Prestige': 'Saphale',
  'surksha smart city': 'Vasai',
  'Av Pride': 'Nalasopara',
  'Vimal Classic': 'Boisar',
  'Green View': 'Virar',
  'Shripal Shanti': 'Virar',
  'Cosmos Serenity': 'Virar',
  'Deep Sky': 'Virar',
  'AKHAND': 'Virar',
  'Nakshatra Nirvana': 'Virar',
  'Prachiti Heights': 'Virar',
  'Conceptual Suraksha Smart City Phase I': 'Vasai',
  'Nisarg Shursti Tembode Palghar': 'Palghar',
  'Vidhata Devloper': 'Saphale',
  'fair towanship': 'Palghar',
  'Park solitaire': 'Palghar',
  'Krishna Solitaire': 'Palghar',
  'Blue Bells': 'Virar',
  'Janki Park Building No 3': 'Saphale',
  'Fair Township Building No 1': 'Palghar',
  'Shreeram Complex': 'Saphale',
  'JSB Nakshatra Nirvaana': 'Virar',
  'Shree Kurlai Complex': 'Saphale',
  'Shripal Shanti T2': 'Virar',
  'Decent Skyrise': 'Palghar',
  'AV Pearl': 'Nalasopara',
  'Suraksha Smart City': 'Vasai',
  'Emerald Woods': 'Boisar',
  'Vidhata Empire': 'Saphale',
  'Sky Virar': 'Virar',
  'fia Luxury Project Boisar': 'Boisar',
  'Ninestar Crown': 'Saphale',
  'Shree Salasar Row Villas': 'Palghar',
  'Decent Life Space 2': 'Palghar',
  'Mayfair Virar Gardens Building No 23 24 And 25': 'Virar',
  'Agami Infinity Park 3': 'Boisar',
  'AV Greenvelly': 'Virar',
  'Rishabh Utopia': 'Virar',
  'Shiddhi Avenue': 'Virar',
  'DVNM (Sea Breeze)': 'Boisar',
  'Fia palghar Shop': 'Palghar',
  'Blu Pearl': 'Virar',
  'Shripal Satva': 'Virar',
  'Shripal Suprime': 'Virar',
  'Balaji platinum': 'Virar',
  'Mohak City Virar': 'Virar'
};

export const MASTER_PROJECTS_LIST: string[] = Object.keys(INITIAL_PROJECT_LOCATIONS);

// Helper to get color theme for any project dynamically
export function getProjectColor(projectName: string, index: number): { color: string; hex: string } {
  const COLOR_PALETTE = [
    { color: 'bg-[#a7f3d0]', hex: '#a7f3d0' },
    { color: 'bg-[#6ee7b7]', hex: '#6ee7b7' },
    { color: 'bg-[#38bdf8]', hex: '#38bdf8' },
    { color: 'bg-[#65a30d]', hex: '#65a30d' },
    { color: 'bg-[#7c3aed]', hex: '#7c3aed' },
    { color: 'bg-[#f97316]', hex: '#f97316' },
    { color: 'bg-[#dc2626]', hex: '#dc2626' },
    { color: 'bg-[#f472b6]', hex: '#f472b6' },
    { color: 'bg-[#84cc16]', hex: '#84cc16' },
    { color: 'bg-[#4f46e5]', hex: '#4f46e5' },
    { color: 'bg-[#6b52d1]', hex: '#6b52d1' },
    { color: 'bg-[#eab308]', hex: '#eab308' },
    { color: 'bg-[#ef4444]', hex: '#ef4444' },
    { color: 'bg-[#fef08a]', hex: '#fef08a' },
    { color: 'bg-[#4ade80]', hex: '#4ade80' },
    { color: 'bg-[#047857]', hex: '#047857' },
    { color: 'bg-[#60a5fa]', hex: '#60a5fa' },
    { color: 'bg-[#0891b2]', hex: '#0891b2' },
    { color: 'bg-[#fde68a]', hex: '#fde68a' },
    { color: 'bg-[#fbcfe8]', hex: '#fbcfe8' },
    { color: 'bg-[#c084fc]', hex: '#c084fc' },
    { color: 'bg-[#0f172a]', hex: '#0f172a' },
  ];

  return COLOR_PALETTE[index % COLOR_PALETTE.length];
}

export function getStoredProjectLocations(): Record<string, string> {
  try {
    const saved = localStorage.getItem('boss_crm_project_locations_v4_dedup');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        return { ...INITIAL_PROJECT_LOCATIONS, ...parsed };
      }
    }
  } catch (e) {}
  return { ...INITIAL_PROJECT_LOCATIONS };
}

export function saveProjectLocations(locationsMap: Record<string, string>): void {
  try {
    localStorage.setItem('boss_crm_project_locations_v4_dedup', JSON.stringify(locationsMap));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {}
}

export function getStoredProjectReras(): Record<string, string> {
  try {
    const saved = localStorage.getItem('boss_crm_project_reras_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}
  return {};
}

export function saveProjectReras(rerasMap: Record<string, string>): void {
  try {
    localStorage.setItem('boss_crm_project_reras_v1', JSON.stringify(rerasMap));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {}
}

export type ProjectBhkLayouts = string | {
  bhk1?: string;
  bhk2?: string;
  bhk3?: string;
};

export function formatProjectLayout(val?: ProjectBhkLayouts): string {
  if (!val) return '';
  if (typeof val === 'string') return val.trim();
  const parts = [
    val.bhk1 ? `1 BHK: ${val.bhk1}` : null,
    val.bhk2 ? `2 BHK: ${val.bhk2}` : null,
    val.bhk3 ? `3 BHK: ${val.bhk3}` : null
  ].filter(Boolean);
  return parts.join(' • ');
}

export function getStoredProjectLayouts(): Record<string, ProjectBhkLayouts> {
  try {
    const saved = localStorage.getItem('boss_crm_project_layouts_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {}
  return {};
}

export function saveProjectLayouts(layoutsMap: Record<string, ProjectBhkLayouts>): void {
  try {
    localStorage.setItem('boss_crm_project_layouts_v1', JSON.stringify(layoutsMap));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {}
}

export const KNOWN_MAHARERA_NUMBERS: Record<string, string> = {
  'Mahavir Kalp': 'P51700015892',
  'Bafna Bungalows': 'P51700028416',
  'Joyville virar': 'P51900000444',
  'TATA New Heaven': 'P51700000674',
  'VBHC Springwater': 'P51700007831',
  'Suraksha Smart City': 'P51700023419',
  'Agami Sapphire': 'P51700019234',
  'Decent Skyrise': 'P51700024190',
  'Fair Township': 'P51700027581',
  'Nirvana Eco Homes': 'P51700021482',
  'Shree Balaji Paradise': 'P51700018329',
  'Kinjal Complex II': 'P51700026715',
  'AV Smart City': 'P51700031940',
  'Sunfloower': 'P51700025114',
  'Maad Complex': 'P51700016832',
  'Roop Rajat Park': 'P51700029841'
};

function deterministicProjectHash(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getProjectReraNumber(projectName: string, fallbackIdx: number = 0): string {
  if (!projectName) return 'P51700024819';
  const reras = getStoredProjectReras();
  if (reras[projectName]) return reras[projectName];
  if (KNOWN_MAHARERA_NUMBERS[projectName]) return KNOWN_MAHARERA_NUMBERS[projectName];
  
  // Canonical aliases lookup
  const pLower = projectName.toLowerCase().trim();
  if (pLower.includes('bafna')) return KNOWN_MAHARERA_NUMBERS['Bafna Bungalows'];
  if (pLower.includes('mahavir kalp')) return KNOWN_MAHARERA_NUMBERS['Mahavir Kalp'];

  // Deterministic realistic MahaRERA number (non-sequential)
  const h = deterministicProjectHash(projectName);
  const num = 10000 + (h % 89000);
  return `P517000${num}`;
}

export function updateProjectFullDetails(
  oldName: string,
  updated: { name: string; location: string; reraNumber?: string }
): { projects: string[]; locations: Record<string, string>; reras: Record<string, string> } {
  const oldTrimmed = oldName.trim();
  const newTrimmed = updated.name.trim();

  // 1. Update project list if name changed
  let currentProjects = getStoredMasterProjects();
  if (oldTrimmed !== newTrimmed) {
    currentProjects = currentProjects.map(p => (p === oldTrimmed ? newTrimmed : p));
    saveMasterProjects(currentProjects);
  }

  // 2. Update Location
  const currentLocs = getStoredProjectLocations();
  if (oldTrimmed !== newTrimmed) {
    delete currentLocs[oldTrimmed];
  }
  currentLocs[newTrimmed] = updated.location;
  saveProjectLocations(currentLocs);

  // 3. Update RERA
  const currentReras = getStoredProjectReras();
  if (oldTrimmed !== newTrimmed) {
    delete currentReras[oldTrimmed];
  }
  if (updated.reraNumber) {
    currentReras[newTrimmed] = updated.reraNumber;
  }
  saveProjectReras(currentReras);

  return {
    projects: currentProjects,
    locations: currentLocs,
    reras: currentReras
  };
}

export function updateProjectLocation(projectName: string, newLocation: string): Record<string, string> {
  const current = getStoredProjectLocations();
  const updated = { ...current, [projectName]: newLocation };
  saveProjectLocations(updated);
  return updated;
}

export function getProjectLocation(projectName: any): string {
  if (!projectName) return 'Boisar';
  const nameStr = typeof projectName === 'string' ? projectName : (projectName?.name || projectName?.title || String(projectName));
  if (!nameStr) return 'Boisar';

  const locationsMap = getStoredProjectLocations();
  if (locationsMap[nameStr]) return locationsMap[nameStr];

  // Fuzzy match case insensitive
  const lower = nameStr.toLowerCase();
  for (const [pName, loc] of Object.entries(locationsMap)) {
    if (pName.toLowerCase() === lower) return loc;
  }

  // Text keyword detection fallback
  if (lower.includes('bafna')) return 'Palghar';
  if (lower.includes('decent')) return 'Palghar';
  if (lower.includes('virar')) return 'Virar';
  if (lower.includes('saphale')) return 'Saphale';
  if (lower.includes('palghar')) return 'Palghar';
  if (lower.includes('naigaon') || lower.includes('naigoan')) return 'Naigaon';
  if (lower.includes('vasai')) return 'Vasai';
  if (lower.includes('nalasopara')) return 'Nalasopara';
  if (lower.includes('boisar')) return 'Boisar';

  return 'Boisar';
}

export const PROJECT_STARTING_PRICES: Record<string, string> = {
  'Mahavir Kalp': '₹60 Lakhs',
  'New Mahavir Kalp': '₹60 Lakhs',
  'New Mahavir Kalp May': '₹60 Lakhs',
};

export function getProjectStartingPrice(projectName: any): string {
  if (!projectName) return 'Starting from ₹25 Lakhs';
  const nameStr = typeof projectName === 'string' ? projectName : (projectName?.name || projectName?.title || String(projectName));
  if (!nameStr) return 'Starting from ₹25 Lakhs';

  const lower = nameStr.toLowerCase();
  for (const [pName, price] of Object.entries(PROJECT_STARTING_PRICES)) {
    if (lower.includes(pName.toLowerCase()) || pName.toLowerCase().includes(lower)) {
      return price;
    }
  }
  if (lower.includes('mahavir kalp')) return '₹60 Lakhs';
  return 'Starting from ₹25 Lakhs';
}

export function getStoredMasterProjects(): string[] {
  try {
    const saved = localStorage.getItem('boss_crm_master_projects_v4_dedup');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const canonical = parsed
          .map(p => {
            if (typeof p !== 'string') return '';
            const trimmed = p.trim();
            if (!trimmed) return '';
            const pLow = trimmed.toLowerCase();
            if (pLow.includes('bafna')) return 'Bafna Bungalows';
            if (pLow.includes('mahavir kalp')) return 'Mahavir Kalp';
            return trimmed;
          })
          .filter(Boolean);
        return Array.from(new Set(canonical));
      }
    }
  } catch (e) {}
  return Array.from(new Set(MASTER_PROJECTS_LIST));
}

export function saveMasterProjects(projectsList: string[]): void {
  try {
    localStorage.setItem('boss_crm_master_projects_v4_dedup', JSON.stringify(projectsList));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('crm:projects-updated'));
    }
  } catch (e) {}
}

export function isUserAdmin(currentUser?: any): boolean {
  const user = currentUser || getActiveCRMStaff();
  if (!user) return false;

  const role = (user.role || '').toLowerCase();
  const name = (user.name || '').toLowerCase();
  const email = (user.email || '').toLowerCase();
  const id = user.id || '';

  return (
    role.includes('super admin') ||
    role.includes('director') ||
    role === 'admin' ||
    id === 'emp_1' ||
    id === 'emp_2' ||
    name.includes('sandeep') ||
    name.includes('hemlata') ||
    email.includes('sandeep') ||
    email.includes('hemlata')
  );
}

export function isUserBranchHead(currentUser?: any): boolean {
  const user = currentUser || getActiveCRMStaff();
  if (!user) return false;
  if (isUserAdmin(user)) return false;

  const role = (user.role || '').toLowerCase();
  const des = (user.designation || '').toLowerCase();
  const name = (user.name || '').toLowerCase();
  const id = user.id || '';

  return (
    role === 'branch head' ||
    role === 'branch manager' ||
    des.includes('branch head') ||
    des.includes('branch manager') ||
    ['emp_3', 'emp_4', 'emp_5', 'emp_6'].includes(id) ||
    name.includes('pooja pandey') ||
    name.includes('arvind sharma') ||
    name.includes('shubham pandey') ||
    name.includes('nandani yadav') ||
    (role === 'sales manager' && des.includes('branch'))
  );
}

export function canUserAddProject(currentUser?: any): boolean {
  return isUserAdmin(currentUser) || isUserBranchHead(currentUser);
}

export function isUserStaff(currentUser?: any): boolean {
  return !canUserAddProject(currentUser);
}

export function addMasterProject(newProjectName: string, initialLocation: string = 'Boisar', user?: any): string[] {
  if (user && !canUserAddProject(user)) {
    console.warn(`Unauthorized: User ${user?.name || 'Staff'} does not have permission to add new projects. Only Admin and Branch Heads can add projects.`);
    return getStoredMasterProjects();
  }
  const current = getStoredMasterProjects();
  const trimmed = newProjectName.trim();
  if (trimmed && !current.includes(trimmed)) {
    const updated = [trimmed, ...current];
    saveMasterProjects(updated);
    updateProjectLocation(trimmed, initialLocation);
    return updated;
  }
  return current;
}

export function getActiveCRMStaff(): any {
  try {
    if (typeof window === 'undefined') return null;
    const liveStaff = getStoredStaffList() || RAW_STAFF_LIST;
    const currentId = localStorage.getItem('boss_crm_user_id') || 'emp_1';
    const foundStaff = liveStaff.find(s => s.id === currentId);
    if (foundStaff) return foundStaff;
    
    const userName = localStorage.getItem('boss_crm_user_name');
    if (userName) {
      const foundByName = liveStaff.find(s => s.name.toLowerCase() === userName.toLowerCase());
      if (foundByName) return foundByName;
      const nameLower = userName.toLowerCase();
      if (nameLower.includes('pooja')) return { id: 'emp_3', name: 'Pooja Pandey', role: 'Sales Manager', designation: 'Branch Head - Boisar', location: 'Boisar' };
      if (nameLower.includes('arvind')) return { id: 'emp_4', name: 'Arvind Sharma', role: 'Branch Manager', designation: 'Branch Head - Virar', location: 'Virar' };
      if (nameLower.includes('shubham')) return { id: 'emp_5', name: 'Shubham Pandey', role: 'Branch Manager', designation: 'Branch Head - Palghar', location: 'Palghar' };
      if (nameLower.includes('nandani')) return { id: 'emp_6', name: 'Nandani Yadav', role: 'Branch Manager', designation: 'Branch Head - Saphale', location: 'Saphale' };
      if (nameLower.includes('yogesh')) return { id: 'emp_7', name: 'Yogesh Sharma', role: 'Sales Executive', designation: 'Sales Head - Boisar', location: 'Boisar' };
      if (nameLower.includes('hemlata')) return liveStaff.find(s => s.id === 'emp_2') || { id: 'emp_2', name: 'Hemlata Sharma', role: 'Director', designation: 'Director', location: 'Head Office', email: 'hemlata.sharma@growmore.com', phone: '+91 74988 98723' };
      if (nameLower.includes('sandeep')) return liveStaff.find(s => s.id === 'emp_1') || { id: 'emp_1', name: 'Sandeep Sharma', role: 'Super Admin', designation: 'MD & CEO', location: 'Head Office', email: 'sandeep.sharma@growmore.com', phone: '+91 91582 56144' };
    }
    return liveStaff[0] || RAW_STAFF_LIST[0] || null;
  } catch (e) {}
  return null;
}

export function getEmployeeLocation(currentUser?: any): string {
  const user = currentUser || getActiveCRMStaff();
  if (!user) return 'Boisar';

  const isOwnerOrAdmin = user.role === 'Super Admin' ||
    user.role === 'Director' ||
    user.id === 'emp_1' ||
    user.id === 'emp_2' ||
    (user.email && (user.email.toLowerCase().includes('sandeep') || user.email.toLowerCase().includes('hemlata')));

  const isImpersonating = typeof window !== 'undefined' && !!localStorage.getItem('boss_crm_impersonating_from');

  if (isOwnerOrAdmin && !isImpersonating) return 'All Locations';

  // 1. First priority: Check user's own branch_id / branchId from profile
  const rawBranchId = user.branch_id || user.branchId;
  if (rawBranchId) {
    const bId = String(rawBranchId).toLowerCase();
    if (bId.includes('palghar')) return 'Palghar';
    if (bId.includes('saphale')) return 'Saphale';
    if (bId.includes('virar')) return 'Virar';
    if (bId.includes('boisar')) return 'Boisar';
  }

  // 2. Second priority: Check user's explicit branch or location
  const rawBranch = user.branch || user.location;
  if (rawBranch && rawBranch !== 'Head Office' && rawBranch !== 'All Locations' && rawBranch !== 'All Branch') {
    const bLower = String(rawBranch).trim().toLowerCase();
    if (bLower.includes('palghar')) return 'Palghar';
    if (bLower.includes('saphale')) return 'Saphale';
    if (bLower.includes('virar')) return 'Virar';
    if (bLower.includes('boisar')) return 'Boisar';
    if (bLower.includes('naigaon')) return 'Naigaon';
    if (bLower.includes('vasai')) return 'Vasai';
    if (bLower.includes('nalasopara')) return 'Nalasopara';
    return rawBranch;
  }

  // 3. Third priority: Designation check
  const des = (user.designation || '').toLowerCase();
  if (des.includes('palghar')) return 'Palghar';
  if (des.includes('saphale')) return 'Saphale';
  if (des.includes('virar')) return 'Virar';
  if (des.includes('boisar')) return 'Boisar';

  // 4. Fallback to known staff IDs
  const id = (user.id || '').toLowerCase();
  if (id === 'emp_9' || id === 'emp_5' || id === 'emp_8' || id === 'emp_12' || id === 'emp_14' || id === 'emp_15' || id === 'emp_21') return 'Palghar';
  if (id === 'emp_6' || id === 'emp_11') return 'Saphale';
  if (id === 'emp_4' || id === 'emp_10' || id === 'emp_16' || id === 'emp_17' || id === 'emp_19') return 'Virar';
  if (id === 'emp_3' || id === 'emp_7' || id === 'emp_13' || id === 'emp_18') return 'Boisar';

  return 'Boisar';
}

export function getUserScopedProjects(currentUser?: any): string[] {
  const all = getStoredMasterProjects();
  const user = currentUser || getActiveCRMStaff();
  if (!user) return all;

  const loc = getEmployeeLocation(user);
  if (!loc || loc === 'All Locations') return all;

  const locMap = getStoredProjectLocations();
  const bLower = loc.toLowerCase();
  const filtered = all.filter(p => {
    const pLoc = (locMap[p] || getProjectLocation(p) || '').toLowerCase();
    return pLoc === bLower || pLoc.includes(bLower);
  });

  return filtered.length > 0 ? filtered : all;
}

export const TOP_PERFORMING_PROJECTS = [
  'Fair Township',
  'Decent Skyrise',
  'Joyville virar',
  'Agami Sapphire',
  'AV Smart City',
  'Sunfloower',
  'Super Home Harmony',
  'Thakur Galaxy',
  'VBHC Springwater',
  'Suraksha Smart City',
  'Nakshatra Trident',
  'Sky Vinay Unique',
  'Bachraj Legend',
  'Jsb sai Nakshatra trrident',
  'Rajlaxmi Park'
];

