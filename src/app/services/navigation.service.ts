import { Injectable, inject } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';

@Injectable({
  providedIn: 'root'
})
export class NavigationService {
  private history: string[] = [];
  private navigatingBack = false;
  private router = inject(Router);
  private location = inject(Location);

  constructor() {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        if (this.navigatingBack) {
          this.navigatingBack = false;
          return;
        }
        const url = event.urlAfterRedirects;
        if (this.history[this.history.length - 1] !== url) {
          this.history.push(url);
          if (this.history.length > 30) {
            this.history.shift();
          }
        }
      }
    });
  }

  /**
   * Navigate back to the previous screen in history, or fallback if history is empty.
   */
  back(fallbackUrl: string = '/'): void {
    this.history.pop();
    if (this.history.length > 0) {
      this.navigatingBack = true;
      this.location.back();
    } else {
      this.router.navigateByUrl(fallbackUrl);
    }
  }
}
