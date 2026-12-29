import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, of, switchMap } from 'rxjs';
import { Category } from '../models/category.model';

interface CategoryPageResult {
  categories: Category[];
  hasMore: boolean;
}

type ApiRecord = Record<string, unknown>;

@Injectable({
  providedIn: 'root'
})
export class CategoryApiService {

  private readonly http = inject(HttpClient);
  private readonly apiUrl = '/api/categories';

  private readonly requestOptions = {
    withCredentials: true
  };

  private readonly perPage = 15;

  // ==========================================
  // GET ALL CATEGORIES
  // Fetch all Laravel pages automatically.
  // ==========================================

  getCategories(): Observable<Category[]> {
    return this.fetchCategoryPages(1, []);
  }

  private fetchCategoryPages(
    page: number,
    collected: Category[]
  ): Observable<Category[]> {

    return this.http.get<unknown>(
      this.apiUrl,
      {
        ...this.requestOptions,
        params: {
          page: String(page)
        }
      }
    ).pipe(

      map(response => this.normalizePage(response, page)),

      switchMap(response => {

        const allCategories = [
          ...collected,
          ...response.categories
        ];

        if (
          response.hasMore &&
          response.categories.length > 0
        ) {
          return this.fetchCategoryPages(
            page + 1,
            allCategories
          );
        }

        return of(allCategories);

      })

    );
  }

  // ==========================================
  // ADD CATEGORY
  // POST /api/categories
  // ==========================================

  addCategory(
    category: {
      name: string;
      description?: string | null;
    }
  ): Observable<Category> {

    return this.http.post<unknown>(
      this.apiUrl,
      category,
      this.requestOptions
    ).pipe(
      map(response => this.normalizeSingle(response))
    );
  }

  // ==========================================
  // UPDATE CATEGORY
  // PATCH /api/categories/{id}
  // ==========================================

  updateCategory(
    id: string,
    category: {
      name?: string;
      description?: string | null;
    }
  ): Observable<Category> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${encodeURIComponent(id)}`,
      category,
      this.requestOptions
    ).pipe(
      map(response => this.normalizeSingle(response))
    );
  }

  // ==========================================
  // TOGGLE CATEGORY STATUS
  // PATCH /api/categories/{id}/toggle-status
  // ==========================================

  toggleCategoryStatus(id: string): Observable<Category> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${encodeURIComponent(id)}/toggle-status`,
      {},
      this.requestOptions
    ).pipe(
      map(response => this.normalizeSingle(response))
    );
  }

  // ==========================================
  // NORMALIZE PAGINATED RESPONSE
  // Supports Laravel Resource Collection
  // ==========================================

  private normalizePage(
    response: unknown,
    requestedPage: number
  ): CategoryPageResult {

    const root = this.asRecord(response);

    let collection: unknown =
      root?.['data'] ?? response;

    let meta = this.asRecord(root?.['meta']);

    const collectionRecord = this.asRecord(collection);

    if (
      collectionRecord &&
      Array.isArray(collectionRecord['data'])
    ) {
      collection = collectionRecord['data'];

      meta =
        this.asRecord(collectionRecord['meta']) ?? meta;
    }

    const records = Array.isArray(collection)
      ? collection
      : [];

    const categories = records.map(item =>
      this.mapCategory(item)
    );

    const lastPageValue =
      meta?.['last_page'] ??
      collectionRecord?.['last_page'] ??
      root?.['last_page'];

    const parsedLastPage = Number(lastPageValue);

    const hasPaginationMeta =
      Number.isFinite(parsedLastPage) &&
      parsedLastPage > 0;

    const hasMore = hasPaginationMeta
      ? requestedPage < parsedLastPage
      : records.length === this.perPage;

    return {
      categories,
      hasMore
    };
  }

  // ==========================================
  // NORMALIZE SINGLE CATEGORY RESPONSE
  // ==========================================

  private normalizeSingle(response: unknown): Category {

    const root = this.asRecord(response);

    let data: unknown =
      root?.['data'] ?? response;

    const dataRecord = this.asRecord(data);

    if (
      dataRecord &&
      dataRecord['id'] === undefined &&
      dataRecord['data'] !== undefined
    ) {
      data = dataRecord['data'];
    }

    return this.mapCategory(data);
  }

  // ==========================================
  // MAP API CATEGORY TO FRONTEND MODEL
  // ==========================================

  private mapCategory(value: unknown): Category {

    const record = this.asRecord(value);

    if (!record || record['id'] === undefined) {
      throw new Error('Invalid category response from server.');
    }

    return {
      id: String(record['id']),
      name: String(record['name'] ?? ''),
      description:
        record['description'] == null
          ? null
          : String(record['description']),
      is_active: this.toBoolean(record['is_active'], true)
    };
  }

  private toBoolean(
    value: unknown,
    fallback = true
  ): boolean {

    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'number') {
      return value === 1;
    }

    if (typeof value === 'string') {

      const normalized = value.trim().toLowerCase();

      if (['1', 'true', 'yes'].includes(normalized)) {
        return true;
      }

      if (['0', 'false', 'no'].includes(normalized)) {
        return false;
      }

    }

    return fallback;
  }


  // ==========================================
  // SAFE OBJECT CONVERSION
  // ==========================================

  private asRecord(value: unknown): ApiRecord | null {

    if (
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value)
    ) {
      return null;
    }

    return value as ApiRecord;
  }
}