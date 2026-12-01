import { LocaleService } from '../../../../core/i18n/locale.service';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe, translate } from '../../../../core/i18n/translations';
import { LoadingIndicator } from '../../../../shared/components/brand/loading-indicator';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, ElementRef, Injector, OnInit, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { CalendarNoteChildren } from '../calendar-note-children/calendar-note-children.component';
import { associatedChildIds } from '../../calendar-items';
import { CalendarHeader } from '../calendar-header/calendar-header.component';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Api, Child, SharedTask, TaskInput } from '../../../../core/api/api';
import { generalMessage, toProblem, localizeMessage } from '../../../../core/api/problem';
import { AuthStore } from '../../../../core/auth/auth.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { FORM_STYLES } from '../../../../shared/styles/form-styles';
import { PlainDate } from '../../../../core/dates/plain-date';
import { todayIn } from '../../../../core/dates/dates';
import { revealFirstProblem } from '../../reveal-problem';
import { PAST_DATE, UNREADABLE_DATE, choosable } from '../../date-rules';
import { isPlainDate, providePlainDates, typedValues } from '../../plain-dates';

export const TASK_TITLE_MAX = 80;
export const TASK_DETAILS_MAX = 1000;
export const ITEM_TEXT_MAX = 120;
export const ITEMS_MAX = 50;

type ItemGroup = FormGroup<{ id: FormControl<string>; text: FormControl<string>; required: FormControl<boolean> }>;

/**
 * Add or edit a shared task (#73, part 4: #177). Title, due date, an optional child and details, and an optional
 * checklist whose items can be added, removed and reordered, each required or optional. Saved at once for both
 * parents, with no approval. There's no assignee, attachment or task-level "complete" control: the checklist decides
 * (or Mark done, in the details, when there's no checklist). An edit sends the version it was made from; if the
 * other parent changed the task first, nothing is overwritten and the form offers their latest version.
 */
@Component({
  selector: 'app-task-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    LoadingIndicator,
    CalendarNoteChildren,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatDatepickerModule,
    Icon,
  ],
  providers: [providePlainDates()],
  templateUrl: './task-form.component.html',
  styleUrls: ['../../pages/add-event-page/add-event-page.component.scss', './task-form.component.scss'],
  styles: [FORM_STYLES],
})
export class TaskForm implements OnInit {
  private readonly copyLocale = inject(LocaleService);
  protected readonly calendarHeader = CalendarHeader;
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly announcer = inject(LiveAnnouncer);

  /** The due date to start on when adding. */
  readonly date = input<PlainDate | null>(null);
  /** Editing: the task as last loaded. */
  readonly task = input<SharedTask | null>(null);

  protected readonly titleMax = TASK_TITLE_MAX;
  protected readonly detailsMax = TASK_DETAILS_MAX;
  protected readonly itemMax = ITEM_TEXT_MAX;
  protected readonly itemsMax = ITEMS_MAX;
  private readonly family = this.auth.currentFamily;
  private readonly timeZone = computed(() => this.family()?.timeZone ?? 'UTC');

