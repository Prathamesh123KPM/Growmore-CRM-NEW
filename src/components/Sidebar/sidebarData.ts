import {
  Bug,
  BarChart3,
  Users,
  BookOpen,
  MessageCircle,
  PieChart,
  Layers,
  Wand2,
  CheckSquare,
  Folder,
  Settings,
  Target,
  LayoutDashboard,
  TrendingUp,
  FileSpreadsheet,
  Gauge,
  Briefcase,
  Megaphone,
  UserCheck,
  UserPlus,
  UserX,
  FileText,
  Clock,
  Tag,
  StickyNote,
  FileCode,
  Filter,
  Flame,
  PhoneCall,
  PhoneMissed,
  PhoneIncoming,
  PhoneOutgoing,
  Mail,
  MessageSquare,
  Calendar,
  Video,
  FileCheck,
  ShieldCheck,
  Box,
  Building,
  Building2,
  DollarSign,
  Gift,
  Award,
  GitBranch,
  Sliders,
  Send,
  Zap,
  Radio,
  FilePlus,
  ListTodo,
  ListChecks,
  FolderPlus,
  Image,
  Film,
  FileBox,
  Download,
  Share2,
  Shield,
  Key,
  Database,
  Bell,
  Palette,
  Activity,
  Lock,
  Compass,
  CheckCircle2,
  CircleDot,
  Sparkles,
  Terminal,
  Globe,
  LucideIcon,
  Table as TableIcon
} from 'lucide-react';
import { UserRole } from '../../types';
import { getStoredPipelineStages } from '../../services/pipelineStagesService';

export interface MenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  route: string;
  roles?: UserRole[];
  badge?: {
    text: string;
    variant?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'purple';
  };
  notificationCount?: number;
  children?: MenuItem[];
  isHeader?: boolean;
}

export interface MenuGroup {
  id: string;
  title: string;
  icon: LucideIcon;
  roles?: UserRole[];
  badge?: {
    text: string;
    variant?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'purple';
  };
  notificationCount?: number;
  items: MenuItem[];
}

