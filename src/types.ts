export type UserRole = 'Super Admin' | 'Director' | 'Sales Manager' | 'Sales Executive' | 'Telecaller' | 'Accountant' | 'Branch Head';

export interface Staff {
  id: string;
  name: string;
  avatar?: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: UserRole;
  status: 'Active' | 'Inactive';
  joiningDate?: string;
  idNo?: string;
  location?: string;
  branch?: string;
  siteVisitsCount?: number;
  lastLogin?: string;
  targetLeads?: number;
  completedLeads?: number;
  salesTarget?: number;
  salesAchieved?: number;
  passwordHash?: string;
  mustChangePassword?: boolean;
  temporaryPasswordIssuedAt?: string;
  passwordUpdatedAt?: string;
  password?: string;
}

export type LeadStatus = 
  | 'New Lead' 
  | 'Prospect'
  | 'Ringing'
  | 'Whatsapp'
  | 'WhatsApp'
  | 'Unqualified'
  | 'Opportunity'
  | 'Visit done'
  | 'Revisit'
  | 'Revisit based'
  | 'Booked'
  | 'Lost'
  | 'Attempted' 
  | 'Details Sent' 
  | 'Interested' 
  | 'Follow-up'
  | 'Follow up'
  | 'Followup'
  | 'Visit Scheduled' 
  | 'Post Visit' 
  | 'Documentation' 
  | 'Deal Closed' 
  | 'Not Interested' 
  | 'Dead / No Response' 
  | 'Re-Nurture' 
  | 'Duplicates'
  | 'New' 
  | 'Contacted' 
  | 'Site Visit'
  | 'Untouched'
  | 'Missed Followup'
  | 'Missed Visit'
  | 'Missed Site Visit'
  | 'Followup Scheduled'
  | 'Call Scheduled'
  | 'Scheduled'
  | 'Conducted'
  | 'Cancelled'
  | 'Missed'
  | 'Hot'
  | 'Won'
  | 'Qualified';

export type LeadSubStatus = 'Hot' | 'Warm' | 'Cold' | 'None' | string;
export type LeadPriority = 'High' | 'Medium' | 'Low';

export interface LeadLog {
  id: string;
  timestamp: string;
  user?: string;
  userName?: string;
  role?: string;
  action: string;
  details: string;
  starred?: boolean;
}

export type FollowUpType = 'Call' | 'WhatsApp' | 'Ringing' | 'Outbound' | 'Inbound' | string;

export interface FollowUpItem {
  id?: string;
  type?: FollowUpType;
  date: string;
  time?: string;
  duration?: string;
  notes: string;
  status?: string;
  nextFollowUpDate?: string;
  user?: string;
  executiveName?: string;
  whatsappConnected?: boolean;

  starred?: boolean;
  completed?: boolean;
  cancelled?: boolean;
  resolved?: boolean;
  notificationStatus?: 'Pending' | 'Stopped' | 'Completed' | 'Cancelled' | string;
  timestamp?: string;
  scheduledTime?: string;
  assignedTo?: string;
  staffOrLocation?: string;
  rawDate?: string;
}

