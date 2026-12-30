import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import {
  Observable,
  map,
  of,
  switchMap
} from 'rxjs';

import {
  Customer,
  CustomerPayload
} from '../models/customer-api.model';

interface CustomerPageResult {
  customers: Customer[];
  currentPage: number;
  lastPage: number | null;
  total: number;
  hasMore: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class CustomerApiService {

  private readonly http = inject(HttpClient);

  private readonly apiUrl = '/api/customers';

  private readonly requestOptions = {
    withCredentials: true
  };

  private readonly perPage = 15;

  // ==========================================
  // GET ALL CUSTOMERS
  // Fetch Laravel pages automatically.
  // ==========================================

  getCustomers(): Observable<Customer[]> {
    return this.fetchCustomerPages(1, []);
  }

  private fetchCustomerPages(
    page: number,
    collected: Customer[]
  ): Observable<Customer[]> {

    return this.getCustomersPage(page).pipe(

      switchMap(response => {

        const allCustomers = [
          ...collected,
          ...response.customers
        ];

        if (
          response.hasMore &&
          response.customers.length > 0
        ) {

          return this.fetchCustomerPages(
            page + 1,
            allCustomers
          );

        }

        return of(allCustomers);

      })

    );

  }

  // ==========================================
  // GET ONE PAGE
  // ==========================================

  private getCustomersPage(
    page: number
  ): Observable<CustomerPageResult> {

    return this.http.get<unknown>(
      this.apiUrl,
      {
        ...this.requestOptions,
        params: {
          page: String(page)
        }
      }
    ).pipe(

      map(response => this.normalizePage(response, page))

    );

  }

  // ==========================================
  // NORMALIZE PAGINATION RESPONSE
  // Supports Laravel response wrappers.
  // ==========================================

  private normalizePage(
    response: unknown,
    requestedPage: number
  ): CustomerPageResult {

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

    const customers = records.map(item =>
      this.mapCustomer(item)
    );

    const lastPageValue =
      meta?.['last_page'] ??
      root?.['last_page'];

    const parsedLastPage = Number(lastPageValue);

    const hasPaginationMeta =
      Number.isFinite(parsedLastPage) &&
      parsedLastPage > 0;

    const lastPage = hasPaginationMeta
      ? parsedLastPage
      : null;

    // Laravel currently uses paginate(15).
    // If pagination metadata is unavailable,
    // continue while the page contains 15 records.

    const hasMore = lastPage !== null
      ? requestedPage < lastPage
      : records.length === this.perPage;

    const totalValue =
      meta?.['total'] ??
      root?.['total'];

    const parsedTotal = Number(totalValue);

    return {
      customers,
      currentPage: requestedPage,
      lastPage,
      total: Number.isFinite(parsedTotal)
        ? parsedTotal
        : customers.length,
      hasMore
    };

  }

  // ==========================================
  // ADD CUSTOMER
  // ==========================================

  addCustomer(
    customer: CustomerPayload
  ): Observable<Customer> {

    return this.http.post<unknown>(
      this.apiUrl,
      customer,
      this.requestOptions
    ).pipe(

      map(response => this.normalizeSingle(response))

    );

  }

  // ==========================================
  // UPDATE CUSTOMER
  // Laravel uses PATCH.
  // ==========================================

  updateCustomer(
    id: string,
    customer: CustomerPayload
  ): Observable<Customer> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}`,
      customer,
      this.requestOptions
    ).pipe(

      map(response => this.normalizeSingle(response))

    );

  }

  // ==========================================
  // DELETE CUSTOMER
  // Soft Delete
  // ==========================================

  deleteCustomer(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}`,
      this.requestOptions
    );

  }

  // ==========================================
  // GET ALL TRASHED CUSTOMERS
  // ==========================================

  getTrashedCustomers(): Observable<Customer[]> {
    return this.fetchTrashedPages(1, []);
  }

  private fetchTrashedPages(
    page: number,
    collected: Customer[]
  ): Observable<Customer[]> {

    return this.http.get<unknown>(
      `${this.apiUrl}/trashed`,
      {
        ...this.requestOptions,
        params: {
          page: String(page)
        }
      }
    ).pipe(

      map(response => this.normalizePage(response, page)),

      switchMap(response => {

        const allCustomers = [
          ...collected,
          ...response.customers
        ];

        if (
          response.hasMore &&
          response.customers.length > 0
        ) {

          return this.fetchTrashedPages(
            page + 1,
            allCustomers
          );

        }

        return of(allCustomers);

      })

    );

  }

  // ==========================================
  // RESTORE CUSTOMER
  // ==========================================

  restoreCustomer(id: string): Observable<Customer> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/restore`,
      {},
      this.requestOptions
    ).pipe(

      map(response => this.normalizeSingle(response))

    );

  }

  // ==========================================
  // PERMANENTLY DELETE CUSTOMER
  // ==========================================

  forceDeleteCustomer(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}/force-delete`,
      this.requestOptions
    );

  }

  // ==========================================
  // TOGGLE CUSTOMER STATUS
  // Owner only
  // ==========================================

  toggleActivationStatus(
    id: string
  ): Observable<Customer> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/toggle-status`,
      {},
      this.requestOptions
    ).pipe(

      map(response => this.normalizeSingle(response))

    );

  }

  // ==========================================
  // NORMALIZE SINGLE CUSTOMER
  // ==========================================

  private normalizeSingle(response: unknown): Customer {

    let data: unknown = response;

    // Unwrap Laravel response data.
    for (let i = 0; i < 3; i++) {

      const record = this.asRecord(data);

      if (
        record &&
        record['data'] !== undefined
      ) {

        data = record['data'];

      } else {

        break;

      }

    }

    return this.mapCustomer(data);

  }

  // ==========================================
  // MAP CUSTOMER RESOURCE
  // ==========================================

  private mapCustomer(value: unknown): Customer {

    const record = this.asRecord(value) ?? {};

    const firstName = this.toText(record['first_name']);
    const lastName = this.toText(record['last_name']);

    const fullName =
      this.toText(record['full_name']) ||
      `${firstName} ${lastName}`.trim();

    const activeValue = record['is_active'];

    return {

      id: this.toText(record['id']),

      first_name: firstName,
      last_name: lastName,
      full_name: fullName,

      phone_number: this.toText(record['phone_number']),

      governorate: this.toText(record['governorate']),
      city: this.toText(record['city']),
      area: this.toText(record['area']),
      street: this.toText(record['street']),

      building_number: this.toNullableText(
        record['building_number']
      ),

      floor_number: this.toNullableText(
        record['floor_number']
      ),

      apartment_number: this.toNullableText(
        record['apartment_number']
      ),

      landmark: this.toNullableText(
        record['landmark']
      ),

      is_active:
        activeValue === true ||
        activeValue === 1 ||
        activeValue === '1' ||
        activeValue === 'true',

      created_at: this.toNullableText(record['created_at']),
      updated_at: this.toNullableText(record['updated_at'])

    };

  }

  // ==========================================
  // HELPERS
  // ==========================================

  private asRecord(
    value: unknown
  ): Record<string, unknown> | null {

    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value)
    ) {

      return null;

    }

    return value as Record<string, unknown>;

  }

  private toText(value: unknown): string {

    return value === null || value === undefined
      ? ''
      : String(value);

  }

  private toNullableText(value: unknown): string | null {

    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {

      return null;

    }

    return String(value);

  }

}