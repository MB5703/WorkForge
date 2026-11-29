import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, startWith } from 'rxjs';
import { RoleId } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { LeaveDecision } from '../leave/decision/leave-decision';
import { LeaveBalance, LeaveRequest, LeaveType, countWorkingDays } from '../../core/leave/leave.models';
import { LeaveService, apiErrorMessage } from '../../core/leave/leave.service';

/** "My Leave": balances, apply form and personal history. */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DatePipe, RouterLink, LeaveDecision],
  template: `
    <main class="wf-page">
      <h1 class="wf-page__title">Welcome, {{ auth.user()?.firstName }}</h1>

      @if (isApprover()) {
        <section class="wf-card" aria-labelledby="pend-h">
          <div class="card-head">
            <h2 class="wf-card__title" id="pend-h">
              Pending approvals
              @if (pending().length > 0) { <span class="wf-badge wf-badge--Pending">{{ pending().length }}</span> }
            </h2>
            <a routerLink="/leave/approvals" class="card-link">View all</a>
          </div>
          @if (pending().length === 0) {
            <p class="wf-empty">Nothing waiting for your approval.</p>
          } @else {
            <div class="wf-table-wrap">
              <table class="wf-table">
                <thead>
                  <tr><th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Decision</th></tr>
                </thead>
                <tbody>
                  @for (r of pending(); track r.id) {
                    <tr>
                      <td>{{ r.employeeName }}<div class="wf-muted"><small>{{ r.employeeCode }}</small></div></td>
                      <td>{{ r.leaveTypeName }}</td>
                      <td>
                        {{ r.startDate | date: 'd MMM y' }}
                        @if (r.endDate !== r.startDate) { – {{ r.endDate | date: 'd MMM y' }} }
                      </td>
                      <td>{{ r.days }}@if (r.isHalfDay) { <small class="wf-muted"> (half)</small> }</td>
                      <td>{{ r.reason }}</td>
                      <td><app-leave-decision [requestId]="r.id" (decided)="loadPending()" /></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }

      <section class="wf-grid" aria-label="Leave balances">
        @for (b of balances(); track b.leaveTypeId) {
          <article class="wf-card bal">
            <h2 class="bal__name">{{ b.leaveTypeName }}</h2>
            <p class="bal__num">{{ b.remaining }} <small>of {{ b.allocated }} days left</small></p>
            <p class="wf-muted bal__meta">{{ b.used }} used · {{ b.pending }} pending</p>
          </article>
        }
      </section>

      <section class="wf-card" aria-labelledby="apply-h">
        <h2 class="wf-card__title" id="apply-h">Apply for leave</h2>
        @if (formError()) {
          <p class="wf-alert" role="alert">{{ formError() }}</p>
        }
        @if (success()) {
          <p class="ok" role="status">{{ success() }}</p>
        }
        <form class="wf-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="wf-field">
            <label for="type">Leave type</label>
            <select id="type" formControlName="leaveTypeId">
              @for (t of types(); track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
          </div>
          <div class="wf-field" [class.wf-field--invalid]="invalid('startDate')">
            <label for="start">From</label>
            <input id="start" type="date" formControlName="startDate" />
          </div>
          <div class="wf-field" [class.wf-field--invalid]="invalid('endDate')">
            <label for="end">To</label>
            <input id="end" type="date" formControlName="endDate" />
          </div>
          <label class="wf-check">
            <input type="checkbox" formControlName="isHalfDay" /> Half day
          </label>
          <div class="wf-field wf-field--wide" [class.wf-field--invalid]="invalid('reason')">
            <label for="reason">Reason</label>
            <textarea id="reason" rows="2" formControlName="reason" maxlength="500"></textarea>
            @if (invalid('reason')) {
              <span class="wf-field__error">Please give a reason (at least 3 characters).</span>
            }
          </div>
          <div class="wf-field--wide submit">
            <span class="wf-muted">
              {{ days() }} working day(s) (Mon–Fri) @if (selectedBalance(); as sb) { · {{ sb.remaining }} available }
            </span>
            <button type="submit" class="wf-btn wf-btn--primary" [disabled]="submitting()">
              @if (submitting()) { <span class="wf-spinner" aria-hidden="true"></span> }
              Apply
            </button>
          </div>
        </form>
      </section>

      <section class="wf-card" aria-labelledby="hist-h">
        <h2 class="wf-card__title" id="hist-h">My leave history</h2>
        @if (listError()) {
          <p class="wf-alert" role="alert">{{ listError() }}</p>
        }
        @if (history().length === 0) {
          <p class="wf-empty">You haven't applied for any leave yet.</p>
        } @else {
          <div class="wf-table-wrap">
            <table class="wf-table">
              <thead>
                <tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                @for (r of history(); track r.id) {
                  <tr>
                    <td>{{ r.leaveTypeName }}</td>
                    <td>
                      {{ r.startDate | date: 'd MMM y' }}
                      @if (r.endDate !== r.startDate) { – {{ r.endDate | date: 'd MMM y' }} }
                    </td>
                    <td>{{ r.days }}@if (r.isHalfDay) { <small class="wf-muted"> (half)</small> }</td>
                    <td>
                      {{ r.reason }}
                      @if (r.reviewComment) {
                        <div class="wf-muted"><small>{{ r.reviewerName }}: {{ r.reviewComment }}</small></div>
                      }
                    </td>
                    <td><span class="wf-badge wf-badge--{{ r.status }}">{{ r.status }}</span></td>
                    <td>
                      @if (r.status === 'Pending') {
                        <button type="button" class="wf-btn wf-btn--danger wf-btn--sm"
                                (click)="cancel(r)" [disabled]="busyId() === r.id">Cancel</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </main>
  `,
  styles: `
    .card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
    .card-head .wf-card__title { display: flex; align-items: center; gap: 0.6rem; }
    .card-link { font-size: 0.925rem; font-weight: 600; }
    .bal__name { margin: 0; font-size: 0.95rem; color: var(--wf-text-muted); }
    .bal__num { margin: 0.25rem 0; font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; }
    .bal__num small { font-size: 0.85rem; font-weight: 500; color: var(--wf-text-muted); letter-spacing: 0; }
    .bal__meta { margin: 0; font-size: 0.875rem; }
    .submit { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
    .ok { margin: 0 0 1rem; padding: 0.7rem 0.9rem; border-radius: var(--wf-radius);
          background: var(--wf-success-soft); color: var(--wf-success); font-size: 0.925rem; }
  `,
})
export class Dashboard implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly leave = inject(LeaveService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = signal<LeaveType[]>([]);
  protected readonly balances = signal<LeaveBalance[]>([]);
  protected readonly history = signal<LeaveRequest[]>([]);
  protected readonly submitting = signal(false);
  protected readonly busyId = signal<number | null>(null);
  protected readonly formError = signal('');
  protected readonly listError = signal('');
  protected readonly success = signal('');

  protected readonly form = this.fb.group({
    leaveTypeId: this.fb.control(1),
    startDate: this.fb.control('', Validators.required),
    endDate: this.fb.control('', Validators.required),
    isHalfDay: this.fb.control(false),
    reason: this.fb.control('', [Validators.required, Validators.minLength(3), Validators.maxLength(500)]),
  });

  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });
  protected readonly days = computed(() => {
    const v = this.value();
    return countWorkingDays(v.startDate ?? '', v.endDate ?? '', !!v.isHalfDay);
  });
  protected readonly selectedBalance = computed(() =>
    this.balances().find((b) => b.leaveTypeId === Number(this.value().leaveTypeId)),
  );

  protected readonly pending = signal<LeaveRequest[]>([]);
  /** Managers and admins also see requests waiting for their approval; regular employees do not. */
  protected readonly isApprover = computed(() => {
    const role = this.auth.user()?.roleId;
    return role === RoleId.Manager || role === RoleId.Admin;
  });

  constructor() {
    // Reload the pending list on start and whenever a decision is made elsewhere (e.g. the bell menu).
    effect(() => {
      this.leave.version();
      if (this.isApprover()) untracked(() => this.loadPending());
    });
  }

  ngOnInit(): void {
    this.leave.types().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((t) => this.types.set(t));
    this.reload();
  }

  protected loadPending(): void {
    this.leave.team('Pending').subscribe({
      next: (rows) => this.pending.set(rows),
      error: () => {},
    });
  }

  protected invalid(name: 'startDate' | 'endDate' | 'reason'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  protected submit(): void {
    this.formError.set('');
    this.success.set('');
    const v = this.form.getRawValue();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (v.endDate < v.startDate) {
      this.formError.set('End date cannot be before the start date.');
      return;
    }
    if (v.isHalfDay && v.startDate !== v.endDate) {
      this.formError.set('A half-day leave must be a single day.');
      return;
    }
    if (this.days() === 0) {
      this.formError.set('The selected dates contain no working days (Mon–Fri).');
      return;
    }
    this.submitting.set(true);
    this.leave
      .apply({ ...v, leaveTypeId: Number(v.leaveTypeId), reason: v.reason.trim() })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (r) => {
          this.success.set(
            r.status === 'Approved' ? 'Leave recorded and approved.' : 'Leave request submitted for approval.',
          );
          this.form.patchValue({ startDate: '', endDate: '', isHalfDay: false, reason: '' });
          this.form.markAsUntouched();
          this.form.markAsPristine();
          this.reload();
        },
        error: (err) => this.formError.set(apiErrorMessage(err)),
      });
  }

  protected cancel(r: LeaveRequest): void {
    this.busyId.set(r.id);
    this.leave
      .cancel(r.id)
      .pipe(finalize(() => this.busyId.set(null)))
      .subscribe({
        next: () => this.reload(),
        error: (err) => this.listError.set(apiErrorMessage(err)),
      });
  }

  private reload(): void {
    this.leave.balance().subscribe((b) => this.balances.set(b));
    this.leave.mine().subscribe({
      next: (h) => {
        this.listError.set('');
        this.history.set(h);
      },
      error: (err) => this.listError.set(apiErrorMessage(err)),
    });
  }
}
