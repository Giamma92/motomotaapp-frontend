import { Injectable, NgZone, effect } from '@angular/core';
import { HttpService } from './http.service';
import { AuthService } from './auth.service';
import { BehaviorSubject, firstValueFrom } from 'rxjs';

export interface PushStatus {
  swAvailable: boolean;
  swRegistered: boolean;
  swReady: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  error: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class PushNotificationService {
  private cachedPublicKey?: string;
  private vapidKeyPromise?: Promise<string | undefined>;
  private currentSub?: PushSubscription;

  private statusSubject = new BehaviorSubject<PushStatus>({
    swAvailable: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    swRegistered: false,
    swReady: false,
    permission: 'unsupported',
    subscribed: false,
    error: null
  });
  status$ = this.statusSubject.asObservable();

  constructor(
    private httpService: HttpService,
    private authService: AuthService,
    private zone: NgZone
  ) {
    effect(() => {
      this.authService.tokenSignal();
      if (this.authService.isAuthenticated()) {
        this.init();
      } else {
        this.currentSub = undefined;
        this.cachedPublicKey = undefined;
        this.vapidKeyPromise = undefined;
        this.updateStatus({ subscribed: false, error: null });
      }
    });
  }

  private async init(): Promise<void> {
    const swOk = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    if (!swOk) return;

    if (typeof Notification === 'undefined' || !('Notification' in window)) {
      this.updateStatus({ permission: 'unsupported' });
      return;
    }

    const perm = Notification.permission as NotificationPermission;
    this.updateStatus({ permission: perm });

    // Pre-cache VAPID key early (deduplicated promise)
    const keyPromise = this.fetchVapidKey();

    // Check existing subscription
    try {
      const reg = await navigator.serviceWorker.ready;
      this.updateStatus({ swReady: true, swRegistered: true });

      await keyPromise;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const keyMatches = await this.subscriptionMatchesCurrentKey(sub);
        if (!keyMatches) {
          await sub.unsubscribe();
          if ((Notification.permission as NotificationPermission) === 'granted') {
            await this.requestSubscription();
          }
        } else {
          this.currentSub = sub;
          this.updateStatus({ subscribed: true });
        }
      }
    } catch {
      // SW not ready yet
    }
  }

  private fetchVapidKey(): Promise<string | undefined> {
    if (this.cachedPublicKey) {
      return Promise.resolve(this.cachedPublicKey);
    }
    if (!this.vapidKeyPromise) {
      this.vapidKeyPromise = firstValueFrom(
        this.httpService.genericGet<{ publicKey: string }>('push/vapid-public-key')
      )
        .then(resp => {
          if (!resp) {
            this.updateStatus({ error: 'Nessuna risposta dal server (verifica deploy backend)' });
            return undefined;
          }
          this.cachedPublicKey = resp.publicKey;
          if (!this.cachedPublicKey) {
            this.updateStatus({ error: 'Chiave VAPID mancante nel backend (aggiungi VAPID_PUBLIC_KEY su Vercel)' });
          }
          return this.cachedPublicKey;
        })
        .catch(() => {
          this.updateStatus({ error: 'Impossibile contattare il backend (verifica URL API e CORS)' });
          return undefined;
        })
        .finally(() => {
          this.vapidKeyPromise = undefined;
        });
    }
    return this.vapidKeyPromise;
  }

  /**
   * True when the subscription was created with the backend's current VAPID
   * public key (or when the comparison cannot be made safely).
   */
  private async subscriptionMatchesCurrentKey(sub: PushSubscription): Promise<boolean> {
    try {
      const key = this.cachedPublicKey || await this.fetchVapidKey();
      if (!key) return true;

      const subKey = sub.options.applicationServerKey;
      if (!subKey) return true;

      const subBytes = new Uint8Array(subKey as ArrayBuffer);
      const keyBytes = this.urlBase64ToUint8Array(key);
      if (subBytes.length !== keyBytes.length) return false;
      return subBytes.every((value, index) => value === keyBytes[index]);
    } catch {
      return true;
    }
  }

  async requestSubscription(): Promise<boolean> {
    const status = this.statusSubject.value;
    if (!status.swAvailable) {
      this.updateStatus({ error: 'Service Worker non supportato' });
      return false;
    }
    if (typeof Notification === 'undefined' || !('Notification' in window)) {
      this.updateStatus({ permission: 'unsupported', error: 'Notifiche push non supportate su questo browser' });
      return false;
    }
    if (status.subscribed && this.currentSub) return true;

    try {
      const reg = await navigator.serviceWorker.ready;
      this.updateStatus({ swReady: true, swRegistered: true });

      const key = await this.fetchVapidKey();
      if (!key) {
        this.updateStatus({ error: 'Chiave VAPID non configurata su Vercel (manca VAPID_PUBLIC_KEY)' });
        return false;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(key) as BufferSource | string
      });

      this.currentSub = sub;

      await firstValueFrom(
        this.httpService.genericPost('push/subscribe', {
          endpoint: sub.endpoint,
          keys: {
            p256dh: this.arrayBufferToBase64(sub.getKey('p256dh')),
            auth: this.arrayBufferToBase64(sub.getKey('auth'))
          }
        })
      );

      this.updateStatus({ subscribed: true, error: null });
      return true;
    } catch (err: any) {
      this.updateStatus({ error: err?.message || err?.toString() || 'Errore sconosciuto' });
      return false;
    }
  }

  async unsubscribe(): Promise<void> {
    if (!this.currentSub) return;

    try {
      await firstValueFrom(
        this.httpService.genericPost('push/unsubscribe', { endpoint: this.currentSub.endpoint })
      );
      await this.currentSub.unsubscribe();
      this.currentSub = undefined;
      this.updateStatus({ subscribed: false, error: null });
    } catch (err: any) {
      this.updateStatus({ error: err?.message || 'Errore unsubscribe' });
    }
  }

  private updateStatus(partial: Partial<PushStatus>): void {
    this.zone.run(() => {
      this.statusSubject.next({ ...this.statusSubject.value, ...partial });
    });
  }

  private urlBase64ToUint8Array(base64: string): Uint8Array {
    const padding = '='.repeat((4 - (base64.length % 4)) % 4);
    const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64);
    return Uint8Array.from([...raw].map(ch => ch.charCodeAt(0)));
  }

  private arrayBufferToBase64(buffer: ArrayBuffer | null): string {
    if (!buffer) return '';
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}
