
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import {
  TeamMember,
  TeamRole,
  CreateTeamMemberPayload,
  UpdateTeamMemberPayload,
  ResetTeamMemberPasswordPayload
} from '../models/team-member.model';

export interface TeamMemberPage {
  users: TeamMember[];
  currentPage: number;
  lastPage: number;
  total: number;
  perPage: number;
}

@Injectable({
  providedIn: 'root'
})
export class TeamMemberService {

  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/users';
  private readonly requestOptions = { withCredentials: true };


  // ==========================================
  // READ PAGINATED COLLECTION
  // Supports Laravel ResourceCollection responses.
  // ==========================================

  private readPaginatedCollection(
    response: unknown,
    requestedPage: number
  ): {
    items: unknown[];
    currentPage: number;
    lastPage: number;
    total: number;
    perPage: number;
  } {

    if (!response || typeof response !== 'object') {
      return {
        items: [],
        currentPage: requestedPage,
        lastPage: requestedPage,
        total: 0,
        perPage: 10
      };
    }

    const outer = response as Record<string, unknown>;

    let collection: unknown = outer['data'];
    let paginationSource = outer;

    // Laravel may wrap the resource collection inside data.
    if (
      collection &&
      typeof collection === 'object' &&
      !Array.isArray(collection)
    ) {
      const nested = collection as Record<string, unknown>;

      if (Array.isArray(nested['data'])) {
        collection = nested['data'];
        paginationSource = nested;
      }
    }

    const items = Array.isArray(collection) ? collection : [];

    const metaValue = paginationSource['meta'] ?? outer['meta'];

    const meta =
      metaValue && typeof metaValue === 'object'
        ? metaValue as Record<string, unknown>
        : {};

    const perPageValue = Number(meta['per_page']);
    const perPage =
      Number.isFinite(perPageValue) && perPageValue > 0
        ? perPageValue
        : 10;

    const currentPageValue = Number(meta['current_page']);
    const currentPage =
      Number.isFinite(currentPageValue) && currentPageValue > 0
        ? currentPageValue
        : requestedPage;

    const hasServerTotal =
      meta['total'] !== undefined &&
      Number.isFinite(Number(meta['total']));

    const total = hasServerTotal
      ? Math.max(0, Number(meta['total']))
      : ((requestedPage - 1) * perPage) + items.length;

    const hasServerLastPage =
      meta['last_page'] !== undefined &&
      Number.isFinite(Number(meta['last_page']));

    const lastPage = hasServerLastPage
      ? Math.max(1, Number(meta['last_page']))
      : (
          items.length === perPage
            ? requestedPage + 1
            : requestedPage
        );

    return {
      items,
      currentPage,
      lastPage,
      total,
      perPage
    };
  }


  // ==========================================
  // READ SINGLE RESOURCE
  // ==========================================