export interface Lead {
  id: string;
  leadgenId?: string; // Unique Meta Leadgen ID from Graph API
  formId?: string; // Meta Leadgen Form ID
  form_id?: string; // Meta Leadgen Form ID (snake_case from Meta lead fields)
  campaign_id?: string; // Meta Campaign ID (from Meta lead fields)
  campaignId?: string; // Meta Campaign ID alias
  adset_id?: string; // Meta AdSet ID (from Meta lead fields)
  adsetId?: string; // Meta AdSet ID alias
  ad_id?: string; // Meta Ad ID (from Meta lead fields)
  adId?: string; // Meta Ad ID alias
  rawFormName?: string; // Raw Leadgen Form Name received from Meta before canonical mapping
  routedAtMs?: number;
  displayId?: string;
  displayIdCompact?: string;
  seqNumber?: number;
  seqStr?: string;
  externalQueryId?: string;
  entryDate?: string;
  date?: string;
  name: string;
  email: string;
  phone: string;
  alternatePhone?: string;
  city: string;
  source: string; // "Meta Ads" | "Google Ads" | "Organic" | "Referral" | "Walk-in"
  leadSource?: string;
  campaign?: string;
  campaignName?: string;
  projectInterested: string;
  project?: string; // Canonical project name (mapped from form_id)
  requirement?: string;
  propertyType: '1 RK' | '1 BHK' | '2 BHK' | '3 BHK' | '4 BHK' | 'Shop' | 'Villa' | 'Plot' | 'Rent' | string;
  transactionType?: 'Buy' | 'Rent' | string;
  budget: string;
  assignedStaffId: string;
  assignedTo?: string;
  tags?: string[];
  isTestLead?: boolean;
  isManuallyAssigned?: boolean;
  transferLocked?: boolean;
  isSelfAssigned?: boolean;
  branch?: string;
  status: LeadStatus;
  subStatus?: LeadSubStatus;
  priority: LeadPriority;
  createdDate: string; // Formatted date and time when lead was submitted
  created_time?: string; // Meta Graph API raw created_time in UTC
  receivedTime?: string; // Lead received time formatted in Asia/Kolkata (IST)
  createdAt?: string;
  updatedAt?: string;
  rawDate?: string;
  receivedOn?: string;
  synced_at?: string; // Exact timestamp when lead record was synced/imported into CRM (distinct from Meta created_time)
  syncedAt?: string; // Formatted sync timestamp for display
  fetchedAt?: string; // Exact date and time when lead was fetched via Graph API
  unqualifiedReason?: string;
  bookingValue?: string;
  bookedAt?: string; // System date & time when lead was booked/updated in system
  unitNumber?: string;
  bookingCustomerName?: string;
  bookingCustomerEmail?: string;
  bookingCustomerPhone?: string;
  unitType?: string;
  floorNumber?: string;
  buildingName?: string;
  carpetAreaSqft?: string;
  carpetArea?: string;
  saleableAreaSqft?: string;
  otherCharges?: string;
  otherThings?: string;
  starredNoteIds?: string[];
  basicPropertyCost?: string;
  allInclusivePackage?: string;
  allInclusiveValue?: string | number;
  agreementValueSource?: 'explicit_agreement_value' | 'basic_cost_fallback' | string;
  offerApplied?: string;
  address?: string;
  district?: string;
  country?: string;
  channelPartnerName?: string;
  telecallerStaffId?: string;
  telecallerName?: string;
  salesExecutiveStaffId?: string;
  salesExecutiveName?: string;

  // Booking details & aliases
  bookingProjectName?: string;
  bookingUnitNo?: string;
  bookingAgreementValue?: string | number | Record<string, any>;
  bookingBrokerageEarned?: string | number;
  bookingTokenAmount?: string | number;
  tokenAmount?: number | string;
  tokenPaid?: string | number;
  agreementValue?: string | number | Record<string, any>;
  propertyValue?: string | number;
  bookingRevenue?: number | string;
  revenue?: number | string;
  revenueAmount?: number | string;
  commission?: number | string;

  // Booking Permission & Approval Workflow for Admin Sandeep Sharma
  bookingConfirmationStage?: 'Tentative' | 'Confirmed' | 'Growmore Offer' | 'Developer Offer' | string;
  bookingStage?: string;
  bookingOfferCategory?: 'Growmore Offer' | 'Developer Offer' | string;
  bookingApprovalStatus?: 'Pending Approval' | 'Approved' | 'Rejected' | 'Cancelled';
  bookingApprovalRequestedBy?: string;
  bookingApprovalRequestedAt?: string;
  bookingSubmittedAt?: string;
  bookingApprovedAt?: string;
  bookingApprovedBy?: string;
  bookingConducted?: boolean;
  bookingStatus?: 'Conducted' | 'Tentative' | 'Confirmed' | 'Pending' | 'Token Paid' | 'Growmore Offer' | 'Developer Offer' | string;
  bookingConductedAt?: string;
  bookingConductedDate?: string;
  bookingIdempotencyKey?: string;

  // Booking Cancellation Tracking
  cancellationReason?: string;
  cancellationNotes?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  refundStatus?: 'Full Refund' | 'Partial Refund / Token Deducted' | 'No Refund' | 'Pending';

  // 4-Step Booking Progress & Milestone Tracking
  agreementStatus?: 'Pending' | 'Drafted' | 'Registered' | 'Signed';
  agreementDate?: string;
  agreementNumber?: string;
  loanStatus?: 'Self Funded' | 'Applied' | 'Sanctioned' | 'Disbursed';
  bankName?: string;
  loanAmount?: string;
  brokerageStatus?: 'Pending' | 'Invoice Raised' | 'Partially Received' | 'Fully Received';
  brokerageReceived?: 'Yes' | 'No';
  brokeragePercent?: string;
  brokerageAmount?: string;
  brokerageReceivedAmount?: string;
  brokerageReceivedDate?: string;
  invoiceNumber?: string;
  invoiceDate?: string;

