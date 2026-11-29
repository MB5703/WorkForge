import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LeaveRequest, LeaveStatus } from '../../../core/leave/leave.models';
import { LeaveService, apiErrorMessage } from '../../../core/leave/leave.service';
import { LeaveDecision } from '../decision/leave-decision';

type Mode = 'approvals' | 'history';

/**
 * Manager/Admin view of leave requests. Managers see their direct reports, admins see everyone.
 * mode=approvals: pending requests with approve/reject. mode=history: everything, filterable by status.
 */
@Component({
  selector: 'app-approvals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, LeaveDecision],
  template: `
    <main class="wf-page">
      <h1 class="wf-page__title">{{ mode() === 'approvals' ? 'Leave approvals' : 'Team leave history' }}</h1>

      @if (mode() === 'history') {
        <div class="wf-field filter">
          <label for="status">Status</label>
          <select id="status" [ngModel]="status()" (ngModelChange)="setStatus($event)">
            <option value="">All</option>
            @for (s of statuses; track s) {
              <option [value]="s">{{ s }}</option>
            }
          </select>
        </div>
      }

      @if (error()) {
        <p class="wf-alert" role="alert">{{ error() }}</p>
      }

      <section class="wf-card">
        @if (loading()) {
          <p class="wf-empty">Loading…</p>
        } @else if (requests().length === 0) {
          <p class="wf-empty">{{ mode() === 'approvals' ? 'No pending requests.' : 'No leave requests found.' }}</p>
        } @else {
          <div class="wf-table-wrap">
            <table class="wf-table">
              <thead>
                <tr>
                  <th>Employee</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th>
                  @if (mode() === 'approvals') { <th>Decision</th> }
                </tr>
              </thead>
              <tbody>
                @for (r of requests(); track r.id) {
                  <tr>
                    <td>{{ r.employeeName }}<div class="wf-muted"><small>{{ r.employeeCode }}</small></div></td>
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
                    <td>
                      <span class="wf-badge wf-badge--{{ r.status }}">{{ r.status }}</span>
                      @if (r.reviewerName && r.status !== 'Pending' && r.status !== 'Cancelled') {
                        <div class="wf-muted"><small>by {{ r.reviewerName }}</small></div>
                      }
                    </td>
                    @if (mode() === 'approvals') {
                      <td><app-leave-decision [requestId]="r.id" (decided)="load()" /></td>
                    }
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
    .filter { max-width: 14rem; }
  `,
})
export class Approvals {
  /** Bound from route data via withComponentInputBinding. */
  readonly mode = input<Mode>('approvals');

  private readonly leave = inject(LeaveService);

  protected readonly statuses: LeaveStatus[] = ['Pending', 'Approved', 'Rejected', 'Cancelled'];
  protected readonly requests = signal<LeaveRequest[]>([]);
  protected readonly status = signal<LeaveStatus | ''>('');
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    // Loads on start, and again whenever a decision is made anywhere (e.g. from the bell menu).
    effect(() => {
      this.leave.version();
      this.mode();
      untracked(() => this.load());
    });
  }

  protected setStatus(value: LeaveStatus | ''): void {
    this.status.set(value);
    this.load();
  }

  protected load(): void {
    const filter = this.mode() === 'approvals' ? 'Pending' : this.status() || undefined;
    this.leave.team(filter).subscribe({
      next: (rows) => {
        this.error.set('');
        this.requests.set(rows);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err));
        this.loading.set(false);
      },
    });
  }
}
