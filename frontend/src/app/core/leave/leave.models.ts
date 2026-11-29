/** Mirrors the C# LeaveTypeId enum / dbo.LeaveTypes fixed IDs. */
export enum LeaveTypeId {
  Privileged = 1,
  Sick = 2,
  Casual = 3,
}

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';

export interface LeaveType {
  id: number;
  name: string;
  defaultDays: number;
}

export interface LeaveBalance {
  leaveTypeId: number;
  leaveTypeName: string;
  allocated: number;
  used: number;
  pending: number;
  remaining: number;
}

export interface LeaveAllocation {
  userId: number;
  employeeCode: string;
  employeeName: string;
  balance: LeaveBalance;
}

export interface LeaveRequest {
  id: number;
  userId: number;
  employeeCode: string;
  employeeName: string;
  leaveTypeId: number;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  days: number;
  reason: string;
  status: LeaveStatus;
  reviewerName: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  createdAt: string;
}

export interface ApplyLeavePayload {
  leaveTypeId: number;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  reason: string;
}

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  message: string;
  leaveRequestId: number | null;
  isRead: boolean;
  createdAt: string;
}

/** Mon-Fri days in the range (0.5 for a half day). Mirrors LeaveService.CountWorkingDays on the API. */
export function countWorkingDays(start: string, end: string, halfDay: boolean): number {
  if (!start || !end || end < start) return 0;
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  let count = 0;
  for (const d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return halfDay ? (count > 0 ? 0.5 : 0) : count;
}