  notes: string;
  revisitCount?: number;
  aiScore?: number; // Calculated by Gemini (0-100)
  aiSummary?: string; // Summary / Next actions from Gemini
  siteVisitDone?: boolean;
  siteVisitConductedBy?: string;
  siteVisitConductedByName?: string;
  siteVisitConductedDate?: string;
  siteVisitAssignedStaffId?: string;
  siteVisitScheduledAt?: string;
  siteVisitCompletedAt?: string;
  visitHistory: { date?: string; scheduledTime?: string; timestamp?: string; feedback?: string; status?: 'Scheduled' | 'Completed' | 'Cancelled' | 'Done' | 'Missed' | string; propertyName?: string }[];
  visitedProperties?: string[];
  followUpHistory: FollowUpItem[];
  nextFollowUpDate?: string;
  lastFollowUp?: FollowUpItem;
  followUpNotificationStatus?: 'Pending' | 'Stopped' | 'Completed' | 'Cancelled' | string;
  followUpNotificationStoppedAt?: string;
  siteVisitNotificationStatus?: 'Pending' | 'Stopped' | 'Conducted' | 'Cancelled' | string;
  siteVisitNotificationStoppedAt?: string;

  // Continuous Ringing Algorithm & Escalation Tracking (3-4 Days, 9-10 Calls)
  callCount?: number; // Total unanswered call attempts (e.g. 9-10 calls)
  totalCalls?: number;
  callLogCount?: number;
  ringingDaysCount?: number; // Days continuous ringing status (e.g. 3-4 days)
  lastRingingDate?: string; // Timestamp when ringing started
  isRingingEscalated?: boolean; // Flagged for Branch Head lead transfer intervention
  whatsappConnected?: boolean; // Lead contacted through WhatsApp
  whatsappContacted?: boolean;
  routedRuleId?: string;
  whatsappContactedDate?: string; // Timestamp when WhatsApp connection was recorded
  stage?: string;
  activityHistory?: any[];
  changeLogs?: LeadLog[];
  isReEnquired?: boolean;
  reEnquiryCount?: number;
  lastReEnquiredAt?: string;
  lastReEnquiredCampaign?: string;
  lastReEnquiredProject?: string;
  secondaryEnquiries?: Array<{
    leadgenId?: string;
    formId?: string;
    form_id?: string;
    campaign_id?: string;
    campaignId?: string;
    adset_id?: string;
    adsetId?: string;
    ad_id?: string;
    adId?: string;
    rawFormName?: string;
    campaign?: string;
    projectInterested?: string;
    propertyType?: string;
    budget?: string;
    receivedTime?: string;
  }>;
  isInvalidPhone?: boolean;
  phoneValidationStatus?: 'VALID' | 'INVALID';
  phoneReviewReason?: string;
}

export interface FormProjectMapping {
  id: string; // Unique identifier for mapping record
  formId: string; // Meta Leadgen Form ID
  formName?: string; // Descriptive Meta Form name
  projectName: string; // Canonical project name in CRM
  pageId?: string;
  pageName?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  notes?: string;
}

export interface Property {
  id: string;
  block: string;
  unitNo: string;
  type: '1 BHK' | '2 BHK' | '3 BHK' | '4 BHK' | 'Villa' | 'Plot';
  area: string; // e.g. "1200 sq.ft."
  floor: number;
  facing: 'North' | 'South' | 'East' | 'West' | 'North-East' | 'South-West';
  price: number; // in Rupees or absolute number
  status: 'Available' | 'Booked' | 'Hold';
  builder: string;
  features: string[];
}

export interface Booking {
  id: string;
  leadId: string;
  customerName: string;
  customerPhone: string;
  propertyId: string;
  bookingDate: string;
  totalPrice: number;
  bookingAmountPaid: number;
  revenue?: number;
  commission?: number;
  brokerageAmount?: number;
  paymentPlan: 'Construction Linked Plan' | 'Down Payment Plan' | 'Flexi Payment Plan';
  status: 'Pending Admin Approval' | 'Pending Verification' | 'Confirmed' | 'Cancelled' | 'Completed';
  installments: {
    id: string;
    milestone: string;
    amount: number;
    dueDate: string;
    paidDate?: string;
    status: 'Paid' | 'Pending' | 'Overdue';
    receiptNo?: string;
  }[];
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  user: string;
  role: string;
  action: string;
  details: string;
  type: 'lead' | 'booking' | 'staff' | 'property' | 'system';
}

export interface FollowUpSchedule {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string;
  dateTime: string;
  notes: string;
  status: 'Pending' | 'Completed' | 'Missed';
  executiveId: string;
}

export interface Branch {
  id: string;
  name: string; // "Boisar" | "Saphale" | "Palghar" | "Virar"
  branchHeadId?: string;
  headName: string;
  phone: string;
  email: string;
  address: string;
  targetSales: number;
  achievedSales: number;
  status: 'Active' | 'Inactive';
}
