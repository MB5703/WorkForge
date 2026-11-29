import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { LeaveService, apiErrorMessage } from '../../../core/leave/leave.service';

/** Approve / reject buttons (with an optional comment box) for one pending leave request. */
@Component({
  selector: 'app-leave-decision',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    <div class="decision">
      @if (withComment()) {
        <input type="text" class="decision__comment" placeholder="Comment (optional)" maxlength="500"
               aria-label="Comment" [ngModel]="comment()" (ngModelChange)="comment.set($event)" />
      }
      <div class="decision__buttons">
        <button type="button" class="wf-btn wf-btn--success wf-btn--sm" (click)="decide(true)" [disabled]="busy()">
          Approve
        </button>
        <button type="button" class="wf-btn wf-btn--danger wf-btn--sm" (click)="decide(false)" [disabled]="busy()">
          Reject
        </button>
      </div>
      @if (error()) {
        <span class="wf-field__error" role="alert">{{ error() }}</span>
      }
    </div>
  `,
  styles: `
    .decision { display: flex; flex-direction: column; gap: 0.6rem; min-width: 12rem; }
    .decision__comment {
      width: 100%; min-height: 2.25rem; padding: 0 0.7rem;
      background: var(--wf-surface); border: 1px solid var(--wf-border); border-radius: var(--wf-radius);
    }
    .decision__comment:focus { outline: none; border-color: var(--wf-accent); box-shadow: 0 0 0 3px var(--wf-accent-soft); }
    .decision__buttons { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `,
})
export class LeaveDecision {
  readonly requestId = input.required<number>();
  readonly withComment = input(true);
  /** Emits after the server accepted the decision (the request is no longer pending). */
  readonly decided = output<void>();

  private readonly leave = inject(LeaveService);
  protected readonly comment = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected decide(approve: boolean): void {
    this.busy.set(true);
    this.error.set('');
    const id = this.requestId();
    const comment = this.comment().trim() || undefined;
    (approve ? this.leave.approve(id, comment) : this.leave.reject(id, comment))
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => this.decided.emit(),
        error: (err) => {
          this.error.set(apiErrorMessage(err));
          this.decided.emit(); // it may have been cancelled or decided meanwhile; let the caller reload
        },
      });
  }
}
