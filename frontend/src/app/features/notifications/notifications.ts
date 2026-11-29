import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { RoleId } from '../../core/auth/auth.models';
import { AppNotification } from '../../core/leave/leave.models';
import { NotificationService } from '../../core/notifications/notification.service';

@Component({
  selector: 'app-notifications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink],
  template: `
    <main class="wf-page">
      <div class="head">
        <h1 class="wf-page__title">Notifications</h1>
        <button type="button" class="wf-btn wf-btn--ghost wf-btn--sm" (click)="markAll()"
                [disabled]="!hasUnread()">Mark all as read</button>
      </div>

      <section class="wf-card">
        @if (loading()) {
          <p class="wf-empty">Loading…</p>
        } @else if (items().length === 0) {
          <p class="wf-empty">You have no notifications.</p>
        } @else {
          <ul class="list">
            @for (n of items(); track n.id) {
              <li class="item" [class.item--unread]="!n.isRead">
                <div class="item__body">
                  <strong>{{ n.title }}</strong>
                  <p>{{ n.message }}</p>
                  <small class="wf-muted">{{ n.createdAt | date: 'd MMM y, h:mm a' }}</small>
                </div>
                <div class="wf-actions">
                  @if (n.leaveRequestId) {
                    <a class="wf-btn wf-btn--ghost wf-btn--sm" [routerLink]="target(n)" (click)="read(n)">View</a>
                  }
                  @if (!n.isRead) {
                    <button type="button" class="wf-btn wf-btn--ghost wf-btn--sm" (click)="read(n)">Mark read</button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </main>
  `,
  styles: `
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; }
    .list { list-style: none; margin: 0; padding: 0; }
    .item { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem;
            padding: 0.9rem 0.5rem; border-bottom: 1px solid var(--wf-border); }
    .item:last-child { border-bottom: 0; }
    .item--unread { background: var(--wf-accent-soft); border-radius: var(--wf-radius); }
    .item__body p { margin: 0.15rem 0; }
    a.wf-btn { text-decoration: none; color: inherit; }
  `,
})
export class Notifications implements OnInit {
  private readonly service = inject(NotificationService);
  private readonly auth = inject(AuthService);

  protected readonly items = signal<AppNotification[]>([]);
  protected readonly loading = signal(true);

  protected hasUnread = () => this.items().some((n) => !n.isRead);

  ngOnInit(): void {
    this.service.list().subscribe({
      next: (list) => {
        this.items.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  /** Employees go to their own history; approvers to the approvals queue. */
  protected target(n: AppNotification): string {
    const role = this.auth.user()?.roleId;
    return n.type === 'LeaveApplied' && (role === RoleId.Manager || role === RoleId.Admin)
      ? '/leave/approvals'
      : '/dashboard';
  }

  protected read(n: AppNotification): void {
    if (n.isRead) return;
    this.service.markRead(n.id).subscribe(() =>
      this.items.update((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x))),
    );
  }

  protected markAll(): void {
    this.service.markAllRead().subscribe(() =>
      this.items.update((list) => list.map((x) => ({ ...x, isRead: true }))),
    );
  }
}
