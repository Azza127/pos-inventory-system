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
  first_name?: string;
  last_name?: string;
  email?: string;
  roles?: string[];
  role?: string;
  avatar?: string | null;
  phone_number?: string | null;
  is_active?: boolean;
}

interface AuthResponse {
  message: string;
  user: LaravelAuthUser;
}

interface UserResourceResponse {
  message: string;
  data: LaravelAuthUser;
}

export interface UpdateOwnProfilePayload {
  first_name: string;
  last_name: string;
  phone_number: string | null;
  email?: string;
}

export interface UpdateOwnPasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}


@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private readonly http = inject(HttpClient);

  private readonly requestOptions = {
    withCredentials: true
  };

  private readonly currentUserSubject =
    new BehaviorSubject<User | null>(this.readStoredUser());

  readonly currentUser$ = this.currentUserSubject.asObservable();


  // ==========================================
  // CURRENT USER
  // ==========================================

  get currentUser(): User | null {
    return this.currentUserSubject.value;
  }


  // ==========================================
  // LOGIN
  // ==========================================

  login(email: string, password: string): Observable<User> {

    return this.http.get<void>(
      '/sanctum/csrf-cookie',
      this.requestOptions
    ).pipe(
      switchMap(() =>
        this.http.post<AuthResponse>(
          '/api/user/login',
          { email, password },
          this.requestOptions
        )
      ),
      map(response => this.saveUser(response.user))
    );
  }


  // ==========================================
  // GET CURRENT AUTHENTICATED USER
  // ==========================================

  getMe(): Observable<User> {

    return this.http.get<{ user: LaravelAuthUser }>(
      '/api/user/me',
      this.requestOptions
    ).pipe(
      map(response => this.saveUser(response.user))
    );
  }


  // ==========================================
  // VERIFY SERVER SESSION
  // ==========================================

  checkSession(): Observable<boolean> {

    return this.getMe().pipe(
      map(() => true),
      catchError(() => {
        this.clearUser();
        return of(false);
      })
    );
  }


  // ==========================================
  // UPDATE OWN PERSONAL INFORMATION
  // PATCH /api/user/profile/personal-info
  // ==========================================

  updateOwnPersonalInfo(
    payload: UpdateOwnProfilePayload
  ): Observable<User> {

    return this.http.patch<UserResourceResponse>(
      '/api/user/profile/personal-info',
      payload,
      this.requestOptions
    ).pipe(
      map(response => this.saveUser(response.data))
    );
  }


  // ==========================================
  // UPDATE PROFILE AVATAR
  // POST /api/user/avatar
  // ==========================================

  updateAvatar(file: File): Observable<User> {

    const formData = new FormData();

    formData.append('avatar', file);

    return this.http.post<UserResourceResponse>(
      '/api/user/avatar',
      formData,
      this.requestOptions
    ).pipe(
      map(response => this.saveUser(response.data))
    );
  }


  // ==========================================
  // REMOVE PROFILE AVATAR
  // DELETE /api/user/avatar
  // ==========================================

  removeAvatar(): Observable<User> {

    return this.http.delete<UserResourceResponse>(
      '/api/user/avatar',
      this.requestOptions
    ).pipe(
      map(response => this.saveUser(response.data))
    );
  }


  // ==========================================
  // UPDATE OWN PASSWORD
  // PATCH /api/user/password
  // ==========================================

  updateOwnPassword(
    payload: UpdateOwnPasswordPayload
  ): Observable<User> {

    return this.http.patch<UserResourceResponse>(
      '/api/user/password',
      payload,
      this.requestOptions
    ).pipe(
      map(response => this.saveUser(response.data))
    );
  }


  // ==========================================
  // LOGOUT
  // ==========================================

  logout(): Observable<void> {

    return this.http.post<void>(
      '/api/user/logout',
      {},
      this.requestOptions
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


  // ==========================================
  // CONVERT LARAVEL USER TO ANGULAR USER
  // ==========================================

  private saveUser(apiUser: LaravelAuthUser): User {

    const previousUser = this.currentUserSubject.value;

    const roles = (apiUser.roles ?? [])
      .map(role => String(role).trim().toLowerCase());

    const selectedRole =
      ['owner', 'manager', 'employee'].find(
        role => roles.includes(role)
      ) ??
      String(apiUser.role ?? previousUser?.role ?? 'employee')
        .trim()
        .toLowerCase();

    const firstName =
      apiUser.first_name ?? previousUser?.first_name ?? '';

    const lastName =
      apiUser.last_name ?? previousUser?.last_name ?? '';

    const email =
      apiUser.email ?? previousUser?.email ?? '';

    const user: User = {

      id: String(apiUser.id ?? previousUser?.id ?? ''),

      username: email,

      password: '',

      name: `${firstName} ${lastName}`.trim(),

      first_name: firstName,

      last_name: lastName,

      email,

      phone_number:
        apiUser.phone_number !== undefined
          ? apiUser.phone_number
          : previousUser?.phone_number ?? null,

      avatar:
        apiUser.avatar !== undefined
          ? apiUser.avatar
          : previousUser?.avatar ?? null,

      role: (
        selectedRole.charAt(0).toUpperCase() +
        selectedRole.slice(1)
      ) as User['role'],

      status:
        typeof apiUser.is_active === 'boolean'
          ? (apiUser.is_active ? 'Active' : 'Inactive')
          : previousUser?.status ?? 'Active'
    };

    this.currentUserSubject.next(user);

    localStorage.setItem(
      'currentUser',
      JSON.stringify(user)
    );

    localStorage.removeItem('isLoggedIn');

    return user;
  }


  // ==========================================
  // UPDATE CURRENT USER LOCALLY
  // ==========================================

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


  // ==========================================
  // READ STORED USER
  // ==========================================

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


  // ==========================================
  // CLEAR USER
  // ==========================================

  private clearUser(): void {

    localStorage.removeItem('currentUser');
    localStorage.removeItem('isLoggedIn');

    this.currentUserSubject.next(null);
  }

}