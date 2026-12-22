import { Component, EventEmitter, Input, Output, OnInit, OnChanges, OnDestroy, SimpleChanges, DestroyRef, HostListener, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService, UserInfo } from '../../services/auth.service';
import { ThemeService } from '../../services/theme.service';
import { HapticService } from '../../services/haptic.service';
import { DashboardService, CalendarRace } from '../../services/dashboard.service';
import { ChampionshipService, ChampionshipConfig } from '../../services/championship.service';
import { RaceScheduleService } from '../../services/race-schedule.service';
import { InAppNotificationService, InAppNotification } from '../../services/in-app-notification.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-more-sheet',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, TranslatePipe],
  styleUrl: './more-sheet.component.scss',
  template: `
    @if (isOpen) {
      <!-- Backdrop sfocato -->
      <div
        class="sheet-backdrop fixed inset-0 z-[1100] bg-black/60 backdrop-blur-xs transition-opacity duration-200"
        (click)="onClose()"
        aria-hidden="true">
      </div>

      <!-- Container: mobile in basso (bottom-sheet), desktop centrato (modal dialog) -->
      <div class="fixed inset-0 z-[1110] pointer-events-none flex flex-col justify-end md:justify-center md:items-center p-0 md:p-6">
        <div
          class="sheet-modal pointer-events-auto w-full max-w-lg md:max-w-md rounded-t-[32px] md:rounded-[32px] p-5 pb-[max(2rem,env(safe-area-inset-bottom,2rem))] md:p-6 md:pb-6 max-h-[88vh] md:max-h-[84vh] overflow-y-auto font-sans select-none"
        [style.transform]="dragTranslateY > 0 ? 'translateY(' + dragTranslateY + 'px)' : ''"
        [style.transition]="isDragging ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)'"
        (touchstart)="onTouchStart($event)"
        (touchmove)="onTouchMove($event)"
        (touchend)="onTouchEnd($event)"
        (touchcancel)="onTouchCancel()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="'more.title' | t">

        <!-- Maniglia per trascinamento / swipe (visibile solo su mobile) -->
        <div
          class="w-12 h-1.5 rounded-full mx-auto mb-4 cursor-pointer transition-colors md:hidden"
          [ngClass]="theme.mode() === 'light' ? 'bg-zinc-300 hover:bg-zinc-400' : 'bg-zinc-700 hover:bg-zinc-600'"
          (click)="onClose()">
        </div>

        <!-- Header Profilo Utente -->
        <div
          class="flex items-center justify-between mb-4 pb-3 border-b"
          [ngClass]="theme.mode() === 'light' ? 'border-black/[0.06]' : 'border-white/5'">
          <a
            routerLink="/profile"
            (click)="onNavigate()"
            class="flex items-center gap-3 min-w-0 no-underline cursor-pointer group">
            <!-- Avatar con Iniziale / Foto -->
            <div class="relative w-11 h-11 flex-shrink-0">
              <div class="w-11 h-11 rounded-2xl bg-zinc-800 border-2 border-red-500/40 flex items-center justify-center text-white font-black text-base shadow-md shadow-red-600/20 overflow-hidden group-hover:scale-105 transition-transform">
                <img *ngIf="userInfo?.profile_image"
                     [src]="userInfo?.profile_image"
                     alt="Profile"
                     class="w-full h-full object-cover"
                     (error)="$any($event.target).onerror = null; $any($event.target).src = '/assets/images/manager-placeholder.svg'">
                <img *ngIf="!userInfo?.profile_image"
                     src="/assets/images/manager-placeholder.svg"
                     alt="Profile"
                     class="w-full h-full object-cover">
              </div>
            </div>
            <div class="truncate">
              <h2 class="text-base font-black tracking-tight m-0 leading-tight truncate group-hover:text-red-500 transition-colors"
                  [class.text-white]="theme.mode() === 'dark'" [class.text-zinc-900]="theme.mode() === 'light'">
                {{ userDisplayName }}
              </h2>
              <div class="flex items-center gap-2 mt-0.5">
                <span class="text-[10px] font-extrabold uppercase tracking-wider text-red-500">
                  {{ isAdmin ? 'Admin & Fanta-Manager' : 'Fanta-Manager' }}
                </span>
                <span class="text-[10px] text-zinc-400">• MotoGP {{ champConfig?.championship_id?.year || currentYear }}</span>
              </div>
            </div>
          </a>

          <button
            type="button"
            (click)="onClose()"
            class="sheet-close-btn flex-shrink-0"
            [attr.aria-label]="'more.close' | t">
            <i class="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>

        <!-- Centro Notifiche Dedicato -->
        <div
          class="sheet-session-card cursor-pointer group mb-2.5"
          (click)="toggleNotifications()"
          role="button"
          tabindex="0">
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              class="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
              [ngClass]="unreadCount > 0 ? 'bg-red-500/20 text-red-500' : 'bg-zinc-800 text-zinc-400'">
              <i class="fa-solid fa-bell text-xs" [class.animate-bounce]="unreadCount > 0"></i>
            </div>
            <div class="min-w-0">
              <div class="font-bold text-[11px] leading-tight flex items-center gap-1.5">
                <span>Centro Notifiche</span>
                <span *ngIf="unreadCount > 0" class="text-red-500 text-[10px] font-black">
                  • {{ unreadCount }} {{ unreadCount === 1 ? 'nuova' : 'nuove' }}
                </span>
              </div>
              <div class="text-[10px] text-zinc-400 truncate">
                {{ unreadCount > 0 ? 'Tocca per aprire e leggere' : 'Tutte le notifiche lette' }}
              </div>
            </div>
          </div>
          <span class="sheet-renew-btn"
                [ngClass]="theme.mode() === 'light' ? 'border-black/15 bg-zinc-200/80 text-zinc-900' : 'border-white/15 bg-white/10 text-inherit'">
            {{ showingNotifications ? 'Chiudi' : 'Apri' }}
          </span>
        </div>

        @if (showingNotifications) {
          <!-- Notifications Subview -->
          <div class="mb-4 p-3 rounded-2xl border"
               [ngClass]="theme.mode() === 'light' ? 'bg-zinc-50 border-black/5' : 'bg-zinc-950/60 border-white/5'">
            <div class="flex items-center justify-between mb-2 pb-2 border-b"
                 [ngClass]="theme.mode() === 'light' ? 'border-black/5' : 'border-white/5'">
              <span class="text-[10px] font-black uppercase tracking-wider text-red-500">
                Ultime Notifiche
              </span>
              <button
                type="button"
                *ngIf="unreadCount > 0"
                (click)="markAllNotificationsRead()"
                class="text-[10px] font-bold uppercase tracking-wider text-red-400 hover:text-red-300 bg-transparent border-0 cursor-pointer">
                Segna tutte lette
              </button>
            </div>

            <div class="space-y-2 max-h-[45vh] overflow-y-auto">
              @if (notifications.length === 0) {
                <div class="py-6 text-center text-zinc-500 text-xs">
                  <i class="fa-solid fa-bell-slash text-xl mb-1.5 opacity-50 block"></i>
                  Nessuna notifica
                </div>
              } @else {
                @for (notif of notifications.slice(0, 15); track notif.id) {
                  <div
                    class="p-2 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5"
                    [ngClass]="[
                      notif.is_read ? 'border-transparent opacity-70 hover:opacity-100' : 'bg-red-500/10 border-red-500/20',
                      theme.mode() === 'light' && !notif.is_read ? 'bg-red-50 border-red-200' : ''
                    ]"
                    (click)="openNotification(notif)">
                    <div class="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 text-[11px]"
                         [ngClass]="notif.is_read ? 'bg-zinc-800 text-zinc-400' : 'bg-red-600 text-white'">
                      <i class="fa-solid" [ngClass]="getNotificationIcon(notif.category)"></i>
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-bold leading-tight" [class.text-white]="theme.mode() === 'dark'" [class.text-zinc-900]="theme.mode() === 'light'">
                        {{ notif.title }}
                      </div>
                      <div class="text-[10.5px] text-zinc-400 mt-0.5 line-clamp-2" *ngIf="notif.body">
                        {{ notif.body }}
                      </div>
                      <div class="text-[9px] text-zinc-500 mt-1">
                        {{ formatNotifTime(notif.created_at) }}
                      </div>
                    </div>
                    <div class="w-1.5 h-1.5 rounded-full bg-red-600 mt-1.5 flex-shrink-0" *ngIf="!notif.is_read"></div>
                  </div>
                }
              }
            </div>
          </div>
        }

        <!-- Timer Scadenza Sessione con tasto Rinnova -->
        <div class="sheet-session-card">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center flex-shrink-0">
              <i class="fa-solid fa-clock-rotate-left text-xs"></i>
            </div>
            <div class="min-w-0">
              <div class="font-bold text-[11px] leading-tight flex items-center gap-1.5">
                <span>{{ 'more.session.active' | t }}</span>
                <span *ngIf="sessionRenewSuccess" class="text-emerald-500 text-[10px] font-black">{{ 'more.session.renewed' | t }}</span>
              </div>
              <div class="text-[10px] text-zinc-400">
                {{ 'more.session.expiresIn' | t }} <strong class="font-mono text-amber-400 font-bold">{{ sessionRemainingText }}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            (click)="onRenewSession()"
            [disabled]="sessionRenewing"
            class="sheet-renew-btn">
            {{ sessionRenewing ? ('more.session.renewing' | t) : ('more.session.renew' | t) }}
          </button>
        </div>

        <!-- ──────────────────────────────────────────────
             SEZIONE 1: SCORCIATOIE RAPIDE GP
             Pulsanti per Schieramento, Sprint Bet, Race Bet
             Attivi solo se rientrano nella finestra oraria!
        ────────────────────────────────────────────── -->
        <div class="mb-4">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5"
                  [ngClass]="theme.mode() === 'light' ? 'text-zinc-600' : 'text-zinc-400'">
              <i class="fa-solid fa-bolt text-red-500"></i> {{ 'more.shortcuts.title' | t }}
            </span>
            <span *ngIf="nextRace" class="text-[10px] font-bold text-zinc-500 truncate max-w-[190px]">
              Round {{ nextRace.race_order }} • {{ nextRace.race_id.name }}
            </span>
          </div>

          <!-- Banner di stato sessione aperta se almeno una è attiva -->
          @if (canAnyShortcut && nextRace) {
            <div class="sheet-open-banner">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span class="text-[11px] font-bold">{{ 'more.shortcuts.windowOpen' | t }}</span>
              </div>
              <span class="text-[10px] font-semibold opacity-85">{{ 'more.shortcuts.tapToSubmit' | t }}</span>
            </div>
          }

          <!-- Griglia 3 Scorciatoie GP: Schieramento, Sprint Bet, Race Bet -->
          <div class="grid grid-cols-3 gap-2">

            <!-- 1. Scorciatoia Schieramento Qualifiche -->
            @if (canLineup && nextRace) {
              <a
                [routerLink]="['/lineups', nextRace.id]"
                (click)="onNavigate()"
                class="sheet-shortcut-card is-open">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl bg-red-600 text-white flex items-center justify-center text-xs shadow-sm shadow-red-600/40">
                    <i class="fa-solid fa-list-check"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md border text-[8.5px] font-black uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light'
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'">
                    {{ 'more.shortcuts.open' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-black leading-tight"
                       [class.text-white]="theme.mode() === 'dark'" [class.text-zinc-900]="theme.mode() === 'light'">
                    {{ 'more.shortcuts.lineup' | t }}
                  </div>
                  <div class="text-[9.5px] mt-0.5 font-medium"
                       [class.text-zinc-400]="theme.mode() === 'dark'" [class.text-red-700]="theme.mode() === 'light'">
                    {{ 'more.shortcuts.sendRiders' | t }}
                  </div>
                </div>
              </a>
            } @else {
              <div class="sheet-shortcut-card disabled">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl flex items-center justify-center text-xs"
                       [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-500' : 'bg-zinc-800 text-zinc-500'">
                    <i class="fa-solid fa-list-check"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md text-[8.5px] font-bold uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-600' : 'bg-zinc-800 text-zinc-500'">
                    {{ 'more.shortcuts.closed' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-bold leading-tight" [class.text-zinc-300]="theme.mode() === 'dark'" [class.text-zinc-700]="theme.mode() === 'light'">{{ 'more.shortcuts.lineup' | t }}</div>
                  <div class="text-[9.5px] text-zinc-500 mt-0.5">{{ 'more.shortcuts.opensThursday' | t }}</div>
                </div>
              </div>
            }

            <!-- 2. Scorciatoia Scommessa Sprint -->
            @if (canSprint && nextRace) {
              <a
                [routerLink]="['/sprint-bet', nextRace.id]"
                (click)="onNavigate()"
                class="sheet-shortcut-card is-open">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center text-xs shadow-sm shadow-amber-500/40">
                    <i class="fa-solid fa-bolt"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md border text-[8.5px] font-black uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light'
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'">
                    {{ 'more.shortcuts.open' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-black leading-tight"
                       [class.text-white]="theme.mode() === 'dark'" [class.text-zinc-900]="theme.mode() === 'light'">
                    Sprint Bet
                  </div>
                  <div class="text-[9.5px] mt-0.5 font-medium"
                       [class.text-zinc-400]="theme.mode() === 'dark'" [class.text-amber-800]="theme.mode() === 'light'">
                    {{ 'more.shortcuts.prediction' | t }}
                  </div>
                </div>
              </a>
            } @else {
              <div class="sheet-shortcut-card disabled">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl flex items-center justify-center text-xs"
                       [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-500' : 'bg-zinc-800 text-zinc-500'">
                    <i class="fa-solid fa-bolt"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md text-[8.5px] font-bold uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-600' : 'bg-zinc-800 text-zinc-500'">
                    {{ 'more.shortcuts.closed' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-bold leading-tight" [class.text-zinc-300]="theme.mode() === 'dark'" [class.text-zinc-700]="theme.mode() === 'light'">Sprint Bet</div>
                  <div class="text-[9.5px] text-zinc-500 mt-0.5">{{ 'more.shortcuts.opensSaturday' | t }}</div>
                </div>
              </div>
            }

            <!-- 3. Scorciatoia Scommessa Gara -->
            @if (canRace && nextRace) {
              <a
                [routerLink]="['/race-bet', nextRace.id]"
                (click)="onNavigate()"
                class="sheet-shortcut-card is-open">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl bg-purple-600 text-white flex items-center justify-center text-xs shadow-sm shadow-purple-600/40">
                    <i class="fa-solid fa-trophy"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md border text-[8.5px] font-black uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light'
                          ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'">
                    {{ 'more.shortcuts.open' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-black leading-tight"
                       [class.text-white]="theme.mode() === 'dark'" [class.text-zinc-900]="theme.mode() === 'light'">
                    Race Bet
                  </div>
                  <div class="text-[9.5px] mt-0.5 font-medium"
                       [class.text-zinc-400]="theme.mode() === 'dark'" [class.text-purple-800]="theme.mode() === 'light'">
                    {{ 'more.shortcuts.prediction' | t }}
                  </div>
                </div>
              </a>
            } @else {
              <div class="sheet-shortcut-card disabled">
                <div class="flex items-center justify-between">
                  <div class="w-7 h-7 rounded-xl flex items-center justify-center text-xs"
                       [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-500' : 'bg-zinc-800 text-zinc-500'">
                    <i class="fa-solid fa-trophy"></i>
                  </div>
                  <span class="py-0.5 px-1.5 rounded-md text-[8.5px] font-bold uppercase tracking-tight"
                        [ngClass]="theme.mode() === 'light' ? 'bg-zinc-200 text-zinc-600' : 'bg-zinc-800 text-zinc-500'">
                    {{ 'more.shortcuts.closed' | t }}
                  </span>
                </div>
                <div>
                  <div class="text-xs font-bold leading-tight" [class.text-zinc-300]="theme.mode() === 'dark'" [class.text-zinc-700]="theme.mode() === 'light'">Race Bet</div>
                  <div class="text-[9.5px] text-zinc-500 mt-0.5">{{ 'more.shortcuts.opensSaturday' | t }}</div>
                </div>
              </div>
            }
          </div>

          <!-- Scorciatoia Rapida Scheda GP & Orari Weekend -->
          <a
            *ngIf="nextRace"
            [routerLink]="['/race-detail', nextRace.id]"
            (click)="onNavigate()"
            class="sheet-racehub-btn">
            <div class="flex items-center gap-2">
              <i class="fa-regular fa-calendar-days text-red-500"></i>
              <span>{{ 'more.shortcuts.viewRaceHub' | t }}</span>
            </div>
            <i class="fa-solid fa-arrow-right text-[10px] opacity-70"></i>
          </a>
        </div>

        <!-- ──────────────────────────────────────────────
             SEZIONE 2: NAVIGAZIONE & PREFERENZE
        ────────────────────────────────────────────── -->
        <div class="mb-4">
          <span class="text-[10px] font-black uppercase tracking-wider block mb-2"
                [ngClass]="theme.mode() === 'light' ? 'text-zinc-600' : 'text-zinc-400'">
            {{ 'more.nav.appAndAccount' | t }}
          </span>

          <div class="grid grid-cols-2 gap-2.5">
            <!-- Trophy History (Hall of Fame) -->
            <a
              routerLink="/trophies"
              routerLinkActive="ring-2 ring-amber-500/50"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center text-sm">
                <i class="fa-solid fa-trophy"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">Trophy History</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">Albo d'oro & Coppe</div>
              </div>
            </a>

            <!-- Achievements & Palmarès -->
            <a
              routerLink="/achievements"
              routerLinkActive="ring-2 ring-amber-500/50"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center text-sm">
                <i class="fa-solid fa-medal"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">Achievements</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">Bacheca & Statistiche</div>
              </div>
            </a>

            <!-- Profilo Utente -->
            <a
              routerLink="/profile"
              routerLinkActive="ring-2 ring-red-500/50"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center text-sm">
                <i class="fa-solid fa-user"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">{{ 'more.nav.profile' | t }}</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.nav.profileDesc' | t }}</div>
              </div>
            </a>

            <!-- Impostazioni -->
            <a
              routerLink="/settings"
              routerLinkActive="ring-2 ring-red-500/50"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center text-sm">
                <i class="fa-solid fa-gear"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">{{ 'more.nav.settings' | t }}</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.nav.settingsDesc' | t }}</div>
              </div>
            </a>

            <!-- Scomposizione Punteggi & Classifica Gare -->
            <a
              routerLink="/standings-breakdown"
              [queryParams]="{ tab: 'breakdown' }"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center text-sm">
                <i class="fa-solid fa-chart-line"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">{{ 'more.nav.breakdown' | t }}</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.nav.breakdownDesc' | t }}</div>
              </div>
            </a>

            <!-- Risultati MotoGP Reale -->
            <a
              routerLink="/motogp-results"
              routerLinkActive="ring-2 ring-red-500/50"
              (click)="onNavigate()"
              class="sheet-nav-tile group">
              <div class="w-8 h-8 rounded-xl bg-red-500/15 text-red-500 flex items-center justify-center text-sm">
                <i class="fa-solid fa-flag-checkered"></i>
              </div>
              <div>
                <div class="text-[13px] font-black leading-tight">{{ 'more.nav.motogp' | t }}</div>
                <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.nav.motogpDesc' | t }}</div>
              </div>
            </a>

            <!-- Toggle Tema (Chiaro / Scuro) -->
            <button
              type="button"
              (click)="onToggleTheme()"
              class="sheet-nav-tile full-width group text-left">
              <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-xl flex items-center justify-center text-sm"
                  [ngClass]="theme.mode() === 'light' ? 'bg-amber-500/15 text-amber-500' : 'bg-indigo-500/15 text-indigo-400'">
                  <i class="fa-solid" [class.fa-sun]="theme.mode() === 'light'" [class.fa-moon]="theme.mode() === 'dark'"></i>
                </div>
                <div>
                  <div class="text-[13px] font-black leading-tight">
                    {{ 'more.nav.theme' | t }} {{ theme.mode() === 'light' ? ('more.nav.themeLight' | t) : ('more.nav.themeDark' | t) }}
                  </div>
                  <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.nav.themeDesc' | t }}</div>
                </div>
              </div>
            </button>
          </div>
        </div>

        <!-- ──────────────────────────────────────────────
             SEZIONE 3: AMMINISTRAZIONE (ADMIN ONLY)
        ────────────────────────────────────────────── -->
        @if (isAdmin) {
          <div class="mb-4">
            <span class="text-[10px] font-black uppercase tracking-wider text-purple-400 block mb-2">
              {{ 'more.admin.title' | t }}
            </span>

            <div class="grid grid-cols-2 gap-2.5">
              <!-- Pannello Admin -->
              <a
                routerLink="/admin"
                routerLinkActive="ring-2 ring-purple-500/50"
                (click)="onNavigate()"
                class="sheet-nav-tile group">
                <div class="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-sm">
                  <i class="fa-solid fa-shield-halved"></i>
                </div>
                <div>
                  <div class="text-[13px] font-black leading-tight">{{ 'more.admin.panel' | t }}</div>
                  <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.admin.panelDesc' | t }}</div>
                </div>
              </a>

              <!-- Traduzioni -->
              <a
                routerLink="/translation"
                routerLinkActive="ring-2 ring-purple-500/50"
                (click)="onNavigate()"
                class="sheet-nav-tile group">
                <div class="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-sm">
                  <i class="fa-solid fa-language"></i>
                </div>
                <div>
                  <div class="text-[13px] font-black leading-tight">{{ 'more.admin.translations' | t }}</div>
                  <div class="text-[10.5px] opacity-60 mt-0.5">{{ 'more.admin.translationsDesc' | t }}</div>
                </div>
              </a>
            </div>
          </div>
        }

        <!-- ──────────────────────────────────────────────
             SEZIONE 4: DISCONNESSIONE
        ────────────────────────────────────────────── -->
        <button
          type="button"
          (click)="onLogout()"
          class="sheet-logout-btn">
          <i class="fa-solid fa-right-from-bracket"></i>
          <span>{{ 'more.logout' | t }}</span>
        </button>
        </div>
      </div>
    }
  `
})
export class MoreSheetComponent implements OnInit, OnChanges, OnDestroy {
  ngOnDestroy(): void {
    if (this.sessionTimerInterval) clearInterval(this.sessionTimerInterval);
    this.unreadSub?.unsubscribe();
    this.notifSub?.unsubscribe();
  }
  isDragging = false;
  dragTranslateY = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private canDragDown = false;

