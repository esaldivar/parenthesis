import { DialogRef } from '@angular/cdk/dialog';
import { HttpClient } from '@angular/common/http';
import { afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe } from '../../../core/i18n/translations';
import { Logo } from '../../../shared/components/brand/logo';

@Component({
  selector: 'app-support-dialog',
  imports: [Logo, MatButtonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-logo [decorative]="true" />
    <h2 id="support-dialog-title">{{ 'help.supportTitle' | tr }}</h2>
    @if (sent()) {
      <div role="status">
        <p><strong>{{ 'help.requestReceived' | tr }}</strong></p>
        <p>{{ 'help.replyConfirmation' | tr }}</p>
      </div>
      <div class="actions">
        <button #done mat-flat-button type="button" (click)="dialog.close()">{{ 'help.close' | tr }}</button>
      </div>
    } @else {
      <form (submit)="send($event, replyEmail.value, message.value)" [attr.aria-busy]="sending()">
        <label for="support-email">{{ 'help.replyEmail' | tr }}</label>
        <input #replyEmail id="support-email" type="email" autocomplete="email" maxlength="254" required [disabled]="sending()" />
        <label for="support-message">{{ 'help.supportMessage' | tr }}</label>
        <textarea #message id="support-message" rows="4" maxlength="4000" required [disabled]="sending()" aria-describedby="support-privacy"></textarea>
        <p id="support-privacy">{{ 'help.emailInstructions' | tr }}</p>
        @if (failed()) {
          <p role="alert">{{ 'help.requestFailed' | tr }}</p>
        }
        <div class="actions">
          <button mat-button type="button" (click)="dialog.close()" [disabled]="sending()">{{ 'feedback.cancel' | tr }}</button>
          <button mat-flat-button type="submit" [disabled]="sending()">
            {{ (sending() ? 'feedback.sending' : 'help.sendRequest') | tr }}
          </button>
        </div>
      </form>
    }
  `,
  styles: `
    :host {
      display: block;
      max-height: inherit;
      overflow: auto;
      padding: var(--space-4);
      border-radius: var(--radius-card);
      background: var(--color-surface);
      color: var(--color-text);
    }
    form {
      display: grid;
      gap: var(--space-2);
    }
    input, textarea {
      min-block-size: var(--target-min);
      min-inline-size: 0;
      padding: var(--space-2);
      border: 1px solid var(--color-outline);
      border-radius: var(--radius-control);
      background: var(--color-surface);
      color: inherit;
      font: inherit;
    }
    textarea { resize: vertical; }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
})
export class SupportDialog {
  protected readonly dialog = inject(DialogRef);
  private readonly http = inject(HttpClient);
  private readonly done = viewChild('done', { read: ElementRef<HTMLButtonElement> });
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly failed = signal(false);

  constructor() {
    afterRenderEffect(() => this.done()?.nativeElement.focus());
  }

  protected async send(event: Event, replyEmail: string, message: string): Promise<void> {
    event.preventDefault();
    if (this.sending()) return;
    this.sending.set(true);
    this.failed.set(false);
    this.dialog.disableClose = true;

    try {
      await firstValueFrom(this.http.post<void>('/api/support', { replyEmail: replyEmail.trim(), message: message.trim() }));
      this.sent.set(true);
    } catch {
      this.failed.set(true);
    } finally {
      this.sending.set(false);
      this.dialog.disableClose = false;
    }
  }
}
