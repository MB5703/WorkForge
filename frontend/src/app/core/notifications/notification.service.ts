import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AppNotification } from '../leave/leave.models';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/notifications`;
  private timer: ReturnType<typeof setInterval> | null = null;

  private readonly _unread = signal(0);
  readonly unread = this._unread.asReadonly();

  list(): Observable<AppNotification[]> {
    return this.http.get<AppNotification[]>(this.base);
  }

  refreshUnread(): void {
    this.http.get<{ count: number }>(`${this.base}/unread-count`).subscribe({
      next: (r) => this._unread.set(r.count),
      error: () => {},
    });
  }

  /** Polls the unread count; call stopPolling() when the shell is destroyed. */
  startPolling(intervalMs = 30_000): void {
    this.stopPolling();
    this.refreshUnread();
    this.timer = setInterval(() => this.refreshUnread(), intervalMs);
  }

  stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  markRead(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/${id}/read`, {}).pipe(tap(() => this.refreshUnread()));
  }

  markAllRead(): Observable<void> {
    return this.http.post<void>(`${this.base}/read-all`, {}).pipe(tap(() => this._unread.set(0)));
  }
}
