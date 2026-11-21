# Lead Routing, Visibility Scoping, and Formatting Rules

## 1. Flexible Project & Campaign Matching (`applyAutomaticLeadRouting`)
- **Prefix Cleaning**: Always strip builder and source prefixes such as `Fia `, `Shree `, `Meta Ads — ` before comparing project names or campaign titles.
- **Multi-Field Inspection**: Evaluate `projectInterested`, `campaign`, and lead metadata notes (`notes` / `Form Name: ...`) together.
- **Rule Matching**: A lead matches a routing rule if its project, campaign, or lead form notes match the rule's clean project/campaign keywords.

## 2. Staff Lead Visibility Scoping
- **Direct Assignment**: Staff members see leads where `lead.assignedStaffId === currentUser.id` or `lead.assignedTo` contains `currentUser.name`.
- **Campaign & Routing Rule Assignment**: Staff members MUST ALSO see all leads matching active routing rules (`getStoredRoutingRules()`) or campaigns assigned to their user ID or name across:
  - All Leads View (`LeadsView.tsx`)
  - Dashboard Portfolio (`DashboardPages.tsx`)
  - Smart Lists: Untouched Leads & New Enquiries (`SmartListLeadsPage` in `LeadsPages.tsx`)

## 3. Timestamp Formatting & UTC Offset Handling
- **Date-Only Strings**: Standard JS date parsing (`new Date("YYYY-MM-DD")`) parses as UTC midnight (`00:00:00 UTC`), which converts to `5:30 AM IST` (+5:30).
- **Time Display Rule**: Suppress the `at 5:30 AM` artifact for date-only strings. Only render explicit time (`at HH:MM AM/PM`) when explicit time components (`:` or `T`) exist in `createdAt` / ISO timestamps.

## 4. Lead Sorting & Pagination
- Always sort leads by date and `seqNumber` in **descending order** (`b.seqNumber - a.seqNumber`).
- Ensure the newest, latest incoming leads (highest lead sequence ID) appear at the top of Page 1.

## 5. Sidebar & UI Data Integrity
- Do NOT hardcode static fake notification count badges (e.g. `42`, `7`, `12`) in navigation definitions (`sidebarData.ts`).
