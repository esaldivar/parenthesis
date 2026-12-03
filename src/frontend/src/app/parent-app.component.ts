import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Walkthrough } from './core/walkthrough/walkthrough.service';
import { WalkthroughTour } from './features/walkthrough/walkthrough-tour.component';
import { ParentShell } from './core/layout/parent-shell/parent-shell';
import { ChatDock } from './features/messages/components/chat-dock/chat-dock.component';

/**
 * The signed-in parent's app: the parent shell with feature UI wired in here, at the composition boundary, so the
 * shell in `core` never imports a feature (ADR-0009): the Messages dock, and the website walkthrough (#817), which
 * makes the shell inert while it's open so assistive technology stays in its dialog.
 */
@Component({
  selector: 'app-parent-app',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ParentShell, WalkthroughTour],
  template: `
    <app-parent-shell [dock]="dock" [attr.inert]="walkthrough.active() ? '' : null" />
    <app-walkthrough-tour />
  `,
  styles: `:host { display: contents; }`,
})
export class ParentApp {
  protected readonly dock = ChatDock;
  protected readonly walkthrough = inject(Walkthrough);
}
