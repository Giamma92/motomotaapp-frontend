import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { BehaviorSubject, Subscription, filter } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class UpdateService implements OnDestroy {
  private updateAvailableSubject = new BehaviorSubject<boolean>(false);
  updateAvailable$ = this.updateAvailableSubject.asObservable();

  private sub = new Subscription();
  private startupTimer?: ReturnType<typeof setTimeout>;
  private periodicTimer?: ReturnType<typeof setInterval>;
  private lastCheckAt = 0;

  private readonly onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.checkForUpdate();
    }
  };
  private readonly onFocus = () => {
    this.checkForUpdate();
  };

  constructor(
    private swUpdate: SwUpdate,
    private ngZone: NgZone
  ) {
    if (this.swUpdate.isEnabled) {
      // Ascolta le nuove versioni pronte per l'attivazione
      this.sub.add(
        this.swUpdate.versionUpdates
          .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
          .subscribe(evt => {
            console.log('[UpdateService] Nuova versione pronta:', evt.latestVersion.hash);
            this.ngZone.run(() => {
              this.updateAvailableSubject.next(true);
            });
          })
      );

      // Recovery automatico se la cache SW diventa corrotta
      this.sub.add(
        this.swUpdate.unrecoverable.subscribe(evt => {
          console.error('[UpdateService] Cache SW non recuperabile, ricarico:', evt.reason);
          document.location.reload();
        })
      );

      // Esegui controlli periodici e listener fuori da NgZone per non bloccare la stabilità dell'app
      this.ngZone.runOutsideAngular(() => {
        this.startupTimer = setTimeout(() => this.checkForUpdate(), 4000);
        this.periodicTimer = setInterval(() => this.checkForUpdate(), 15 * 60 * 1000);

        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', this.onVisibilityChange);
        }
        if (typeof window !== 'undefined') {
          window.addEventListener('focus', this.onFocus);
        }
      });
    }
  }

  checkForUpdate(): void {
    if (!this.swUpdate.isEnabled) return;
    const now = Date.now();
    if (now - this.lastCheckAt < 30_000) return;
    this.lastCheckAt = now;

    this.swUpdate.checkForUpdate().then(hasUpdate => {
      if (hasUpdate) {
        console.log('[UpdateService] Trovato nuovo aggiornamento sul server, download in corso...');
      }
    }).catch(err => {
      console.warn('[UpdateService] Controllo aggiornamenti fallito:', err);
    });
  }

  reloadApp() {
    this.updateAvailableSubject.next(false);
    this.swUpdate.activateUpdate()
      .catch(err => console.warn('[UpdateService] activateUpdate fallito:', err))
      .then(() => document.location.reload());
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    if (this.startupTimer) clearTimeout(this.startupTimer);
    if (this.periodicTimer) clearInterval(this.periodicTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', this.onFocus);
    }
  }
}