  private readResource(
    response: unknown
  ): Record<string, unknown> {

    if (!response || typeof response !== 'object') {
      throw new Error('Invalid API response.');
    }

    let data = (response as Record<string, unknown>)['data'];

    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const nested = (data as Record<string, unknown>)['data'];

      if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
        data = nested;
      }
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('User data was not returned by the server.');
    }

    return data as Record<string, unknown>;
  }


  // ==========================================
  // ROLE NORMALIZATION
  // ==========================================

  private normalizeRole(value: unknown): TeamRole {

    const role = String(value ?? '').trim().toLowerCase();

    if (
      role === 'owner' ||
      role === 'manager' ||
      role === 'employee'
    ) {
      return role;
    }

    return 'employee';
  }


  // ==========================================
  // MAP API USER
  // ==========================================

  private mapMember(value: unknown): TeamMember {

    if (!value || typeof value !== 'object') {
      throw new Error('Invalid team member data.');
    }

    const apiUser = value as Record<string, unknown>;

    const roles = Array.isArray(apiUser['roles'])
      ? apiUser['roles'].map(role => this.normalizeRole(role))
      : [];

    const role = this.normalizeRole(
      apiUser['role'] ?? roles[0]
    );

    return {
      id: String(apiUser['id']),
      first_name: String(apiUser['first_name'] ?? ''),
      last_name: String(apiUser['last_name'] ?? ''),
      email: String(apiUser['email'] ?? ''),
      phone_number:
        apiUser['phone_number'] == null
          ? null
          : String(apiUser['phone_number']),
      avatar:
        apiUser['avatar'] == null
          ? null
          : String(apiUser['avatar']),
      role,
      roles: roles.length ? roles : [role],
      is_active: Boolean(apiUser['is_active']),
      deleted_at:
        apiUser['deleted_at'] == null
          ? null
          : String(apiUser['deleted_at']),
      created_at:
        apiUser['created_at'] == null
          ? undefined
          : String(apiUser['created_at']),
      updated_at:
        apiUser['updated_at'] == null
          ? undefined
          : String(apiUser['updated_at'])
    };
  }


  // ==========================================
  // MAP PAGINATED RESPONSE
  // ==========================================

  private mapPaginatedResponse(
    response: unknown,
    requestedPage: number
  ): TeamMemberPage {

    const result = this.readPaginatedCollection(
      response,
      requestedPage
    );

    return {
      users: result.items.map(user => this.mapMember(user)),
      currentPage: result.currentPage,
      lastPage: result.lastPage,
      total: result.total,
      perPage: result.perPage
    };
  }


  // ==========================================
  // GET USERS - PAGINATION
  // GET /api/users?page=1
  // ==========================================

  getUsers(page = 1): Observable<TeamMemberPage> {

    return this.http.get<unknown>(
      this.apiUrl,
      {
        ...this.requestOptions,
        params: { page: page.toString() }
      }
    ).pipe(
      map(response => this.mapPaginatedResponse(response, page))
    );
  }


  // ==========================================
  // GET TRASH - PAGINATION
  // GET /api/users/trash?page=1
  // ==========================================

  getTrashedUsers(page = 1): Observable<TeamMemberPage> {

    return this.http.get<unknown>(
      `${this.apiUrl}/trash`,
      {
        ...this.requestOptions,
        params: { page: page.toString() }
      }
    ).pipe(
      map(response => this.mapPaginatedResponse(response, page))
    );
  }


  // ==========================================
  // CREATE USER
  // POST /api/users
  // ==========================================

  createUser(
    payload: CreateTeamMemberPayload
  ): Observable<TeamMember> {

    return this.http.post<unknown>(
      this.apiUrl,
      payload,
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }


  // ==========================================
  // UPDATE PERSONAL INFO
  // PATCH /api/users/{id}/personal-info
  // ==========================================

  updatePersonalInfo(
    id: string,
    payload: UpdateTeamMemberPayload
  ): Observable<TeamMember> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/personal-info`,
      payload,
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }


  // ==========================================
  // CHANGE ROLE
  // PATCH /api/users/{id}/role
  // ==========================================

  changeRole(
    id: string,
    role: 'manager' | 'employee'
  ): Observable<TeamMember> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/role`,
      { role },
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }


  // ==========================================
  // TOGGLE STATUS
  // PATCH /api/users/{id}/toggle-status
  // ==========================================

  toggleStatus(id: string): Observable<TeamMember> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/toggle-status`,
      {},
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }


  // ==========================================
  // SOFT DELETE
  // DELETE /api/users/{id}
  // ==========================================

  deleteUser(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}`,
      this.requestOptions
    );
  }


  // ==========================================
  // RESTORE
  // PATCH /api/users/{id}/restore
  // ==========================================

  restoreUser(id: string): Observable<TeamMember> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/restore`,
      {},
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }


  // ==========================================
  // FORCE DELETE
  // DELETE /api/users/{id}/force-delete
  // ==========================================

  forceDeleteUser(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}/force-delete`,
      this.requestOptions
    );
  }


  // ==========================================
  // RESET PASSWORD
  // PATCH /api/users/{id}/password
  // ==========================================

  resetPassword(
    id: string,
    payload: ResetTeamMemberPasswordPayload
  ): Observable<TeamMember> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/password`,
      payload,
      this.requestOptions
    ).pipe(
      map(response =>
        this.mapMember(this.readResource(response))
      )
    );
  }

}
