import { LocaleService } from '../../../../core/i18n/locale.service';
import { TranslatePipe } from '../../../../core/i18n/translations';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal,
  untracked, viewChild, viewChildren,
} from '@angular/core';
import { Api, Child, EssentialsBanner, EssentialsSectionId } from '../../../../core/api/api';
import { AuthStore } from '../../../../core/auth/auth.store';
import { EssentialsUpdatesStore } from '../../../../core/essentials/essentials-updates.store';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { Icon } from '../../../../shared/components/icon/icon';
import { PageContainer } from '../../../../shared/components/page-container/page-container.component';
import { ESSENTIALS_SECTIONS, bannerText } from '../../essentials-updates';

/** How long a banner shows, unless the parent is pointing at or focused on the banners (#128: about ten seconds). */
export const BANNER_MS = 10_000;

interface ShownBanner {
  readonly key: string;
  readonly text: string;
  readonly bg: string;
  readonly fg: string;
  readonly art: string;
}

import { AllergiesFoodSection } from '../../components/allergies-food-section/allergies-food-section.component';
import { CaregiversSection } from '../../components/caregivers-section/caregivers-section.component';
import { ClothingSection } from '../../components/clothing-section/clothing-section.component';
import { EmergencyContactsSection } from '../../components/emergency-contacts-section/emergency-contacts-section.component';
import { MedicalProvidersSection } from '../../components/medical-providers-section/medical-providers-section.component';
import { MedicationSection } from '../../components/medication-section/medication-section.component';
import { RoutinesSection } from '../../components/routines-section/routines-section.component';
import { SchoolSection } from '../../components/school-section/school-section.component';
import { WhatHelpsSection } from '../../components/what-helps-section/what-helps-section.component';

/** Medical's banner colours and icon (dusty coral, docs/design/child-essentials-handoff.md); it has its own screen. */
const MEDICAL_TINT = {
  bg: '#f6ddd6', fg: '#6b2f24', darkBg: '#4d2d2a', darkFg: '#ffe1da',
  art: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
} as const;

