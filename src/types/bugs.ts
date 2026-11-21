export type BugSeverity = 'low' | 'medium' | 'high' | 'critical';
export type BugStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

export interface ConsoleErrorEntry {
  type: 'error' | 'unhandledrejection' | 'warn';
  message: string;
  stack?: string;
  timestamp: string;
}

export interface DeviceTelemetry {
  userAgent: string;
  screenResolution: string;
  windowSize: string;
  devicePixelRatio: number;
  platform: string;
  language: string;
  online: boolean;
}

export interface BugReportPayload {
  title: string;
  description: string;
  severity: BugSeverity;
  timestamp: string;
  url: string;
  routeHistory: string[];
  deviceInfo: DeviceTelemetry;
  consoleErrors: ConsoleErrorEntry[];
  screenshotBase64?: string;
  reportedBy?: string;
}

export interface BugRecord extends BugReportPayload {
  id: string;
  status: BugStatus;
  createdAt: string;
  updatedAt: string;
}
