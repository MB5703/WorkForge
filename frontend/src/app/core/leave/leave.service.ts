import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApplyLeavePayload,
  LeaveAllocation,
  LeaveBalance,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
} from './leave.models';

@Injectable({ providedIn: 'root' })
export class LeaveService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/leave`;

  types(): Observable<LeaveType[]> {
    return this.http.get<LeaveType[]>(`${this.base}/types`);
  }

  balance(year?: number): Observable<LeaveBalance[]> {
    const params = year ? new HttpParams().set('year', year) : undefined;
    return this.http.get<LeaveBalance[]>(`${this.base}/balance`, { params });
  }

  apply(payload: ApplyLeavePayload): Observable<LeaveRequest> {
    return this.http.post<LeaveRequest>(`${this.base}/requests`, payload);
  }

  mine(): Observable<LeaveRequest[]> {
    return this.http.get<LeaveRequest[]>(`${this.base}/requests/mine`);
  }

  cancel(id: number): Observable<LeaveRequest> {
    return this.http.post<LeaveRequest>(`${this.base}/requests/${id}/cancel`, {});
  }

  /** Requests from the manager's direct reports (everyone for admins). Omit status for full history. */
  team(status?: LeaveStatus): Observable<LeaveRequest[]> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get<LeaveRequest[]>(`${this.base}/requests/team`, { params });
  }

  approve(id: number, comment?: string): Observable<LeaveRequest> {
    return this.http
      .post<LeaveRequest>(`${this.base}/requests/${id}/approve`, { comment: comment || null })
      .pipe(tap(() => this.bump()));
  }

  reject(id: number, comment?: string): Observable<LeaveRequest> {
    return this.http
      .post<LeaveRequest>(`${this.base}/requests/${id}/reject`, { comment: comment || null })
      .pipe(tap(() => this.bump()));
  }

  /** Bumps after any decision so the dashboard, approvals page and bell menu all reload. */
  private readonly _version = signal(0);
  readonly version = this._version.asReadonly();
  private bump(): void {
    this._version.update((v) => v + 1);
  }

  allocations(year?: number): Observable<LeaveAllocation[]> {
    const params = year ? new HttpParams().set('year', year) : undefined;
    return this.http.get<LeaveAllocation[]>(`${this.base}/admin/balances`, { params });
  }

  setAllocation(userId: number, leaveTypeId: number, year: number, allocatedDays: number): Observable<void> {
    return this.http.put<void>(`${this.base}/admin/balances`, { userId, leaveTypeId, year, allocatedDays });
  }
}

/** Reads the ProblemDetails title the API sends for business-rule failures. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = err as { error?: { title?: string; errors?: Record<string, string[]> } };
  const firstValidation = e?.error?.errors ? Object.values(e.error.errors)[0]?.[0] : undefined;
  return firstValidation ?? e?.error?.title ?? fallback;
}
