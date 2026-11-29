import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LeaveAllocation } from '../../core/leave/leave.models';
import { LeaveService, apiErrorMessage } from '../../core/leave/leave.service';

interface Row {
  userId: number;
  employeeCode: string;
  employeeName: string;
  cells: LeaveAllocation[];
}

/** Admin: how many days each employee gets per leave type for a year, with usage. */
@Component({
  selector: 'app-leave-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <main class="wf-page">
      <h1 class="wf-page__title">Leave allocations</h1>
      <p class="wf-muted intro">
        Set each employee's yearly quota per leave type. Review and override approvals from the
        Approvals and Team History tabs, which show every employee for admins.
      </p>

      <div class="wf-field year">
        <label for="year">Year</label>
        <input id="year" type="number" min="2000" max="2100" [ngModel]="year()" (ngModelChange)="setYear($event)" />
      </div>

      @if (message()) { <p class="ok" role="status">{{ message() }}</p> }
      @if (error()) { <p class="wf-alert" role="alert">{{ error() }}</p> }

      <section class="wf-card">
        @if (rows().length === 0) {
          <p class="wf-empty">Loading…</p>
        } @else {
          <div class="wf-table-wrap">
            <table class="wf-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  @for (c of rows()[0].cells; track c.balance.leaveTypeId) {
                    <th>{{ c.balance.leaveTypeName }} (allocated · used · pending)</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.userId) {
                  <tr>
                    <td>{{ row.employeeName }}<div class="wf-muted"><small>{{ row.employeeCode }}</small></div></td>
                    @for (c of row.cells; track c.balance.leaveTypeId) {
                      <td>
                        <div class="cell">
                          <input type="number" min="0" max="365" step="0.5"
                                 [attr.aria-label]="c.balance.leaveTypeName + ' allocation for ' + row.employeeName"
                                 [ngModel]="c.balance.allocated"
                                 (change)="save(c, $any($event.target).value)" />
                          <small class="wf-muted">{{ c.balance.used }} · {{ c.balance.pending }}</small>
                        </div>
                      </td>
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
    .intro { margin: 0; }
    .year { max-width: 9rem; }
    .cell { display: flex; align-items: center; gap: 0.6rem; }
    .cell input {
      width: 5.5rem; min-height: 2.1rem; padding: 0 0.6rem;
      background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: var(--wf-radius);
    }
    .ok { margin: 0; padding: 0.7rem 0.9rem; border-radius: var(--wf-radius);
          background: var(--wf-success-soft); color: var(--wf-success); font-size: 0.925rem; }
  `,
})
export class LeaveAdmin implements OnInit {
  private readonly leave = inject(LeaveService);

  protected readonly year = signal(new Date().getFullYear());
  protected readonly rows = signal<Row[]>([]);
  protected readonly error = signal('');
  protected readonly message = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected setYear(value: number): void {
    if (value >= 2000 && value <= 2100) {
      this.year.set(value);
      this.load();
    }
  }

  protected save(cell: LeaveAllocation, raw: string): void {
    this.error.set('');
    this.message.set('');
    const days = Number(raw);
    if (raw === '' || Number.isNaN(days) || days < 0) {
      this.error.set('Enter a valid number of days.');
      this.load();
      return;
    }
    this.leave.setAllocation(cell.userId, cell.balance.leaveTypeId, this.year(), days).subscribe({
      next: () => {
        this.message.set(`Updated ${cell.employeeName}'s ${cell.balance.leaveTypeName} allocation to ${days}.`);
        this.load();
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err));
        this.load();
      },
    });
  }

  private load(): void {
    this.leave.allocations(this.year()).subscribe({
      next: (list) => {
        const byUser = new Map<number, Row>();
        for (const a of list) {
          const row = byUser.get(a.userId) ?? {
            userId: a.userId,
            employeeCode: a.employeeCode,
            employeeName: a.employeeName,
            cells: [],
          };
          row.cells.push(a);
          byUser.set(a.userId, row);
        }
        this.rows.set([...byUser.values()]);
      },
      error: (err) => this.error.set(apiErrorMessage(err)),
    });
  }
}