  protected readonly children = signal<readonly Child[]>([]);
  protected readonly activeChildren = computed(() => this.children().filter((c) => c.status === 'Active'));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly fieldErrors = signal<Readonly<Record<string, string>>>({});
  /** The version this edit is based on; replaced when the parent loads the other parent's latest. */
  private readonly version = signal<number | null>(null);
  protected readonly editing = computed(() => this.task() !== null);
  /** Today in the family's time zone (#232): a new due date is from today on; a task keeps its own when edited. */
  protected readonly today = computed(() => todayIn(this.timeZone(), new Date()));
  protected readonly dayFilter = computed(() => {
    const [today, own] = [this.today(), this.task()?.dueDate];
    return (day: PlainDate | null) => choosable(day, today, own ? [own] : []);
  });

  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(TASK_TITLE_MAX)]],
    dueDate: ['', Validators.required],
    childIds: [[] as string[]],
    details: ['', Validators.maxLength(TASK_DETAILS_MAX)],
    items: this.fb.array<ItemGroup>([]),
  });
  protected readonly selectedChildIds = toSignal(this.form.controls.childIds.valueChanges, { initialValue: [] });
  protected get items(): FormArray<ItemGroup> {
    return this.form.controls.items;
  }

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    const task = this.task();
    if (task) {
      this.fill(task);
    } else {
      const asked = this.date();
      this.form.patchValue({ dueDate: asked && asked >= this.today() ? asked : this.today() });
    }
    const family = this.family();
    if (family) {
      try {
        this.children.set(await this.api.children(family.id));
      } catch {
        // The child list is optional; the task can still be saved without one.
      }
    }
  }

  protected addItem(): void {
    if (this.items.length >= ITEMS_MAX) {
      return;
    }
    this.items.push(this.item('', '', true));
    const index = this.items.length - 1;
    afterNextRender(() => this.focusItem(index), { injector: this.injector });
  }

  protected removeItem(index: number): void {
    const text = this.items.at(index).controls.text.value.trim() || 'Item';
    this.items.removeAt(index);
    void this.announcer.announce(translate('calendar.task.checklistRemoved', this.copyLocale.locale(), { item: text }));
    // Keep the keyboard on the list: the next item, or the Add item button when it was the last.
    afterNextRender(() => (this.items.length > 0 ? this.focusItem(Math.min(index, this.items.length - 1)) : this.focusAdd()), {
      injector: this.injector,
    });
  }

  protected moveItem(index: number, by: -1 | 1): void {
    const to = index + by;
    if (to < 0 || to >= this.items.length) {
      return;
    }
    const moving = this.items.at(index);
    this.items.removeAt(index);
    this.items.insert(to, moving);
    const text = moving.controls.text.value.trim() || 'Item';
    void this.announcer.announce(translate('calendar.task.checklistMoved', this.copyLocale.locale(), { item: text, position: to + 1, total: this.items.length }));
    afterNextRender(() => this.focusMove(to, by), { injector: this.injector });
  }

  protected itemLabel(index: number): string {
    return this.items.at(index).controls.text.value.trim() || `item ${index + 1}`;
  }

  protected fieldError(name: string): string | null {
    const message = this.fieldErrors()[name];
    return message ? localizeMessage(message, this.copyLocale.locale()) : null;
  }

  /** After a conflict: replace the form with the other parent's latest version. */
  protected async loadLatest(): Promise<void> {
    const family = this.family();
    const task = this.task();
    if (!family || !task) {
      return;
    }
    try {
      this.fill(await this.api.task(family.id, task.id));
      this.conflict.set(false);
      this.error.set(null);
      void this.announcer.announce(translate('calendar.task.latest', this.copyLocale.locale()));
      afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>('[formcontrolname="title"]')?.focus(), { injector: this.injector });
    } catch (error) {
      this.error.set(generalMessage(toProblem(error)));
    }
  }

  /** Shows the first problem after a refused save (see revealFirstProblem). */
  private revealProblem(): void {
    afterNextRender(() => revealFirstProblem(this.host.nativeElement), { injector: this.injector });
  }

  protected async submit(): Promise<void> {
    const family = this.family();
    if (!family || this.busy()) {
      return;
    }
    // Clear the last attempt's messages first, so only this attempt's problem is shown and focused.
    this.error.set(null);
    this.conflict.set(false);
    const errors = this.validate();
    this.fieldErrors.set(errors);
    if (Object.keys(errors).length > 0) {
      this.form.markAllAsTouched();
      this.revealProblem();
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    this.conflict.set(false);
    try {
      const existing = this.task();
      const saved = existing
        ? await this.api.updateTask(family.id, existing.id, this.request())
        : await this.api.createTask(family.id, this.request());
      await this.router.navigate(['/calendar'], {
        queryParams: { date: saved.dueDate },
        state: { calendarNotice: existing ? translate('calendar.event.updated', this.copyLocale.locale(), { title: saved.title }) : translate('calendar.event.created', this.copyLocale.locale(), { title: saved.title }) },
      });
    } catch (error) {
      const problem = toProblem(error);
      const serverErrors = Object.fromEntries(Object.entries(problem.errors).map(([k, v]) => [k, v.join(' ')]));
      if (problem.status === 409) {
        this.conflict.set(true);
      } else if (problem.status === 400 && Object.keys(serverErrors).length > 0) {
        this.fieldErrors.set(serverErrors);
      } else {
        this.error.set(generalMessage(problem));
      }
      this.revealProblem();
    } finally {
      this.busy.set(false);
    }
  }

  private fill(task: SharedTask): void {
    this.version.set(task.version);
    this.items.clear();
    for (const i of task.items) {
      this.items.push(this.item(i.id, i.text, i.required));
    }
    this.form.patchValue({ title: task.title, dueDate: task.dueDate, childIds: [...associatedChildIds(task)], details: task.details ?? '' });
  }

  private item(id: string, text: string, required: boolean): ItemGroup {
    return this.fb.group({ id: [id], text: [text], required: [required] });
  }

  private validate(): Record<string, string> {
    const v = typedValues(this.form);
    const errors: Record<string, string> = {};
    if (!v.title.trim()) {
      errors['title'] = 'Enter a title.';
    } else if (v.title.trim().length > TASK_TITLE_MAX) {
      errors['title'] = translate('calendar.task.titleLimit', this.copyLocale.locale(), { max: TASK_TITLE_MAX });
    }
    if (v.dueDate && !isPlainDate(v.dueDate)) {
      errors['dueDate'] = UNREADABLE_DATE;
    } else if (!v.dueDate) {
      errors['dueDate'] = translate('calendar.task.dateRequired', this.copyLocale.locale());
    } else if (v.dueDate < this.today() && v.dueDate !== this.task()?.dueDate) {
      errors['dueDate'] = PAST_DATE;
    }
    if (v.items.some((i) => !i.text.trim() || i.text.trim().length > ITEM_TEXT_MAX)) {
      errors['items'] = translate('calendar.task.checklistLimit', this.copyLocale.locale(), { max: ITEM_TEXT_MAX });
    }
    return errors;
  }

  private request(): TaskInput {
    const v = this.form.getRawValue();
    return {
      title: v.title.trim(),
      dueDate: v.dueDate,
      childIds: v.childIds,
      childId: v.childIds.length === 1 ? v.childIds[0] : null,
      details: v.details.trim() || undefined,
      items: v.items.map((i) => ({ ...(i.id ? { id: i.id } : {}), text: i.text.trim(), required: i.required })),
      ...(this.editing() ? { version: this.version() ?? undefined } : {}),
    };
  }

  private focusItem(index: number): void {
    this.host.nativeElement.querySelectorAll<HTMLInputElement>('.item input[type="text"]')[index]?.focus();
  }

  private focusAdd(): void {
    this.host.nativeElement.querySelector<HTMLButtonElement>('.add-item')?.focus();
  }

  /** Keep focus on the move button that was pressed, or its partner when the item reached an end. */
  private focusMove(index: number, by: -1 | 1): void {
    const row = this.host.nativeElement.querySelectorAll<HTMLElement>('.item')[index];
    const wanted = row?.querySelector<HTMLButtonElement>(by === -1 ? '.move-up' : '.move-down');
    (wanted && !wanted.disabled ? wanted : row?.querySelector<HTMLButtonElement>(by === -1 ? '.move-down' : '.move-up'))?.focus();
  }

  /** Where Cancel goes: the day being edited or added. */
  protected readonly back = computed(() => this.task()?.dueDate ?? this.date() ?? todayIn(this.timeZone(), new Date()));
}
