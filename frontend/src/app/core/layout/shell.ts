import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LeaveDecision } from '../../features/leave/decision/leave-decision';
import { RoleId } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { AppNotification } from '../leave/leave.models';
import { LeaveService } from '../leave/leave.service';
import { NotificationService } from '../notifications/notification.service';

interface NavItem {
  label: string;
  path: string;
  roles?: RoleId[];
}

const NAV: NavItem[] = [
  { label: 'My Leave', path: '/dashboard' },
  { label: 'Approvals', path: '/leave/approvals', roles: [RoleId.Manager, RoleId.Admin] },
  { label: 'Team History', path: '/leave/history', roles: [RoleId.Manager, RoleId.Admin] },
  { label: 'Admin', path: '/admin/leave', roles: [RoleId.Admin] },
];

/** Authenticated layout: brand, role-based tabs, notification menu, sign out. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, LeaveDecision],
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'menuOpen.set(false)',
  },
  template: `
    <header class="bar">
      <span class="wf-brand">
        <span class="wf-brand__mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6l4 12 5-9 5 9 4-12" />
          </svg>
        </span>
        WorkForge
      </span>

      <nav class="tabs" aria-label="Main">
        @for (item of items(); track item.path) {
          <a [routerLink]="item.path" routerLinkActive="tabs__link--active" class="tabs__link">
            {{ item.label }}
          </a>
        }
      </nav>

      <div class="bar__right">
        <div class="notif">
          <button type="button" class="bell" (click)="toggleMenu()" [class.bell--active]="menuOpen()"
                  aria-haspopup="true" [attr.aria-expanded]="menuOpen()"
                  [attr.aria-label]="'Notifications, ' + notifications.unread() + ' unread'">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </svg>
            @if (notifications.unread() > 0) {
              <span class="bell__badge">{{ notifications.unread() > 99 ? '99+' : notifications.unread() }}</span>
            }
          </button>

          @if (menuOpen()) {
            <div class="menu" role="dialog" aria-label="Notifications">
              <div class="menu__head">
                <strong>Notifications</strong>
                <button type="button" class="link" (click)="markAll()" [disabled]="notifications.unread() === 0">
                  Mark all read
                </button>
              </div>

              @if (menuItems().length === 0) {
                <p class="menu__empty">You're all caught up.</p>
              } @else {
                <ul class="menu__list">
                  @for (n of menuItems(); track n.id) {
                    <li class="menu__item" [class.menu__item--unread]="!n.isRead">
                      <div class="menu__text">
                        <strong>{{ n.title }}</strong>
                        <p>{{ n.message }}</p>
                        <small class="wf-muted">{{ n.createdAt | date: 'd MMM, h:mm a' }}</small>
                      </div>
                      @if (canDecide(n)) {
                        <app-leave-decision [requestId]="n.leaveRequestId!" [withComment]="false"
                                            (decided)="afterDecision()" />
                      } @else if (!n.isRead) {
                        <button type="button" class="link" (click)="read(n)">Mark read</button>
                      }
                    </li>
                  }
                </ul>
              }

              <a routerLink="/notifications" class="menu__foot" (click)="menuOpen.set(false)">View all notifications</a>
            </div>
          }
        </div>
        <span class="who">{{ auth.user()?.firstName }}</span>
        <button type="button" class="wf-btn wf-btn--ghost wf-btn--sm" (click)="logout()" [disabled]="signingOut()">
          Sign out
        </button>
      </div>
    </header>

    <router-outlet />
  `,
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1.5rem;
      padding: 0.75rem clamp(1rem, 4vw, 2rem);
      background: var(--wf-surface);
      border-bottom: 1px solid var(--wf-border);
    }
    .tabs { display: flex; gap: 0.25rem; flex: 1 1 auto; overflow-x: auto; order: 3; width: 100%; }
    .tabs__link {
      padding: 0.45rem 0.85rem;
      border-radius: var(--wf-radius);
      color: var(--wf-text-muted);
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }
    .tabs__link:hover { background: var(--wf-accent-soft); }
    .tabs__link--active { background: var(--wf-accent-soft); color: var(--wf-accent); }
    .bar__right { display: flex; align-items: center; gap: 0.75rem; margin-left: auto; }
    .who { color: var(--wf-text-muted); font-size: 0.925rem; }
    .notif { position: relative; }
    .bell {
      position: relative;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--wf-text);
      cursor: pointer;
    }
    .bell:hover, .bell--active { background: var(--wf-accent-soft); }
    .bell__badge {
      position: absolute;
      top: 0;
      right: 0;
      min-width: 1.15rem;
      padding: 0 0.3rem;
      border-radius: 999px;
      background: var(--wf-danger);
      color: var(--wf-bg);
      font-size: 0.7rem;
      font-weight: 700;
      line-height: 1.15rem;
      text-align: center;
    }
    .menu {
      position: absolute;
      top: calc(100% + 0.5rem);
      right: 0;
      z-index: 20;
      width: min(26rem, calc(100vw - 2rem));
      max-height: min(32rem, 80dvh);
      display: flex;
      flex-direction: column;
      background: var(--wf-surface);
      border: 1px solid var(--wf-border);
      border-radius: var(--wf-radius-lg);
      box-shadow: var(--wf-shadow);
    }
    .menu__head {
      display: flex; align-items: center; justify-content: space-between; gap: 1rem;
      padding: 0.8rem 1rem; border-bottom: 1px solid var(--wf-border);
    }
    .menu__list { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
    .menu__item {
      display: flex; flex-direction: column; gap: 0.7rem;
      padding: 0.85rem 1rem; border-bottom: 1px solid var(--wf-border);
    }
    .menu__item--unread { background: var(--wf-accent-soft); }
    .menu__text p { margin: 0.15rem 0 0.25rem; font-size: 0.9rem; }
    .menu__empty { margin: 0; padding: 1.5rem 1rem; text-align: center; color: var(--wf-text-muted); }
    .menu__foot {
      padding: 0.75rem 1rem; text-align: center; font-weight: 600; font-size: 0.925rem;
      text-decoration: none; border-top: 1px solid var(--wf-border);
    }
    .link {
      align-self: flex-start; padding: 0; border: 0; background: none;
      color: var(--wf-accent); font-size: 0.875rem; font-weight: 600; cursor: pointer;
    }
    .link:disabled { opacity: 0.5; cursor: default; }
    @media (min-width: 48rem) {
      .tabs { order: 0; width: auto; }
    }
    @media (max-width: 40rem) {
      .notif { position: static; }
      .menu { right: 1rem; left: 1rem; width: auto; }
    }
    @media (max-width: 30rem) { .who { display: none; } }
  `,
})
export class Shell implements OnInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  protected readonly notifications = inject(NotificationService);
  private readonly leave = inject(LeaveService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly signingOut = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly menuItems = signal<AppNotification[]>([]);

  protected readonly items = computed(() => {
    const role = this.auth.user()?.roleId;
    return NAV.filter((i) => !i.roles || (role !== undefined && i.roles.includes(role)));
  });

  constructor() {
    // A decision made anywhere (dashboard, approvals page, this menu) changes the notifications.
    effect(() => {
      this.leave.version();
      untracked(() => {
        this.notifications.refreshUnread();
        if (this.menuOpen()) this.loadMenu();
      });
    });
  }

  ngOnInit(): void {
    this.notifications.startPolling();
  }

  ngOnDestroy(): void {
    this.notifications.stopPolling();
  }

  protected toggleMenu(): void {
    const open = !this.menuOpen();
    this.menuOpen.set(open);
    if (open) this.loadMenu();
  }

  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    const bell = this.host.nativeElement.querySelector('.notif');
    // Clicks on removed nodes (e.g. a button that just left the list) must not close the menu.
    if (this.menuOpen() && bell && target.isConnected && !bell.contains(target)) this.menuOpen.set(false);
  }

  /** Managers/admins can approve or reject straight from an unread "new leave request" notification. */
  protected canDecide(n: AppNotification): boolean {
    const role = this.auth.user()?.roleId;
    return (
      n.type === 'LeaveApplied' &&
      !n.isRead &&
      n.leaveRequestId !== null &&
      (role === RoleId.Manager || role === RoleId.Admin)
    );
  }

  /** The server marks the request's "applied" notifications read when it is decided. */
  protected afterDecision(): void {
    this.loadMenu();
    this.notifications.refreshUnread();
  }

  protected read(n: AppNotification): void {
    this.notifications.markRead(n.id).subscribe(() =>
      this.menuItems.update((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x))),
    );
  }

  protected markAll(): void {
    this.notifications.markAllRead().subscribe(() =>
      this.menuItems.update((list) => list.map((x) => ({ ...x, isRead: true }))),
    );
  }

  protected logout(): void {
    this.signingOut.set(true);
    this.auth.logout().subscribe({
      complete: () => this.router.navigateByUrl('/login'),
    });
  }

  private loadMenu(): void {
    this.notifications.list().subscribe({
      next: (list) => this.menuItems.set(list.slice(0, 10)),
      error: () => {},
    });
  }
}
