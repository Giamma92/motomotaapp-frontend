import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class HapticService {
  private iosLabel?: HTMLElement;
  private isIosTouch = false;

  constructor() {
    this.isIosTouch = this.detectIosTouch();
    if (this.isIosTouch) {
      this.initIosHaptic();
    }
  }

  private detectIosTouch(): boolean {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  /**
   * Inietta un interruttore nativo visivamente nascosto (senza display:none,
   * che disabilita il motore Taptic su WebKit).
   * Su iOS 17.4+ e iOS 18+, simulare un click sulla label di un
   * <input type="checkbox" switch> attiva direttamente il motore Taptic di iOS.
   */
  private initIosHaptic(): void {
    if (typeof document === 'undefined') return;

    try {
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.top = '-9999px';
      container.style.left = '-9999px';
      container.style.width = '1px';
      container.style.height = '1px';
      container.style.overflow = 'hidden';
      container.style.opacity = '0';
      container.style.pointerEvents = 'none';
      container.setAttribute('aria-hidden', 'true');
      container.innerHTML = `
        <input type="checkbox" switch id="ios-haptic-trigger" tabindex="-1">
        <label for="ios-haptic-trigger" id="ios-haptic-label">haptic</label>
      `;
      document.body.appendChild(container);
      this.iosLabel = document.getElementById('ios-haptic-label') || undefined;
    } catch {
      // Ignora se eseguito prima del mount del DOM
    }
  }

  private triggerIosTaptic(): void {
    if (!this.isIosTouch || !this.iosLabel) return;
    try {
      this.iosLabel.click();
    } catch {}
  }

  /**
   * Vibrazione leggera (tap voci navbar, pulsanti, cambi tab)
   */
  light(): void {
    this.vibrate(10);
    this.triggerIosTaptic();
  }

  /**
   * Vibrazione media (apertura modali, salvataggi)
   */
  medium(): void {
    this.vibrate(22);
    this.triggerIosTaptic();
  }

  /**
   * Vibrazione di successo (scommessa confermata, login riuscito)
   */
  success(): void {
    this.vibrate([15, 45, 20]);
    this.triggerIosTaptic();
    if (this.isIosTouch) {
      setTimeout(() => this.triggerIosTaptic(), 50);
    }
  }

  /**
   * Vibrazione di attenzione o errore
   */
  warning(): void {
    this.vibrate([25, 40, 25]);
    this.triggerIosTaptic();
  }

  /**
   * Vibrazione di errore
   */
  error(): void {
    this.warning();
  }

  /**
   * Feedback aptico "tiro di corda" / cricchetto di avviamento a strappo MotoGP.
   */
  ropePullTick(tensionStep: number): void {
    const duration = Math.min(18, 6 + tensionStep * 2);
    this.vibrate(duration);
    this.triggerIosTaptic();
  }

  /**
   * Scatto a strappo quando la corda viene tesa oltre la soglia e innesca l'avviamento.
   */
  ropeSnap(): void {
    this.vibrate([16, 25, 20]);
    this.triggerIosTaptic();
    if (this.isIosTouch) {
      setTimeout(() => this.triggerIosTaptic(), 35);
    }
  }

  private vibrate(pattern: number | number[]): void {
    try {
      if (typeof window === 'undefined' || !('navigator' in window) || typeof navigator.vibrate !== 'function') {
        return;
      }
      // Avoid Chrome intervention error before first user gesture
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) {
        return;
      }
      navigator.vibrate(pattern);
    } catch {}
  }
}
