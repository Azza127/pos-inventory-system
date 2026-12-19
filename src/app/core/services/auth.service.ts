import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
  BehaviorSubject,
  Observable,
  catchError,
  map,
  of,
  switchMap,
  tap,
  throwError
} from 'rxjs';

import { User } from '../models/user.model';

interface LaravelAuthUser {
  id: number | string;
  first_name: string;
  last_name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
}

interface AuthResponse {
  message: string;
  user: LaravelAuthUser;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private readonly http = inject(HttpClient);

  private readonly currentUserSubject =
    new BehaviorSubject<User | null>(this.readStoredUser());

  readonly currentUser$ = this.currentUserSubject.asObservable();

  get currentUser(): User | null {
    return this.currentUserSubject.value;
  }

  // LOGIN
  login(email: string, password: string): Observable<User> {

    return this.http.get<void>('/sanctum/csrf-cookie', {
      withCredentials: true
    }).pipe(
      switchMap(() =>
        this.http.post<AuthResponse>(
          '/api/user/login',
          { email, password },
          { withCredentials: true }
        )
      ),
      map(response => this.saveUser(response.user))
    );
  }

  // GET CURRENT AUTHENTICATED USER
  getMe(): Observable<User> {

    return this.http.get<{ user: LaravelAuthUser }>(
      '/api/user/me',
      { withCredentials: true }
    ).pipe(
      map(response => this.saveUser(response.user))
    );
  }

  // VERIFY SERVER SESSION
  checkSession(): Observable<boolean> {

    return this.getMe().pipe(
      map(() => true),
      catchError(() => {
        this.clearUser();
        return of(false);
      })
    );
  }

  // LOGOUT
  logout(): Observable<void> {

    return this.http.post<void>(
      '/api/user/logout',
      {},
      { withCredentials: true }
    ).pipe(
      tap(() => this.clearUser()),
      map(() => undefined),
      catchError(error => {

        if (error.status === 401) {
          this.clearUser();
          return of(undefined);
        }

        return throwError(() => error);
      })
    );
  }

  // CONVERT LARAVEL USER TO ANGULAR USER
  private saveUser(apiUser: LaravelAuthUser): User {

    const roles = (apiUser.roles ?? [])
      .map(role => String(role).trim().toLowerCase());

    const selectedRole =
      ['owner', 'manager', 'employee']
        .find(role => roles.includes(role)) ?? 'employee';

    const user: User = {
      id: String(apiUser.id),
      username: apiUser.email,
      password: '',
      name: `${apiUser.first_name} ${apiUser.last_name}`.trim(),

      first_name: apiUser.first_name,
      last_name: apiUser.last_name,
      email: apiUser.email,
      avatar: apiUser.avatar ?? null,

      role: (
        selectedRole.charAt(0).toUpperCase() +
        selectedRole.slice(1)
      ) as User['role'],

      status: 'Active'
    };

    this.currentUserSubject.next(user);

    localStorage.setItem('currentUser', JSON.stringify(user));
    localStorage.removeItem('isLoggedIn');

    return user;
  }

  // UPDATE CURRENT USER LOCALLY
  updateCurrentUser(changes: Partial<User>): void {

    const currentUser = this.currentUserSubject.value;

    if (!currentUser) {
      return;
    }

    const updatedUser: User = {
      ...currentUser,
      ...changes
    };

    this.currentUserSubject.next(updatedUser);

    localStorage.setItem(
      'currentUser',
      JSON.stringify(updatedUser)
    );
  }

  // READ STORED USER
  private readStoredUser(): User | null {

    const storedUser = localStorage.getItem('currentUser');

    if (!storedUser) {
      return null;
    }

    try {
      return JSON.parse(storedUser) as User;
    } catch {
      localStorage.removeItem('currentUser');
      return null;
    }
  }

  // CLEAR USER
  private clearUser(): void {

    localStorage.removeItem('currentUser');
    localStorage.removeItem('isLoggedIn');

    this.currentUserSubject.next(null);
  }
}