  sessionRemainingText = '';
  sessionRenewing = false;
  sessionRenewSuccess = false;
  private sessionTimerInterval: any = null;

  showingNotifications = false;
  unreadCount = 0;
  notifications: InAppNotification[] = [];
  private unreadSub?: Subscription;
  private notifSub?: Subscription;

  onTouchStart(e: TouchEvent): void {
    const sheetEl = e.currentTarget as HTMLElement;
    if (!sheetEl || sheetEl.scrollTop <= 2) {
      this.canDragDown = true;
      this.touchStartY = e.touches[0].clientY;
      this.touchStartTime = Date.now();
      this.isDragging = true;
    } else {
      this.canDragDown = false;
    }
  }

  onTouchMove(e: TouchEvent): void {
    if (!this.canDragDown) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - this.touchStartY;
    if (deltaY > 0) {
      this.dragTranslateY = deltaY;
    } else {
      this.dragTranslateY = 0;
    }
  }

  onTouchEnd(e: TouchEvent): void {
    if (!this.canDragDown) return;
    const duration = Date.now() - this.touchStartTime;
    const velocity = this.dragTranslateY / Math.max(duration, 1);

    if (this.dragTranslateY > 80 || (velocity > 0.4 && this.dragTranslateY > 30)) {
      this.onClose();
    }
    this.isDragging = false;
    this.dragTranslateY = 0;
    this.canDragDown = false;
  }

