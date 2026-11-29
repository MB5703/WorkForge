import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginRequest, User } from './auth.models';

/**
 * Session state. The JWT lives in an HttpOnly cookie set by the API, so the
 * browser never exposes it to JavaScript; we only keep the user profile here.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  private readonly _user = signal<User | null>(null);
  private sessionCheck$: Observable<User | null> | null = null;
  private sessionChecked = false;

  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null);

  login(request: LoginRequest): Observable<User> {
    return this.http.post<User>(`${this.baseUrl}/login`, request).pipe(
      tap((user) => {
        this._user.set(user);
        this.sessionChecked = true;
      }),
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/logout`, {}).pipe(
      catchError(() => of(void 0)),
      finalize(() => this.clearSession()),
    );
  }

  /** Restores the session from the cookie (once per page load). */
  ensureSession(): Observable<User | null> {
    if (this.sessionChecked) return of(this._user());
    this.sessionCheck$ ??= this.http.get<User>(`${this.baseUrl}/me`).pipe(
      map((user) => user as User | null),
      catchError(() => of(null)),
      tap((user) => {
        this._user.set(user);
        this.sessionChecked = true;
        this.sessionCheck$ = null;
      }),
      shareReplay(1),
    );
    return this.sessionCheck$;
  }

  clearSession(): void {
    this._user.set(null);
    this.sessionChecked = true;
  }
}