export const ENTERPRISE_SIDEBAR_GROUPS: MenuGroup[] = [
  {
    id: 'dashboard',
    title: 'DASHBOARD',
    icon: BarChart3,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Accountant', 'Branch Head'],
    items: [
      { id: 'dashboard_main', label: 'Dashboard', icon: LayoutDashboard, route: 'dashboard' },
      { id: 'lead_booking_summary', label: 'Lead to Booking Summary', icon: TrendingUp, route: 'dashboard/lead-to-booking', roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'] }
    ]
  },
  {
    id: 'branch_targets',
    title: 'BRANCH & STAFF TARGETS',
    icon: Target,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'],
    badge: { text: 'Targets', variant: 'purple' },
    items: [
      { id: 'branch_targets_all', label: 'All Branch Targets', icon: Target, route: 'branches/targets', badge: { text: 'Admin Set', variant: 'emerald' }, roles: ['Super Admin'] },
      { id: 'employee_targets', label: 'Assign Employee Targets', icon: UserCheck, route: 'settings/employee-targets', badge: { text: 'Sandeep Admin', variant: 'rose' }, roles: ['Super Admin'] },
      { id: 'branch_palghar', label: 'Palghar Branch Target', icon: Building2, route: 'branches/palghar' },
      { id: 'branch_boisar', label: 'Boisar Branch Target', icon: Building2, route: 'branches/boisar' },
      { id: 'branch_saphale', label: 'Saphale Branch Target', icon: Building2, route: 'branches/saphale' },
      { id: 'branch_virar', label: 'Virar Branch Target', icon: Building2, route: 'branches/virar' }
    ]
  },
  {
    id: 'leads',
    title: 'LEADS MANAGEMENT',
    icon: Users,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'],
    badge: { text: '1.2k', variant: 'cyan' },
    items: [
      { id: 'all_leads', label: 'All Leads', icon: Users, route: 'leads' },
      { id: 'leads_99acres', label: '99acres Leads', icon: Globe, route: 'leads?source=99acres', badge: { text: 'Portal', variant: 'cyan' }, roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'] },
      { id: 'branch_staff_leads', label: 'Branch Staff Leads', icon: Users, route: 'leads&subView=branch_staff', roles: ['Branch Head'], badge: { text: 'Staff', variant: 'indigo' } },
      { id: 'branch_head_my_leads', label: "Branch Head's My Leads", icon: UserCheck, route: 'leads&subView=my_leads', roles: ['Branch Head'], badge: { text: 'My Leads', variant: 'emerald' } },
      { id: 'import_leads', label: 'Import Leads', icon: FileSpreadsheet, route: 'leads/import', roles: ['Super Admin', 'Director', 'Sales Manager'] },
      { id: 'duplicate_leads', label: 'Duplicate / Re-engaged', icon: UserX, route: 'leads/duplicate', roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head'] },
      { id: 'lead_merge', label: 'Admin Lead Merge', icon: Layers, route: 'leads/merge', roles: ['Super Admin', 'Director', 'Sales Manager'], badge: { text: 'Fusion', variant: 'purple' } },
      { id: 'lead_assignment', label: 'Lead Routing', icon: UserCheck, route: 'leads/assignment', roles: ['Super Admin'] },
      { id: 'lead_transfer', label: 'Route Transfer', icon: GitBranch, route: 'leads/transfer', roles: ['Super Admin', 'Director'], badge: { text: 'Sell.Do Flow', variant: 'purple' } },
      {
        id: 'active_campaigns_header',
        label: 'Active Campaigns',
        icon: Megaphone,
        route: 'superadmin/active-campaigns',
        badge: { text: 'Meta + Portals Live', variant: 'rose' },
        roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head', 'Sales Executive', 'Telecaller', 'Accountant'],
        children: [
          { id: 'all_active_camps', label: 'All Active Campaigns', icon: Megaphone, route: 'superadmin/active-campaigns', badge: { text: 'Live', variant: 'rose' }, roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head', 'Sales Executive', 'Telecaller', 'Accountant'] },
          { id: 'meta_ads_camps', label: 'Meta Ads Campaigns', icon: Sparkles, route: 'superadmin/active-campaigns', badge: { text: 'Meta', variant: 'indigo' }, roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head', 'Sales Executive', 'Telecaller', 'Accountant'] },
          { id: 'housing_camps', label: 'Housing.com & Portals', icon: Building2, route: 'superadmin/active-campaigns', badge: { text: 'Portals', variant: 'cyan' }, roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head', 'Sales Executive', 'Telecaller', 'Accountant'] },
          { id: 'google_ads_camps', label: 'Google & WhatsApp Ads', icon: Zap, route: 'superadmin/active-campaigns', badge: { text: 'Search', variant: 'emerald' }, roles: ['Super Admin', 'Director', 'Sales Manager', 'Branch Head', 'Sales Executive', 'Telecaller', 'Accountant'] }
        ]
      },
      
      // SMART LISTS
      {
        id: 'smart_lists_header',
        label: 'Smart Lists',
        isHeader: true,
        icon: Filter,
        route: '',
        children: [
          { id: 'quick_find', label: 'Quick Find', icon: Filter, route: 'leads/quick-find' },
          { id: 'new_enquiries', label: 'New Enquiries', icon: UserPlus, route: 'leads/new-enquiries' },
          { id: 'missed_calls', label: 'Missed Calls', icon: PhoneMissed, route: 'leads/missed-calls' },
          { id: 'untouched_leads', label: 'Untouched Leads', icon: Clock, route: 'leads/untouched' },
          { id: 'missed_followups', label: 'Missed Followups', icon: Bell, route: 'leads/missed-followups' }
        ]
      },

      // PIPELINE STAGES
      {
        id: 'pipeline_stages_header',
        label: 'Pipeline Stages',
        isHeader: true,
        icon: TrendingUp,
        route: '',
        get children() {
          const stages = getStoredPipelineStages();
          return stages.map(s => {
            const lower = s.name.toLowerCase();
            const icon = lower.includes('closed') || lower.includes('deal') ? Award :
              lower.includes('visit') ? Compass :
              lower.includes('attempt') || lower.includes('ring') ? PhoneCall :
              lower.includes('detail') || lower.includes('sent') ? FileText :
              lower.includes('interest') ? CheckCircle2 :
              lower.includes('doc') ? FileSpreadsheet :
              lower.includes('not interest') || lower.includes('lost') ? UserX :
              CircleDot;
            return {
              id: `pipe_${s.id || s.name}`,
              label: s.name,
              icon,
              route: `leads?stage=${encodeURIComponent(s.name)}`
            };
          });
        }
      }
    ]
  },
  {
    id: 'conversations',
    title: 'CONVERSATIONS',
    icon: MessageCircle,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'],
    badge: { text: 'Live', variant: 'cyan' },
    items: [
      { id: 'conv_site_visits', label: 'Site Visits', icon: Compass, route: 'conversations/site-visits' },
      { id: 'conv_followups', label: 'Followups', icon: Bell, route: 'conversations/followups' }
    ]
  },
  {
    id: 'tasks',
    title: 'TASKS',
    icon: CheckSquare,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller', 'Branch Head'],
    items: [
      { id: 'new_task', label: 'New Task', icon: FilePlus, route: 'tasks/new', badge: { text: '+', variant: 'emerald' } },
      { id: 'all_tasks', label: 'All Tasks', icon: CheckSquare, route: 'tasks' },
      { id: 'my_assigned_tasks', label: 'My Assigned Tasks', icon: UserCheck, route: 'tasks/my' },
      { id: 'branch_head_tasks', label: 'Branch Head Tasks', icon: Target, route: 'tasks/branch-head' },
      { id: 'member_tasks', label: 'Member Tasks', icon: Users, route: 'tasks/members' },
      { id: 'completed_tasks', label: 'Completed Tasks', icon: CheckCircle2, route: 'tasks/completed' }
    ]
  },
  {
    id: 'bookings',
    title: 'BOOKINGS & FINANCE',
    icon: BookOpen,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Accountant', 'Branch Head'],
    badge: { text: 'Active', variant: 'emerald' },
    items: [
      { id: 'admin_booking_approvals', label: 'Admin Booking Approvals', icon: ShieldCheck, route: 'bookings/admin-approvals', badge: { text: 'Approvals', variant: 'rose' }, roles: ['Super Admin', 'Accountant'] },
      { id: 'bookings_all', label: 'All Unit Bookings', icon: BookOpen, route: 'bookings' },
      { id: 'bookings_details', label: '4-Step Booking Tracker', icon: ListChecks, route: 'bookings/details', badge: { text: '4-Step', variant: 'rose' } }
    ]
  },
  {
    id: 'reports',
    title: 'REPORTS',
    icon: PieChart,
    roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager', 'Accountant'],
    items: [
      { id: 'report_builder', label: 'Report Builder', icon: Sparkles, route: 'reports/builder', badge: { text: 'New', variant: 'indigo' }, roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager'] },
      
      {
        id: 'pipeline_analysis_header',
        label: 'Pipeline Analysis',
        isHeader: true,
        icon: TrendingUp,
        route: '',
        roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager'],
        children: [
          { id: 'lead_stage_analysis', label: 'Lead Stage Analysis Report', icon: BarChart3, route: 'reports/stage-analysis' },
          { id: 'lead_unqualified_reasons', label: 'Lead Unqualified Reasons', icon: UserX, route: 'reports/unqualified' },
          { id: 'lead_lost_reasons', label: 'Lead Lost Reasons', icon: UserX, route: 'reports/lost-reasons' }
        ]
      },
      {
        id: 'call_reports_header',
        label: 'Call Reports',
        isHeader: true,
        icon: PhoneCall,
        route: '',
        roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager'],
        children: [
          { id: 'call_activity_rep', label: 'Call Activity & Telephony Report', icon: PhoneCall, route: 'reports/calls', badge: { text: 'Live Calls', variant: 'purple' } },
          { id: 'followup_rep', label: 'Followup Reports', icon: Bell, route: 'reports/followups' },
          { id: 'site_visit_rep', label: 'Site Visit Reports', icon: Compass, route: 'reports/site-visits' },
          { id: 'site_visit_campaign_rep', label: 'Site Visit by Campaign', icon: Compass, route: 'reports/sitevisits_by_campaign' }
        ]
      },
      {
        id: 'inventory_reports_header',
        label: 'Financial & Revenue Reports',
        isHeader: true,
        icon: Box,
        route: '',
        roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager', 'Accountant'],
        children: [
          { id: 'revenue_reports_rep', label: 'Revenue & Collections Reports', icon: DollarSign, route: 'reports/revenue', roles: ['Super Admin', 'Director', 'Branch Head'] },
          { id: 'booking_reports_rep', label: 'Booking Financial Reports', icon: BookOpen, route: 'reports/booking', roles: ['Super Admin', 'Director', 'Branch Head', 'Sales Manager', 'Accountant'] }
        ]
      }
    ]
  },
  {
    id: 'products_services',
    title: 'PRODUCTS & SERVICES',
    icon: Layers,
    roles: ['Super Admin', 'Director', 'Sales Manager', 'Sales Executive', 'Telecaller'],
    items: [
      { id: 'projects_all', label: 'Projects', icon: Building2, route: 'projects' }
    ]
  },
  {
    id: 'settings',
    title: 'SETTINGS',
    icon: Settings,
    roles: ['Super Admin'],
    items: [
      { id: 'company_settings', label: 'Company Profile', icon: Building2, route: 'settings/company', roles: ['Super Admin'] },
      { id: 'lead_assignment_settings', label: 'Lead Routing', icon: Zap, route: 'settings/auto-assignment', badge: { text: 'Admin SLA', variant: 'amber' }, roles: ['Super Admin'] },
      { id: 'goals_targets', label: 'Goals & Branch Targets', icon: Target, route: 'settings/goals', badge: { text: 'New', variant: 'purple' }, roles: ['Super Admin'] },
      { id: 'users_staff', label: 'Users & Staff', icon: Users, route: 'settings/users', roles: ['Super Admin'] },
      { id: 'staff_profile_direct', label: 'Employee URL Pages', icon: UserCheck, route: 'staff-profile&staffId=emp_1', badge: { text: '19 Pages', variant: 'indigo' }, roles: ['Super Admin'] },
      { id: 'roles_permissions', label: 'Roles & Permissions', icon: Shield, route: 'settings/roles', roles: ['Super Admin'] },
      { id: 'pipeline_config', label: 'Pipeline Stages', icon: TrendingUp, route: 'settings/pipeline-stages', roles: ['Super Admin'] },
      { id: 'form_mapping_config', label: 'Form ID Mapping', icon: TableIcon, route: 'settings/form-mapping', badge: { text: 'Ingest', variant: 'cyan' }, roles: ['Super Admin', 'Director', 'Sales Manager'] },
      { id: 'integrations_config', label: 'Integrations & Webhooks', icon: Radio, route: 'settings/integrations', roles: ['Super Admin'] }
    ]
  }
];
