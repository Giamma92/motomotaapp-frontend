import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of, from, tap, shareReplay, catchError, throwError, switchMap } from 'rxjs';
import { jwtDecode, JwtPayload } from 'jwt-decode';
import { environment } from '../../environments/environment';
import { sha256Hex } from '../utils/hash.util';

export interface LoginResponse {
  token: string;
  language?: string | null;
  championship_id?: number | null;
}

export interface UserInfo {
  id: string,
  profile_id: string,
  profile_image: string,
  email: string,
  last_access: string,
  first_name: string,
  last_name: string,
  pwd_reset?: number,
  alias?: string
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl;
  private cachedUserInfo: UserInfo | null = null;
  private userInfo$?: Observable<UserInfo>;
  readonly tokenSignal = signal<string | null>(typeof window !== 'undefined' ? localStorage.getItem('token') : null);

  constructor(private http: HttpClient) {}

  login(username: string, password: string): Observable<LoginResponse> {
    return from(sha256Hex(password)).pipe(
      switchMap(hashedPassword =>
        this.http.post<LoginResponse>(`${this.apiUrl}/login`, { username, password: hashedPassword })
      )
    );
  }

  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) return false;
    try {
      const decoded = jwtDecode<JwtPayload>(token);
      return typeof decoded?.exp === 'number' && decoded.exp * 1000 > Date.now();
    } catch {
      return false;
    }
  }

  // Store/retrieve the token and check authentication state.
  setToken(token: string): void {
    localStorage.setItem('token', token);
    this.cachedUserInfo = null;
    this.userInfo$ = undefined;
    this.tokenSignal.set(token);
  }

  getToken(): string | null {
    return this.tokenSignal() ?? (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
  }

  logout(): void {
    localStorage.removeItem('token');
    this.cachedUserInfo = null;
    this.userInfo$ = undefined;
    this.tokenSignal.set(null);
  }

  getUserInfo(forceRefresh = false): Observable<UserInfo> {
    if (!forceRefresh && this.cachedUserInfo) {
      return of(this.cachedUserInfo);
    }
    if (!forceRefresh && this.userInfo$) {
      return this.userInfo$;
    }
    this.userInfo$ = this.http.get<UserInfo>(`${this.apiUrl}/user-info`, { headers: this.getAuthHeader() }).pipe(
      tap(user => {
        this.cachedUserInfo = user;
      }),
      catchError(err => {
        this.userInfo$ = undefined;
        return throwError(() => err);
      }),
      shareReplay(1)
    );
    return this.userInfo$;
  }

  updateUserInfo(body: { first_name?: string; last_name?: string; profile_image?: string; alias?: string }): Observable<UserInfo> {
    return this.http.put<UserInfo>(`${this.apiUrl}/user-info`, body, { headers: this.getAuthHeader() }).pipe(
      tap(updated => {
        this.cachedUserInfo = updated;
      })
    );
  }

  getAuthHeader() {
    const token = this.getToken();
    if (!token) {
      return new HttpHeaders();
    }
    return new HttpHeaders({ 'Authorization': `Bearer ${token}` });
  }

  getUserId(): string | null {
    const token = this.getToken();
    if (!token) {
      return null;
    }
    try {
      const decoded = jwtDecode<any>(token);
      return decoded?.username;
    } catch (error) {
      console.error('Error decoding token:', error);
      return null;
    }
  }

  getUserRoles(): any[] | null {
    const token = this.getToken();
    if (!token) {
      return null;
    }
    try {
      const decoded = jwtDecode<any>(token);
      return decoded?.roles;
    } catch (error) {
      console.error('Error decoding token:', error);
      return null;
    }
  }

  isCurrentUserAdmin(): boolean {
    const roles = this.getUserRoles();
    return roles?.includes('Admin') || false;
  }

  requestPasswordReset(username?: string): Observable<any> {
    const token = this.getToken();
    const headers = token ? this.getAuthHeader() : undefined;
    return this.http.post(`${this.apiUrl}/request-password-reset`, { username }, { headers });
  }

  resetPassword(newPassword: string, currentPassword?: string): Observable<any> {
    const headers = this.getAuthHeader();
    const hashesPromise = currentPassword !== undefined
      ? Promise.all([sha256Hex(newPassword), sha256Hex(currentPassword)])
      : Promise.all([sha256Hex(newPassword), Promise.resolve(undefined)]);

    return from(hashesPromise).pipe(
      switchMap(([hashedNew, hashedCurrent]) => {
        const payload: { password: string; currentPassword?: string } = {
          password: hashedNew
        };
        if (hashedCurrent !== undefined) {
          payload.currentPassword = hashedCurrent;
        }
        return this.http.put(`${this.apiUrl}/user/password`, payload, { headers });
      })
    );
  }

  refreshToken(): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(`${this.apiUrl}/refresh-token`, {}, { headers: this.getAuthHeader() }).pipe(
      tap(res => {
        if (res?.token) {
          this.setToken(res.token);
        }
      })
    );
  }

  getTokenExpiration(): number | null {
    const token = this.getToken();
    if (!token) return null;
    try {
      const decoded = jwtDecode<any>(token);
      return decoded?.exp ? decoded.exp * 1000 : null;
    } catch {
      return null;
    }
  }

  getRemainingSessionSeconds(): number {
    const exp = this.getTokenExpiration();
    if (!exp) return 0;
    return Math.max(0, Math.floor((exp - Date.now()) / 1000));
  }

  formatRemainingTime(totalSeconds: number): string {
    if (totalSeconds <= 0) return '0s';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  }
}
