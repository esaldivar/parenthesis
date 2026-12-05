import { LocaleService } from '../i18n/locale.service';
import { CalendarCache } from '../cache/calendar-cache';
import { EventThemesService } from '../theme/event-themes.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, ChildSession, DeviceProfiles, FamilySummary, Me } from '../api/api';
import { AppearanceService } from '../theme/appearance.service';
import { ProfilePhotos } from '../profile-photos/profile-photos';
import { OfflineScheduleStore } from '../offline/offline-schedule';

const PICKER_SET_ASIDE_KEY = 'parenthesis.pickerSetAside';

function readSetAside(): boolean {
  try {
    return sessionStorage.getItem(PICKER_SET_ASIDE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Whether a failed request means the server couldn't be reached at all (#815): no answer (status 0), or the service
 * worker's own 504, which it gives for any request it can't send while offline. A gateway timeout from the hosting
 * platform is treated the same: either way, nothing can be read from the server right now.
 */
export function unreachable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status === 504);
}

/** `signed-in` is a parent's account; `child` is a child signed in with their PIN on a registered device. */
export type AuthStatus = 'unknown' | 'anonymous' | 'signed-in' | 'child';

/**
 * Who is using the app, and the device's profile picker. The session itself is an HttpOnly cookie the app never sees
 * (ADR-0004); this store only mirrors what the API says. UI state is not a security boundary: the API enforces every
 * rule, including that a child session can only reach child-safe endpoints (ADR-0006).
 *
 * Antiforgery tokens are tied to who is signed in, so every change of profile (a parent signs in or out, a child
 * signs in, a tablet is paired) fetches a fresh one before anything else is sent.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly api = inject(Api);
  private readonly appearance = inject(AppearanceService);
  private readonly locale = inject(LocaleService);
  private readonly eventThemes = inject(EventThemesService);

  readonly user = signal<Me | null>(null);
  readonly child = signal<ChildSession | null>(null);
  readonly status = signal<AuthStatus>('unknown');
  readonly families = signal<readonly FamilySummary[] | null>(null);
  readonly currentFamily = computed(() => this.families()?.[0] ?? null);
  /** "Who's using Parenthesis?" for this browser, when it's a registered device; null otherwise. */
  readonly device = signal<DeviceProfiles | null>(null);
  private readonly unregisteredDevice = signal(false);
  readonly deviceConfirmedUnregistered = this.unregisteredDevice.asReadonly();
  private deviceLookup = 0;
  /**
   * The server couldn't be reached when the app started (no connection, #815): the app then shows the offline screen,
   * with this device's saved schedule if there is one, instead of sign-in.
   */
  readonly unreachable = signal(false);
  /**
   * Set when a parent signs out of a browser that is another parent's shared device (#405): this tab then goes to
   * sign-in and doesn't show that device's picker (with the other parent's name and photo) until someone signs in
   * again. The device itself stays registered (owner decision, November 5, 2026). Kept for the tab, so a reload or
   * Back doesn't bring the picker back. Not a security boundary: the API still decides who the picker lists and who
   * can sign in.
   */
  private readonly pickerSetAside = signal(readSetAside());

  /** Whether a signed-out visitor is shown this device's picker ("Who's using Parenthesis?") or sign-in. */
  pickerOffered(): boolean {
    return this.device() !== null && !this.pickerSetAside();
  }

  private readonly photos = inject(ProfilePhotos);
  private readonly calendarCache = inject(CalendarCache);
  private readonly offlineSchedule = inject(OfflineScheduleStore);
  /** The family whose photos the viewer sees: the parent's current family, or the signed-in child's. */
  private readonly photoFamily = computed(() =>
    this.status() === 'child' ? (this.child()?.familyId ?? null) : this.status() === 'signed-in' ? (this.currentFamily()?.id ?? null) : null,
  );

  constructor() {
    // Each viewer's photos (#388) load for them alone and are cleared as soon as the profile changes.
    effect(() => {
      const familyId = this.photoFamily();
      untracked(() => void this.photos.load(familyId));
    });
  }

  /** Runs before the first route: an antiforgery token, who (if anyone) is signed in, and this device's picker. */
  async initialize(): Promise<void> {
    // These don't depend on each other, so they go together: after a cold start each round trip is slow (#415). The
    // signed-in parent's families are fetched as soon as they're known, ready for the first page's guard.
    // Without the picker, sign-in still works, but offline caching requires a confirmed unregistered device.
    const device = this.loadDevice().catch(() => this.device.set(null));
    try {
      await Promise.all([
        this.api.antiforgery(),
        this.loadSession().then(() => (this.status() === 'signed-in' ? this.loadFamilies().then(() => undefined, () => undefined) : undefined)),
      ]);
    } catch (error) {
      // API unreachable: treat as signed out; pages show their own errors. With no connection at all, the offline
      // screen shows instead (#815), and the saved schedule is kept: only signing out removes it.
      this.unreachable.set(unreachable(error));
      this.setUser(null);
      await device;
      return;
    }
    this.unreachable.set(false);
    await device;
  }

  /** A parent signs in with their full password. Throws the HTTP error on failure so the form can explain it. */
  async signIn(email: string, password: string): Promise<void> {
    await this.api.login({ email, password });
    await this.api.antiforgery();
    await this.loadSession();
    await this.refreshDeviceAfterSignIn();
  }

  /**
   * The server has just signed a parent in some other way (Google, #642): pick up the new session cookie's antiforgery
   * token, the parent and this device, as a password sign-in does.
   */
  async adoptSignIn(): Promise<void> {
    await this.api.antiforgery();
    await this.loadSession();
    await this.refreshDeviceAfterSignIn();
  }

  /** A child signs in with their PIN on this registered device. Throws the HTTP error (401 tries left, 423 paused/locked). */
  async childSignIn(childId: string, pin: string): Promise<void> {
    await this.api.childSignIn(childId, pin);
    await this.api.antiforgery();
    await this.loadSession();
  }

  /** The parent who set up this shared device enters their profile with their PIN (#153). Throws the HTTP error. */
  async parentPinSignIn(membershipId: string, pin: string): Promise<void> {
    await this.api.parentPinSignIn(membershipId, pin);
    await this.api.antiforgery();
    await this.loadSession();
    await this.refreshDeviceAfterSignIn();
  }

  /**
   * The picker loaded while nobody was signed in says the device isn't "yours". Reload it as the parent, so the shell
   * knows the device is the parent's own shared device (Switch profile, "this device" in Settings).
   */
  private async refreshDeviceAfterSignIn(): Promise<void> {
    await this.loadDevice().catch(() => undefined);
  }

  /**
   * Whether to ask "Is this a shared family device?" after a password sign-in: only for a parent with a family, on a
   * browser that isn't already their shared device. Nothing is registered without the parent's explicit choice.
   */
  async shouldOfferSharedSetup(): Promise<boolean> {
    const [families, device] = await Promise.all([
      this.loadFamilies().catch(() => [] as readonly FamilySummary[]),
      this.loadDevice().catch(() => null),
    ]);
    return families.length > 0 && !(device?.deviceKind === 'Household' && device.isYours) && !this.declinedSharedSetup();
  }

  /**
   * "No, continue to my account": remembered in this browser for this parent only, so a personal device doesn't ask
   * again at every sign-in (owner decision, October 28, 2026). Not a security setting: Settings still offers setup.
   */
  declineSharedSetup(): void {
    const key = this.declinedKey();
    try {
      if (key) {
        localStorage.setItem(key, '1');
      }
    } catch {
      // Storage unavailable (private mode): the question is simply asked again next time.
    }
  }

  private declinedSharedSetup(): boolean {
    const key = this.declinedKey();
    try {
      return key !== null && localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }

  private declinedKey(): string | null {
    const id = this.user()?.id;
    return id ? `parenthesis.sharedDevice.declined:${id}` : null;
  }

  /** "Yes, this is a shared family device." The parent stays signed in: no second password prompt (#153). */
  async setUpSharedDevice(familyId: string, name: string, pin: string | null): Promise<void> {
    await this.api.setUpSharedDevice(familyId, name, pin);
    this.deviceLookup++;
    this.unregisteredDevice.set(false);
    this.offlineSchedule.clear();
    this.setPickerAside(false);
    const key = this.declinedKey();
    try {
      if (key) {
        localStorage.removeItem(key);
      }
    } catch {
      // Nothing to clear.
    }
    await this.api.antiforgery();
    await this.loadDevice();
  }

  /**
   * Switch profile: the server ends this session (parent or child) and keeps the shared device's picker. Local state
   * is cleared even if the request fails, so nothing from the previous profile stays on screen.
   */
  async switchProfile(): Promise<void> {
    const leaving = this.leavingAnotherParentsDevice();
    try {
      await this.api.switchProfile();
    } finally {
      this.offlineSchedule.clear();
      this.setUser(null);
      this.setPickerAside(leaving);
      await this.api.antiforgery().catch(() => undefined);
      await this.loadDevice().catch(() => this.device.set(null));
    }
  }

  /** Makes this browser a child's own tablet. Any session on it ends, so it starts at the picker. */
  async pairDevice(code: string, deviceName: string): Promise<{ childId: string; childFirstName: string }> {
    const paired = await this.api.pairDevice(code, deviceName);
    this.deviceLookup++;
    this.unregisteredDevice.set(false);
    this.offlineSchedule.clear();
    this.setUser(null);
    this.setPickerAside(false);
    await this.api.antiforgery();
    await this.loadDevice();
    return paired;
  }

  /** Sign out. A shared device keeps its picker; Settings → "Stop sharing this device" removes it (ADR-0007). */
  async signOut(): Promise<void> {
    const leaving = this.leavingAnotherParentsDevice();
    try {
      await this.api.logout();
    } finally {
      // The saved offline schedule (#815) leaves with the parent, even if the server couldn't be told.
      this.offlineSchedule.clear();
      this.setUser(null);
      this.setPickerAside(leaving);
      await this.api.antiforgery().catch(() => undefined);
      await this.loadDevice().catch(() => this.device.set(null));
    }
  }

  /** Deletes the parent's account (A-12). The API ends the session; throws the HTTP error so the form can explain it. */
  async deleteAccount(password: string): Promise<void> {
    const leaving = this.leavingAnotherParentsDevice();
    await this.api.deleteAccount(password);
    this.offlineSchedule.clear();
    this.setUser(null);
    this.setPickerAside(leaving);
    await this.api.antiforgery().catch(() => undefined);
    await this.loadDevice().catch(() => undefined);
  }

  async loadFamilies(): Promise<readonly FamilySummary[]> {
    const families = await this.api.myFamilies();
    this.families.set(families);
    return families;
  }

  async createFamily(name: string, timeZone: string): Promise<FamilySummary> {
    const family = await this.api.createFamily({ name, timeZone });
    await this.loadFamilies();
    return family;
  }

  /** Refreshes this device's picker, for example after a parent sets it up or resets a child's PIN. */
  async loadDevice(): Promise<DeviceProfiles | null> {
    const lookup = ++this.deviceLookup;
    try {
      const device = await this.api.deviceProfiles();
      if (lookup === this.deviceLookup) {
        this.unregisteredDevice.set(false);
        this.device.set(device);
        this.offlineSchedule.clear();
      }
    } catch (error) {
      const unregistered = error instanceof HttpErrorResponse && error.status === 404;
      if (lookup === this.deviceLookup) {
        this.unregisteredDevice.set(unregistered);
        if (unregistered) this.device.set(null);
      }
      if (!unregistered) throw error;
    }
    return this.device();
  }

  /** A parent account answers /api/me; a child session is refused there (403) and answers /api/session/child. */
  private async loadSession(): Promise<void> {
    try {
      this.setUser(await this.api.me());
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        // Not signed in here any more (signed out elsewhere, or the session expired): no schedule stays behind.
        this.offlineSchedule.clear();
        this.setUser(null);
        return;
      }
      if (error instanceof HttpErrorResponse && error.status === 403) {
        this.setChild(await this.api.childSession());
        return;
      }
      throw error;
    }
  }

  /**
   * A parent is leaving a session on a browser that may hold a shared device they didn't set up (#405). Decided from
   * the picker loaded while they were signed in, whose "isYours" the server works out for that session. Only the
   * parent who set the device up goes back to its picker; if that's unknown (the picker didn't load), sign-in is the
   * safe answer. A child's paired tablet keeps its picker: it only ever shows that child.
   */
  private leavingAnotherParentsDevice(): boolean {
    const device = this.device();
    return this.status() === 'signed-in' && device?.deviceKind !== 'ChildPaired' && device?.isYours !== true;
  }

  private setPickerAside(aside: boolean): void {
    this.pickerSetAside.set(aside);
    try {
      if (aside) {
        sessionStorage.setItem(PICKER_SET_ASIDE_KEY, '1');
      } else {
        sessionStorage.removeItem(PICKER_SET_ASIDE_KEY);
      }
    } catch {
      // Storage unavailable: the in-memory flag still covers this page until a reload.
    }
  }

  private setUser(user: Me | null): void {
    if (user) {
      this.setPickerAside(false); // Someone signed in again: the next sign-out decides afresh.
      this.unreachable.set(false);
      const saved = this.offlineSchedule.savedFor();
      if (saved !== null && saved !== user.id) {
        this.offlineSchedule.clear(); // Another parent's saved schedule never stays beside this one's.
      }
    }
    this.user.set(user);
    this.child.set(null);
    this.families.set(null);
    this.status.set(user ? 'signed-in' : 'anonymous');
    this.calendarCache.useViewer(user ? `user:${user.id}` : null);
    // Each account has its own appearance; signed out, the app follows the system.
    this.appearance.useAccount(user?.id ?? null);
    this.locale.useAccount(user?.id ?? null, user?.language);
    this.eventThemes.useAccount(user?.id ?? null);
  }

  private setChild(child: ChildSession): void {
    this.setPickerAside(false);
    this.offlineSchedule.clear(); // A child's session never sits beside a parent's saved schedule.
    this.user.set(null);
    this.child.set(child);
    this.families.set(null);
    this.status.set('child');
    this.calendarCache.useViewer(`child:${child.childId}`);
    // A child's appearance is their own, never a parent's (CLAUDE.md: appearance is personal).
    this.appearance.useAccount(`child:${child.childId}`);
    this.locale.useAccount(null); // Child-facing localization is outside issue #534.
    this.eventThemes.useAccount(`child:${child.childId}`);
  }
}