@Component({
  selector: 'app-child-essentials-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Avatar, Icon, PageContainer, AllergiesFoodSection, CaregiversSection, ClothingSection, EmergencyContactsSection, MedicalProvidersSection, MedicationSection, RoutinesSection, SchoolSection, WhatHelpsSection],
  template: `
    <div appPageContainer>
    <h1 tabindex="-1" #heading>{{ 'feature.child.essentials' | tr }}</h1>
    <!-- The other parent's saves since the last visit (#128): shown once, then gone after about ten seconds or on X. -->
    <div class="banners" aria-live="polite" (mouseenter)="pause()" (mouseleave)="resume()" (focusin)="pause()"
      (focusout)="resume()">
      @for (banner of banners(); track banner.key) {
        <div class="banner" [style.--banner-bg]="banner.bg" [style.--banner-fg]="banner.fg">
          <svg class="banner-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="banner.art" /></svg>
          <p>{{ banner.text }}</p>
          <button type="button" class="dismiss" [attr.aria-label]="('feature.dismiss' | tr) + banner.text" (click)="dismiss(banner.key)">
            <app-icon name="close" [size]="20" />
          </button>
        </div>
      }
    </div>
    @if (loading()) {
      <p role="status">{{ 'feature.loading.child.profiles' | tr }}</p>
    } @else if (failed()) {
      <p role="alert">{{ 'feature.child.profiles.couldn.t.be.loaded' | tr }}</p>
      <button type="button" (click)="retryLoad()">{{ 'feature.try.again' | tr }}</button>
    } @else if (selectedChild(); as child) {
      <div class="layout" [class.focused]="openSection() !== null || medicalOpen()" [class.plain-open]="plainOpen()"
        [class.medical-open]="medicalOpen()" [class.landing]="landing()">
        <div class="children" role="group" aria-label="{{ 'feature.choose.a.child' | tr }}">
          @for (item of children(); track item.id) {
            <button type="button" [attr.aria-pressed]="child.id === item.id" (click)="selectChild(item.id)">
              <!-- The landing (#669, Figma 1321:2) shows the name alone, centered; the sections keep the avatar. -->
              @if (!landing()) {
                <app-avatar [name]="item.firstName" [personId]="item.id" />
              }
              <span class="child-name">{{ item.firstName }}</span>
              @if (updates.unopened(item.id)) {
                <span class="child-dot" aria-hidden="true"></span>
                <span class="visually-hidden">{{ 'feature.has.updates' | tr }}</span>
              }
            </button>
          }
        </div>
        @if (medicalOpen()) {
          <!-- Medical (#659, Figma 174:2): a 640px column beside the children, the faint artwork behind it. -->
          <div class="medical" appPageContainer width="form" [gutters]="false">
            <img class="medical-art" src="art/child-essentials/medical.webp" alt="" />
            @if (familyId(); as family) {
              @for (profile of [child]; track profile.id) {
                <app-medical-providers-section [familyId]="family" [childId]="profile.id" [children]="children()"
                  (back)="closeMedical()" />
                <app-medication-section [familyId]="family" [childId]="profile.id" [children]="children()" />
              }
            }
          </div>
        } @else {
        <section appPageContainer [width]="landing() ? 'full' : 'form'" [gutters]="false"
          aria-labelledby="essentials-heading">
          <h2 id="essentials-heading">{{ 'essentials.copy.childHeading' | tr: { name: child.firstName } }}</h2>
          @if (openSection() !== null) {
            <button type="button" class="back" (click)="closeSection()">
              <app-icon name="chevron-left" [size]="20" />
              {{ 'essentials.copy.allEssentials' | tr: { name: child.firstName } }}
            </button>
          }
          @if (familyId(); as family) {
            @for (profile of [child]; track profile.id) {
              <div class="section-tiles">
                @for (tile of tiles; track tile.section) {
                  <details #disclosure [attr.data-section]="tile.section" (toggle)="tileToggled($event, child.id, tile.section)"
                    [style.--tile-bg]="tile.bg" [style.--tile-fg]="tile.fg"
                    [style.--tile-dark-bg]="tile.darkBg" [style.--tile-dark-fg]="tile.darkFg"
                    [style.--tile-outline]="tile.outline" [style.--tile-dark-outline]="tile.darkOutline">
                    <summary>
                      <img class="tile-art" [src]="'art/child-essentials/tiles/' + tile.image + '.webp'" alt="" />
                      <span class="tile-text">
                        <span class="tile-name">{{ tile.name | tr }}</span><span class="visually-hidden">, </span>
                        <span class="tile-about">{{ tile.aboutKey | tr }}</span>
                      </span>
                      @if (!disclosure.open && tileHasUpdate(child.id, tile.section)) {
                        <span class="child-dot" aria-hidden="true"></span>
                        <span class="visually-hidden">{{ 'feature.updated.8b35ce' | tr }}</span>
                      }
                      <app-icon class="tile-chevron" name="chevron-right" [size]="22" />
                    </summary>
                    <div class="tile-content">
                      @if (openSection() === tile.section) {
                        <header class="section-hero" [class.section-hero--plain]="plainSections.has(tile.section)"
                          [class.section-hero--compact]="tile.section === 'whatHelps' || tile.section === 'routines'"
                          [class.section-hero--caregivers]="tile.section === 'caregivers'"
                          [class.section-hero--tall]="tile.section === 'emergencyContacts'">
                          <h2 id="section-heading" tabindex="-1">{{ tile.name | tr }}</h2>
                          <!-- Redesigned categories put their illustration behind the content instead (#655, #660, #662). -->
                          @if (!plainSections.has(tile.section)) {
                            <img [src]="'art/child-essentials/' + tile.image + '.webp'" alt="" />
                          }
                        </header>
                      }
                      @switch (tile.section) {
                        @case ('school') { <app-school-section [familyId]="family" [childId]="profile.id" /> }
                        @case ('allergiesFood') { <app-allergies-food-section [familyId]="family" [childId]="profile.id" [children]="children()" /> }
                        @case ('routines') { <app-routines-section [familyId]="family" [childId]="profile.id" [children]="children()" /> }
                        @case ('clothing') { <app-clothing-section [familyId]="family" [childId]="profile.id" /> }
                        @case ('whatHelps') { <app-what-helps-section [familyId]="family" [childId]="profile.id" /> }
                        @case ('caregivers') { <app-caregivers-section [familyId]="family" [childId]="profile.id" [children]="children()" /> }
                        @case ('emergencyContacts') { <app-emergency-contacts-section [familyId]="family" [childId]="profile.id" [children]="children()" /> }
                      }
                    </div>
                  </details>
                }
                <button type="button" #medicalTile class="medical-tile" (click)="openMedical(child.id)">
                  <span class="tile-text"><span class="tile-name">{{ 'feature.medical' | tr }}</span>
                    <span class="tile-about">{{ 'feature.doctors.dentists.and.other.providers' | tr }}</span>
                  </span>
                  @if (tileHasUpdate(child.id, 'medical') || tileHasUpdate(child.id, 'medication')) {
                    <span class="child-dot" aria-hidden="true"></span>
                    <span class="visually-hidden">{{ 'feature.updated.8b35ce' | tr }}</span>
                  }
                  <img class="tile-art" src="art/child-essentials/tiles/medical.webp" alt="" />
                  <app-icon class="tile-chevron" name="chevron-right" [size]="22" />
                </button>
              </div>
            }
          }
        </section>
        }
      </div>
    } @else {
      <p>{{ 'feature.no.active.child.profiles.yet' | tr }}</p>
    }
    </div>
  `,
  styles: `
    :host { display: block; }
    h1:focus { outline: none; }
    .layout { display: grid; gap: 1rem; align-content: start; }
    .layout > section { display: grid; gap: 0.75rem; align-content: start; min-width: 0; }
    h2 { margin: 0; }

    /* Children: side by side on phones, a column of cards beside the sections on wider screens. */
    .children { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .children button {
      flex: 1 1 8rem;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 52px;
      padding: 0.5rem 0.875rem;
      border: 1px solid var(--color-outline);
      border-radius: 1rem;
      background: var(--color-surface);
      color: var(--color-text);
      font: inherit;
      font-size: 1.0625rem;
      text-align: start;
      cursor: pointer;
    }
    .children button[aria-pressed='true'] {
      border-color: transparent;
      background: var(--color-selected, var(--color-surface-soft));
      font-weight: 700;
    }
    .child-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }

    /* Landing (#669, Figma 1321:2 / 1321:110): the name alone, centered on both axes, in a 12px-corner choice that is
       highlighted when chosen (no checkmark) and outlined otherwise; 52px on phones, 60px beside the categories. */
    .landing .children { gap: 0.75rem; }
    .landing .children button {
      position: relative;
      justify-content: center;
      padding-inline: 1.75rem;
      border-color: var(--color-child-choice-border);
      border-radius: 0.75rem;
      background: var(--color-child-choice);
      font: 600 1rem / 1.5rem var(--font-family-body);
      text-align: center;
    }
    .landing .children button[aria-pressed='true'] {
      border-color: transparent;
      background: var(--color-child-choice-selected);
      font-weight: 600;
    }
    .landing .child-name { flex: 0 1 auto; }
    /* The update dot sits at the end, so it never pushes the name off center. */
    .landing .children .child-dot { position: absolute; inset-block-start: calc(50% - 0.3125rem); inset-inline-end: 0.875rem; }
    #essentials-heading { font: 600 1.25rem / 1.75rem var(--font-family-body); }

    /* Category cards (#669): each category's original color and outline, its full-color illustration, the text in the
       frames' system font, and a chevron. Phones: text, then the 88x68 art, then the chevron, in a 112px card. */
    .section-tiles { display: grid; gap: 0.75rem; align-items: start; }
    .section-tiles > details {
      min-width: 0;
      border: 1px solid light-dark(var(--tile-outline), var(--tile-dark-outline));
      border-radius: 1rem;
      --essentials-tile-bg: light-dark(var(--tile-bg), var(--tile-dark-bg));
      --essentials-tile-fg: light-dark(var(--tile-fg), var(--tile-dark-fg));
      background: var(--essentials-tile-bg);
      color: var(--essentials-tile-fg);
    }
    .section-tiles summary {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 6.875rem;
      padding: 0.5rem 0.6875rem 0.5rem 0.9375rem;
      border-radius: 0.9375rem;
      cursor: pointer;
      list-style: none;
    }
    /* Medical: the theme's soft green with the standard outline (Figma 1643:99). */
    .medical-tile {
      display: flex; align-items: center; gap: 0.75rem; min-height: 7rem; width: 100%;
      padding: 0.5rem 0.75rem 0.5rem 1rem; border: 1px solid var(--color-outline);
      border-radius: 1rem; background: var(--color-surface-soft); color: var(--color-text);
      text-align: start; font: inherit; cursor: pointer;
    }
    summary::-webkit-details-marker { display: none; }
    summary:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }
    .tile-text { display: grid; gap: 0.125rem; flex: 1; min-width: 0; font-family: var(--font-family); }
    .tile-name { font-size: 1.25rem; font-weight: 700; line-height: 1.5625rem; overflow-wrap: anywhere; }
    .tile-about { font-size: 0.875rem; line-height: 1.18125rem; }
    .tile-art { order: 1; flex: none; width: 5.5rem; height: 4.25rem; object-fit: contain; }
    /* The frames draw every chevron in the page text color except Allergies & Food's, which takes its own. */
    .tile-chevron { order: 2; flex: none; color: var(--color-text); }
    [data-section='allergiesFood'] .tile-chevron { color: inherit; }
    summary .child-dot { order: 1; margin-inline-start: 0; background: currentColor; }

    .back {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      justify-self: start;
      min-height: 44px;
      padding: 0.25rem 0.5rem 0.25rem 0.25rem;
      border: 0;
      border-radius: 0.5rem;
      background: transparent;
      color: var(--color-text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .banners { display: grid; gap: 0.5rem; }
    .banner:last-child { margin-block-end: 1rem; }
    .banner {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 3.25rem;
      padding: 0.25rem 0.25rem 0.25rem 1rem;
      border: 1px solid color-mix(in srgb, var(--banner-fg) 35%, transparent);
      border-radius: 1rem;
      background: var(--banner-bg);
      color: var(--banner-fg);
    }
    .banner p { flex: 1; margin: 0; font-size: 1.0625rem; font-weight: 600; overflow-wrap: anywhere; }
    .banner-icon { flex: none; width: 1.75rem; height: 1.75rem; }
    .child-dot { flex: none; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--color-action); }
    .banner .dismiss {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 44px;
      min-height: 44px;
      padding: 0;
      border: 0;
      border-radius: 0.75rem;
      background: transparent;
      color: inherit;
      cursor: pointer;
    }
    button:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }

    .section-hero {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      min-block-size: 6rem;
      margin-block-end: 0.75rem;
      padding: 0.75rem 1rem;
      border-radius: 1rem;
      background: var(--essentials-tile-bg);
      color: var(--essentials-tile-fg);
    }
    .section-hero h2 {
      min-inline-size: 0;
      font: 700 clamp(1.5rem, 5vw, 2rem) Georgia, serif;
      overflow-wrap: anywhere;
    }
    .section-hero img { inline-size: min(38%, 10rem); block-size: auto; }

    .focused #essentials-heading,
    .focused .medical-tile,
    .focused details:not([open]),
    .focused details[open] > summary { display: none; }
    /* The open section loses its card look entirely, including the category outline (#679). A tile is only open when
       its section is showing, so this doesn't wait for .focused, which arrives on the toggle event a moment later. */
    .section-tiles > details[open] { border: 0; border-radius: 0; }
    .focused details[open] { background: transparent; color: var(--color-text); box-shadow: none; }
    .section-hero h2:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 3px; }
    /* School and Clothing (#655 Figma 133:2, #660 Figma 279:2): the title on the theme background, no tinted box or border. */
    .section-hero.section-hero--plain {
      min-block-size: 3.5rem;
      margin-block-end: 0.75rem;
      padding: 0.75rem 0;
      border-radius: 0;
      background: transparent;
      color: var(--color-text);
    }
    .section-hero--plain h2 { font: 700 1.5rem / 1.875rem var(--font-family-heading); }
    /* What Helps (#667, Figma 878:194): Inter Semi Bold in a 64px (phone) / 72px box with 16px side padding. */
    .section-hero.section-hero--compact { padding-inline: 1rem; }
    .section-hero--compact h2 { font: 600 1.5rem / 1.875rem var(--font-family-body); }
    /* Shared Caregivers (#664, Figma 626:194): Nunito Sans 24/32 in its teal, in a 120px header with 16px padding. */
    .section-hero.section-hero--caregivers { min-block-size: 6rem; padding-inline: 1rem; }
    .section-hero--caregivers h2 { color: var(--color-caregivers-title); font: 700 1.5rem / 2rem var(--font-family-heading); }
    /* Its faint illustration may reach past the column; it never scrolls the page sideways. */
    .layout.plain-open, .layout.medical-open { overflow-x: clip; overflow-clip-margin: 0.5rem; }
    /* School's, Clothing's and Medical's frames (#655, #660, #659) set the chosen child in Inter Semi Bold. */
    .plain-open .children button[aria-pressed='true'],
    .medical-open .children button[aria-pressed='true'] { font-weight: 600; }

    /* Medical (#659, Figma 174:2): a 640px column with the original artwork large and faint behind it. */
    .medical { position: relative; display: grid; align-content: start; min-inline-size: 0; }
    /* Desktop: 760x720, 56px left of the column and 39px below its top (frames 174:3, 174:4). */
    .medical-art {
      --medical-art-opacity: 0.22;
      position: absolute;
      z-index: -1;
      inset-block-start: 2.4375rem;
      inset-inline-start: -3.5rem;
      inline-size: 47.5rem;
      max-inline-size: none;
      block-size: 45rem;
      object-fit: contain;
      opacity: var(--medical-art-opacity);
      filter: grayscale(1);
      mix-blend-mode: luminosity;
      pointer-events: none;
      user-select: none;
    }
    @media (prefers-color-scheme: dark) {
      :host-context(:root:not([data-theme='light'])) .medical-art { --medical-art-opacity: 0.18; }
    }
    :host-context([data-theme='dark']) .medical-art { --medical-art-opacity: 0.18; }
    /* Phones: held in the middle of the screen between the top bar and the navigation as the page scrolls (174:357). */
    @media (max-width: 47.999rem) {
      .medical-art {
        position: fixed;
        inset-block-start: 50%;
        inset-inline: 0.625rem;
        /* An image's auto width follows its own ratio and ignores the right inset, so it ran off the screen (559px at 390). */
        inline-size: calc(100% - 1.25rem);
        block-size: 26.875rem;
        transform: translateY(-50%);
      }
    }
    @media (forced-colors: active) {
      .medical-art { display: none; }
    }

    @media (max-width: 47.999rem) {
      .layout.focused { grid-template-columns: minmax(0, 1fr); }
      .focused .children { display: none; }
    }

    @media (min-width: 48rem) {
      .layout { grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr); }
      .children { flex-direction: column; flex-wrap: nowrap; }
      .children button { flex: none; min-height: 64px; }
      h2 { font-size: 1.75rem; }
      /* Landing beside the categories: a 210px column of 60px choices, 24px from the cards. */
      .layout.landing { grid-template-columns: 13.125rem minmax(0, 1fr); column-gap: 1.5rem; }
      .landing .children { gap: 0.625rem; }
      .landing .children button { min-height: 60px; }
      .layout.landing > section { gap: 0.875rem; }
      #essentials-heading { font-size: 1.5rem; line-height: 2rem; }
      /* Desktop cards (Figma 1321:2), in one column or two: 128px tall, the 112x80 art first, then the text and chevron. */
      .section-tiles summary { min-height: 7.875rem; gap: 1rem; padding-inline: 0.6875rem; }
      .medical-tile { min-height: 8rem; padding-inline: 1rem 0.75rem; }
      .tile-art { order: -1; width: 7rem; height: 5rem; }
      .tile-name { font-size: 1.375rem; line-height: 1.71875rem; }
      .section-hero { min-block-size: 7rem; }
      .section-hero.section-hero--plain { min-block-size: 4rem; }
      .section-hero--plain h2 { font-size: 2rem; line-height: 2.5rem; }
      .section-hero.section-hero--compact { min-block-size: 4.5rem; }
      .section-hero.section-hero--caregivers { min-block-size: 7.5rem; }
      /* Emergency Contacts (#665): Nunito Sans 32/40 in a 120px header with 16px side padding. */
      .section-hero.section-hero--tall { min-block-size: 7.5rem; padding-inline: 1rem; }
      .section-hero--compact h2 { font-size: 1.5rem; line-height: 2.5rem; }
      .section-hero img { inline-size: min(32%, 11rem); max-block-size: 6rem; object-fit: contain; }
    }
    .layout.landing > section { container-type: inline-size; }
    @container (min-width: 46rem) {
      /* Figma 1321:2 caps the landing grid at two 470px cards. */
      .landing .section-tiles { grid-template-columns: repeat(2, minmax(0, 29.375rem)); gap: 0.875rem; }
    }

    @media (forced-colors: active) {
      .section-tiles > details, .banner { border: 1px solid CanvasText; }
      /* Without its highlight, the chosen child still reads as chosen. */
      .landing .children button[aria-pressed='true'] { outline: 3px solid Highlight; outline-offset: -3px; }
    }
  `,
})
export class ChildEssentialsPage {
  private readonly locale = inject(LocaleService);
  private readonly api = inject(Api);
  private readonly auth = inject(AuthStore);
  protected readonly updates = inject(EssentialsUpdatesStore);
  private readonly injector = inject(Injector);
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly disclosures = viewChildren<ElementRef<HTMLDetailsElement>>('disclosure');
  protected readonly medicalOpen = signal(false);
  private readonly medicalTile = viewChild<ElementRef<HTMLButtonElement>>('medicalTile');