  onTouchCancel(): void {
    this.isDragging = false;
    this.dragTranslateY = 0;
    this.canDragDown = false;
  }

  private startSessionTimer(): void {
    this.updateSessionTimer();
    if (this.sessionTimerInterval) clearInterval(this.sessionTimerInterval);
    this.sessionTimerInterval = setInterval(() => this.updateSessionTimer(), 1000);
  }

  private updateSessionTimer(): void {
    const sec = this.authService.getRemainingSessionSeconds();
    this.sessionRemainingText = this.authService.formatRemainingTime(sec);
  }

  onRenewSession(): void {
    this.sessionRenewing = true;
    this.haptic.light();
    this.authService.refreshToken().subscribe({
      next: () => {
        this.sessionRenewing = false;
        this.sessionRenewSuccess = true;
        this.updateSessionTimer();
        setTimeout(() => this.sessionRenewSuccess = false, 3000);
      },
      error: () => {
        this.sessionRenewing = false;
      }
    });
  }

  @Input() isOpen = false;
  @Output() close = new EventEmitter<void>();

  private authService = inject(AuthService);
  private router = inject(Router);
  public theme = inject(ThemeService);
  private haptic = inject(HapticService);
  private dashboardService = inject(DashboardService);
  private championshipService = inject(ChampionshipService);
  private raceScheduleService = inject(RaceScheduleService);
  private notificationService = inject(InAppNotificationService);