  protected closeMedical(): void {
    this.medicalOpen.set(false);
    afterNextRender({ read: () => this.medicalTile()?.nativeElement.focus() }, { injector: this.injector });
  }

  protected readonly openSection = signal<EssentialsSectionId | null>(null);
  /** Categories redesigned with the title on the theme background and their artwork behind the content (#655, #660, #662, #667, #664, #665, #666). */
  protected readonly plainSections: ReadonlySet<EssentialsSectionId> = new Set<EssentialsSectionId>(['school', 'clothing', 'allergiesFood', 'whatHelps', 'caregivers', 'emergencyContacts', 'routines']);
  protected readonly plainOpen = computed(() => {
    const open = this.openSection();
    return open !== null && this.plainSections.has(open);
  });
  /** The category list itself (#669), not an open section or Medical. */
  protected readonly landing = computed(() => this.openSection() === null && !this.medicalOpen());
  private readonly opened = signal<readonly EssentialsBanner[] | null>(null);
  private readonly dismissed = signal<ReadonlySet<string>>(new Set());
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** This visit's banners: one per child and section, in the order they were saved, until dismissed or timed out. */
  protected readonly banners = computed<ShownBanner[]>(() => {
    const names = new Map(this.children().map((child) => [child.id, child.firstName]));
    return (this.opened() ?? [])
      .filter((banner) => names.has(banner.childId) && ESSENTIALS_SECTIONS[banner.section])
      .map((banner) => ({
        key: `${banner.childId}:${banner.section}`,
        text: bannerText(names.get(banner.childId)!, banner, this.locale.locale()),
        ...this.bannerTint(banner.section),
      }))
      .filter((banner) => !this.dismissed().has(banner.key));
  });
  protected readonly familyId = computed(() => this.auth.currentFamily()?.id);
  protected readonly children = signal<readonly Child[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly retry = signal(0);
  protected readonly selectedChild = computed(() =>
    this.children().find((child) => child.id === this.selectedId()) ?? this.children()[0],
  );

  protected readonly tiles = [
    { section: 'school', name: ESSENTIALS_SECTIONS.school.name, image: 'school', aboutKey: 'essentials.tile.school', art: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6M12 7v3',
      bg: '#e1edf9', fg: '#233f63', darkBg: '#263b54', darkFg: '#dbeaff',
      outline: '#b7c7d8', darkOutline: '#4e627a' },
    { section: 'allergiesFood', name: ESSENTIALS_SECTIONS.allergiesFood.name, image: 'allergies', aboutKey: 'essentials.tile.allergies', art: 'M3 13h18c-1 5-4 7-9 7s-8-2-9-7zM12 12c0-5 3-8 8-8-1 5-4 8-8 8z',
      bg: '#faedc5', fg: '#614718', darkBg: '#493b24', darkFg: '#fff0c7',
      outline: '#d8c89f', darkOutline: '#716348' },
    { section: 'routines', name: ESSENTIALS_SECTIONS.routines.name, image: 'routines', aboutKey: 'essentials.tile.routines', art: 'M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5zM17 4v6m-3-3h6',
      bg: '#e0ebdb', fg: '#344f36', darkBg: '#2c4230', darkFg: '#dfefd9',
      outline: '#bac9b7', darkOutline: '#536855' },
    { section: 'clothing', name: ESSENTIALS_SECTIONS.clothing.name, image: 'clothing', aboutKey: 'essentials.tile.clothing', art: 'M9 4 4 6l-2 5 4 2 2-3v10h8V10l2 3 4-2-2-5-5-2c-1 4-5 4-6 0z',
      bg: '#ebe3fa', fg: '#4f386d', darkBg: '#403451', darkFg: '#f1e5ff',
      outline: '#c9bddb', darkOutline: '#675b77' },
    { section: 'whatHelps', name: ESSENTIALS_SECTIONS.whatHelps.name, image: 'what-helps', aboutKey: 'essentials.tile.whatHelps', art: 'M12 20S3 15 3 9a4 4 0 0 1 9-1 4 4 0 0 1 9 1c0 6-9 11-9 11z',
      bg: '#f8e2d4', fg: '#643d2b', darkBg: '#50382f', darkFg: '#ffe9de',
      outline: '#d7beaf', darkOutline: '#775f56' },
    { section: 'caregivers', name: ESSENTIALS_SECTIONS.caregivers.name, image: 'caregivers', aboutKey: 'essentials.tile.caregivers', art: 'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 1a3 3 0 1 0 0-6M2 20v-2a6 6 0 0 1 12 0v2m2-6a5 5 0 0 1 6 5v1',
      bg: '#dcefeb', fg: '#24534c', darkBg: '#254542', darkFg: '#def7f1',
      outline: '#b4cdc8', darkOutline: '#4e6c69' },
    { section: 'emergencyContacts', name: ESSENTIALS_SECTIONS.emergencyContacts.name, image: 'emergency', aboutKey: 'essentials.tile.emergency', art: 'M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 2-2 3-4 2C9 19 5 15 3 7c-1-2 0-4 2-4z',
      bg: '#f7e0e8', fg: '#66384a', darkBg: '#503342', darkFg: '#ffe6ef',
      outline: '#d7bbc5', darkOutline: '#775a68' },
  ] as const;

  private bannerTint(section: EssentialsSectionId): Pick<ShownBanner, 'bg' | 'fg' | 'art'> {
    const tile = this.tiles.find((item) => item.section === (section === 'householdRoutines' ? 'routines' : section))
      ?? MEDICAL_TINT;
    return {
      bg: `light-dark(${tile.bg}, ${tile.darkBg})`,
      fg: `light-dark(${tile.fg}, ${tile.darkFg})`,
      art: tile.art,
    };
  }

  /** Opens Medical; like opening any section, it clears that section's dot. */
  protected openMedical(childId: string): void {
    this.medicalOpen.set(true);
    this.updates.sectionOpened(childId, 'medical');
    this.updates.sectionOpened(childId, 'medication');
  }

  protected tileHasUpdate(childId: string, section: EssentialsSectionId): boolean {
    return this.updates.unopened(childId, section) ||
      (section === 'routines' && this.updates.unopened(childId, 'householdRoutines'));
  }

  protected tileToggled(event: Event, childId: string, section: EssentialsSectionId): void {
    const tile = event.currentTarget as HTMLDetailsElement;
    if (tile.open) {
      this.updates.sectionOpened(childId, section);
      for (const other of this.disclosures()) {
        if (other.nativeElement !== tile) other.nativeElement.open = false;
      }
      this.openSection.set(section);
      afterNextRender({ read: () => {
        if (this.openSection() === section) tile.querySelector<HTMLElement>('.section-hero h2')?.focus();
      } }, { injector: this.injector });
    } else if (this.openSection() === section) {
      this.openSection.set(null);
    }
  }

  /** Back to all of the child's sections; focus returns to the one that was open. */
  protected closeSection(): void {
    const section = this.openSection();
    const open = this.disclosures().find((tile) => tile.nativeElement.dataset['section'] === section)?.nativeElement;
    this.openSection.set(null);
    if (!open) return;
    open.open = false;
    // After the page shows every section again: a hidden summary can't take focus.
    afterNextRender({ read: () => open.querySelector('summary')?.focus() }, { injector: this.injector });
  }

  protected selectChild(id: string): void {
    if (id === this.selectedChild()?.id) return;
    this.selectedId.set(id);
    // On the Medical screen, choosing a child opens their providers and medication.
    if (this.medicalOpen()) {
      this.updates.sectionOpened(id, 'medical');
      this.updates.sectionOpened(id, 'medication');
      return;
    }
    // Inside a section, the parent stays on it for the child they chose (#680): the new child's tiles render closed,
    // so open the same one, which marks it seen and moves focus to its heading like opening it from the list.
    const section = this.openSection();
    if (section === null) return;
    // Every child gets every section's tile, and the open section always comes from one of them.
    afterNextRender({ write: () => {
      this.disclosures().find((item) => item.nativeElement.dataset['section'] === section)!.nativeElement.open = true;
    } }, { injector: this.injector });
  }

  protected retryLoad(): void {
    this.retry.update((attempt) => attempt + 1);
  }

  /** Removes a banner. Focus, if it was on its X, goes to the page heading rather than being lost. */
  protected dismiss(key: string): void {
    const hadFocus = !!document.activeElement?.closest('.banners');
    this.dismissed.update((keys) => new Set([...keys, key]));
    if (hadFocus) this.heading().nativeElement.focus();
  }

  /** Pointing at or focusing the banners holds them, so they can be read. */
  protected pause(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  protected resume(): void {
    this.pause();
    if (!this.opened()?.length) return;
    this.timer = setTimeout(() => {
      this.dismissed.update((keys) => new Set([...keys, ...this.banners().map((banner) => banner.key)]));
    }, BANNER_MS);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pause());
    // Opening the page clears the navigation dot and brings this visit's banners, once.
    effect(() => {
      if (!this.familyId()) return;
      untracked(() => {
        void this.updates.opened().then((banners) => {
          this.opened.set(banners);
          this.resume();
          void this.updates.refresh();
        });
      });
    });
    effect((onCleanup) => {
      const familyId = this.familyId();
      this.retry();
      this.children.set([]);
      this.selectedId.set(null);
      this.failed.set(false);
      this.loading.set(!!familyId);
      if (!familyId) return;

      let active = true;
      onCleanup(() => { active = false; });
      void this.api.children(familyId).then(
        (children) => {
          if (!active) return;
          this.children.set(children.filter((child) => child.status === 'Active'));
          this.loading.set(false);
        },
        () => {
          if (!active) return;
          this.failed.set(true);
          this.loading.set(false);
        },
      );
    });
  }
}