  userInfo?: UserInfo;
  champId = 0;
  champConfig?: ChampionshipConfig;
  nextRace?: CalendarRace;

  canLineup = false;
  canSprint = false;
  canRace = false;
  private destroyRef = inject(DestroyRef);
  readonly currentYear = new Date().getFullYear();
  loadingRace = false;

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.onClose();
    }
  }

  ngOnInit(): void {
    this.startSessionTimer();
    this.unreadSub = this.notificationService.unreadCount$.subscribe(c => this.unreadCount = c);
    this.notifSub = this.notificationService.notifications$.subscribe(n => this.notifications = n);
    this.authService.getUserInfo().subscribe({
      next: (info) => { this.userInfo = info; },
      error: () => {}
    });

    this.championshipService.getChampIdObs().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id > 0 && id !== this.champId) {
        this.champId = id;
        this.champConfig = undefined;
        this.refreshNextRace();
      }
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen']?.currentValue === true) {
      this.refreshNextRace();
    } else if (changes['isOpen']?.currentValue === false) {
      this.showingNotifications = false;
    }
  }

  private refreshNextRace(): void {
    if (!this.champId) return;
    this.loadingRace = true;
    this.dashboardService.getNextRace(this.champId).subscribe({
      next: (race) => {
        this.nextRace = race;
        this.loadingRace = false;
        this.checkWindows();
      },
      error: () => {
        this.nextRace = undefined;
        this.loadingRace = false;
        this.canLineup = false;
        this.canSprint = false;
        this.canRace = false;
      }
    });

    if (!this.champConfig) {
      this.championshipService.getChampionshipConfig(this.champId).subscribe({
        next: (cfg) => {
          this.champConfig = cfg;
          this.checkWindows();
        }
      });
    }
  }

  private checkWindows(): void {
    if (!this.nextRace || this.nextRace.cancelled) {
      this.canLineup = false;
      this.canSprint = false;
      this.canRace = false;
      return;
    }
    const tz = this.champConfig?.timezone;
    this.canLineup = this.raceScheduleService.canShowLineups(this.nextRace, tz);
    this.canSprint = this.raceScheduleService.canShowSprintBet(this.nextRace, tz);
    this.canRace = this.raceScheduleService.canShowRaceBet(this.nextRace, tz);
  }

  get canAnyShortcut(): boolean {
    return this.canLineup || this.canSprint || this.canRace;
  }

  get userDisplayName(): string {
    if (this.userInfo?.alias) {
      return this.userInfo.alias;
    }
    if (this.userInfo?.first_name) {
      return `${this.userInfo.first_name} ${this.userInfo.last_name || ''}`.trim();
    }
    return this.authService.getUserId() || 'Fanta-Manager';
  }

  get userInitial(): string {
    const name = this.userDisplayName;
    return name.charAt(0).toUpperCase() || 'M';
  }

  get username(): string | null {
    return this.authService.getUserId();
  }

  get isAdmin(): boolean {
    return this.authService.isCurrentUserAdmin();
  }

  toggleNotifications(): void {
    this.haptic.light();
    this.showingNotifications = !this.showingNotifications;
  }

  markAllNotificationsRead(): void {
    this.haptic.success();
    this.notificationService.markAllAsRead().subscribe(() => {
      this.notificationService.pollNow();
    });
  }

  openNotification(notif: InAppNotification): void {
    this.haptic.light();
    if (!notif.is_read) {
      this.notificationService.markAsRead(notif.id).subscribe();
    }
    this.onClose();
    if (notif.link) {
      this.router.navigateByUrl(notif.link);
    }
  }

  getNotificationIcon(category: string): string {
    switch (category) {
      case 'lineup': return 'fa-flag-checkered';
      case 'score_update': return 'fa-chart-line';
      case 'standing_change': return 'fa-ranking-star';
      case 'race_cancelled': return 'fa-ban';
      default: return 'fa-circle-info';
    }
  }

  formatNotifTime(dateStr: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Adesso';
    if (diffMin < 60) return `${diffMin}m fa`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h fa`;
    const diffD = Math.floor(diffH / 24);
    if (diffD < 7) return `${diffD}g fa`;
    return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  }

  onClose(): void {
    this.haptic.light();
    this.showingNotifications = false;
    this.close.emit();
  }

  onNavigate(): void {
    this.haptic.light();
    this.close.emit();
  }

  onToggleTheme(): void {
    this.haptic.medium();
    this.theme.toggle();
  }

  onLogout(): void {
    this.haptic.warning();
    this.close.emit();
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
