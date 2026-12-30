import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import {
  Observable,
  map,
  of,
  switchMap
} from 'rxjs';

import {
  Supplier,
  SupplierInput,
  SupplierType
} from '../models/supplier.model';


interface SupplierPageResult {
  suppliers: Supplier[];
  hasMore: boolean;
}


@Injectable({
  providedIn: 'root'
})
export class SupplierService {

  private readonly http = inject(HttpClient);

  private readonly apiUrl = '/api/suppliers';

  private readonly requestOptions = {
    withCredentials: true
  };

  private readonly perPage = 15;

  /*
   * Keep locally calculated balances while the application
   * is running. Balance is not a field in Laravel suppliers.
   */
  private readonly supplierCache =
    new Map<string, Supplier>();

  // ==========================================
  // GET ALL SUPPLIERS
  // Laravel Server-side Search + Pagination
  // ==========================================

  getSuppliers(search = ''): Observable<Supplier[]> {
    return this.fetchSupplierPages(1, [], search.trim());
  }

  private fetchSupplierPages(
    page: number,
    collected: Supplier[],
    search: string
  ): Observable<Supplier[]> {

    return this.getSuppliersPage(page, search).pipe(

      switchMap(response => {

        const allSuppliers = [
          ...collected,
          ...response.suppliers
        ];

        if (
          response.hasMore &&
          response.suppliers.length > 0
        ) {

          return this.fetchSupplierPages(
            page + 1,
            allSuppliers,
            search
          );

        }

        return of(allSuppliers);

      })

    );

  }

  private getSuppliersPage(
    page: number,
    search: string
  ): Observable<SupplierPageResult> {

    const params: Record<string, string> = {
      page: String(page)
    };

    if (search) {
      params['search'] = search;
    }

    return this.http.get<unknown>(
      this.apiUrl,
      {
        ...this.requestOptions,
        params
      }
    ).pipe(

      map(response =>
        this.normalizePage(response, page)
      )

    );

  }


  // ==========================================
  // NORMALIZE PAGINATION RESPONSE
  // ==========================================

  private normalizePage(
    response: unknown,
    requestedPage: number
  ): SupplierPageResult {

    const root = this.asRecord(response);

    let collection: unknown =
      root?.['data'] ?? response;

    let meta = this.asRecord(root?.['meta']);

    const collectionRecord =
      this.asRecord(collection);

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

    const suppliers = records.map(item =>
      this.rememberSupplier(this.mapSupplier(item))
    );

    const lastPageValue =
      meta?.['last_page'] ??
      root?.['last_page'];

    const parsedLastPage = Number(lastPageValue);

    const hasPaginationMeta =
      Number.isFinite(parsedLastPage) &&
      parsedLastPage > 0;

    const hasMore = hasPaginationMeta
      ? requestedPage < parsedLastPage
      : records.length === this.perPage;

    return {
      suppliers,
      hasMore
    };

  }


  // ==========================================
  // GET SINGLE SUPPLIER
  // ==========================================

  getSupplier(id: string): Observable<Supplier> {

    return this.http.get<unknown>(
      `${this.apiUrl}/${id}`,
      this.requestOptions
    ).pipe(

      map(response =>
        this.normalizeSingle(response)
      )

    );

  }


  // ==========================================
  // ADD SUPPLIER
  // ==========================================

  addSupplier(
    supplier: SupplierInput
  ): Observable<Supplier> {

    const payload = this.toApiPayload(supplier);

    return this.http.post<unknown>(
      this.apiUrl,
      payload,
      this.requestOptions
    ).pipe(

      map(response => {

        const created = this.normalizeSingle(response);

        return this.rememberSupplier({
          ...created,
          balance: Number(supplier.balance ?? 0)
        });

      })

    );

  }


  // ==========================================
  // UPDATE SUPPLIER
  // Laravel uses PATCH.
  // ==========================================

  updateSupplier(
    id: string,
    supplier: SupplierInput
  ): Observable<Supplier> {

    const supplierId = String(id);

    const current =
      this.supplierCache.get(supplierId);

    const requestedBalance =
      Number(
        supplier.balance ??
        current?.balance ??
        0
      );

    const payload = this.removeUnchangedFields(
      this.toApiPayload(supplier),
      current
    );

    const statusChanged =
      !!current &&
      supplier.status !== undefined &&
      supplier.status !== current.status;


    /*
     * If only balance or legacy UI-only fields changed,
     * do not send an empty or invalid request to Laravel.
     */
    const saveRequest$: Observable<Supplier> =
      Object.keys(payload).length > 0

        ? this.http.patch<unknown>(
            `${this.apiUrl}/${supplierId}`,
            payload,
            this.requestOptions
          ).pipe(
            map(response => {

              const updated =
                this.normalizeSingle(response);

              return this.rememberSupplier({
                ...updated,
                balance: requestedBalance
              });

            })
          )

        : of(
            this.rememberSupplier({
              ...(current ?? this.mapSupplier({ id: supplierId })),
              ...supplier,
              id: supplierId,
              balance: requestedBalance,
              status: current?.status ??
                supplier.status ??
                'Active'
            } as Supplier)
          );


    return saveRequest$.pipe(

      switchMap(updated => {

        if (statusChanged) {
          return this.toggleActivationStatus(supplierId);
        }

        return of(updated);

      }),

      map(updated =>
        this.rememberSupplier({
          ...updated,
          balance: requestedBalance
        })
      )

    );

  }


  // ==========================================
  // DELETE SUPPLIER
  // Soft Delete
  // ==========================================

  deleteSupplier(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}`,
      this.requestOptions
    );

  }



  // ==========================================
  // GET TRASHED SUPPLIERS
  // Laravel Server-side Search + Pagination
  // ==========================================

  getTrashedSuppliers(search = ''): Observable<Supplier[]> {
    return this.fetchTrashedPages(1, [], search.trim());
  }

  private fetchTrashedPages(
    page: number,
    collected: Supplier[],
    search: string
  ): Observable<Supplier[]> {

    const params: Record<string, string> = {
      page: String(page)
    };

    if (search) {
      params['search'] = search;
    }

    return this.http.get<unknown>(
      `${this.apiUrl}/trashed`,
      {
        ...this.requestOptions,
        params
      }
    ).pipe(

      map(response =>
        this.normalizePage(response, page)
      ),

      switchMap(response => {

        const allSuppliers = [
          ...collected,
          ...response.suppliers
        ];

        if (
          response.hasMore &&
          response.suppliers.length > 0
        ) {

          return this.fetchTrashedPages(
            page + 1,
            allSuppliers,
            search
          );

        }

        return of(allSuppliers);

      })

    );

  }

  // ==========================================
  // RESTORE SUPPLIER
  // ==========================================

  restoreSupplier(id: string): Observable<Supplier> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/restore`,
      {},
      this.requestOptions
    ).pipe(

      map(response =>
        this.normalizeSingle(response)
      )

    );

  }


  // ==========================================
  // PERMANENTLY DELETE SUPPLIER
  // ==========================================

  forceDeleteSupplier(id: string): Observable<void> {

    return this.http.delete<void>(
      `${this.apiUrl}/${id}/force-delete`,
      this.requestOptions
    );

  }


  // ==========================================
  // TOGGLE SUPPLIER STATUS
  // Owner only
  // ==========================================

  toggleActivationStatus(
    id: string
  ): Observable<Supplier> {

    return this.http.patch<unknown>(
      `${this.apiUrl}/${id}/toggle-status`,
      {},
      this.requestOptions
    ).pipe(

      map(response => {

        const updated = this.normalizeSingle(response);

        const previousBalance =
          this.supplierCache.get(String(id))?.balance ?? 0;

        return this.rememberSupplier({
          ...updated,
          balance: previousBalance
        });

      })

    );

  }


  // ==========================================
  // NORMALIZE SINGLE RESPONSE
  // ==========================================

  private normalizeSingle(
    response: unknown
  ): Supplier {

    let data: unknown = response;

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

    return this.mapSupplier(data);

  }


  // ==========================================
  // MAP LARAVEL SUPPLIER RESOURCE
  // ==========================================

  private mapSupplier(value: unknown): Supplier {

    const record = this.asRecord(value) ?? {};

    const id = this.toText(record['id']);

    const addressRecord =
      this.asRecord(record['address']);

    const governorate = this.toText(
      addressRecord?.['governorate'] ??
      record['governorate']
    );

    const city = this.toText(
      addressRecord?.['city'] ??
      record['city']
    );

    const area = this.toText(
      addressRecord?.['area'] ??
      record['area']
    );

    const street = this.toText(
      addressRecord?.['street'] ??
      record['street']
    );

    const buildingNumber = this.toNullableText(
      addressRecord?.['building_number'] ??
      record['building_number']
    );

    const floorNumber = this.toNullableText(
      addressRecord?.['floor_number'] ??
      record['floor_number']
    );

    const landmark = this.toNullableText(
      addressRecord?.['landmark'] ??
      record['landmark']
    );

    const addressParts = [
      governorate,
      city,
      area,
      street,
      buildingNumber
        ? `Building ${buildingNumber}`
        : '',
      floorNumber
        ? `Floor ${floorNumber}`
        : '',
      landmark ?? ''
    ].filter(Boolean);

    const address =
      typeof record['address'] === 'string'
        ? record['address']
        : addressParts.join(', ');

    const rawType = this.toText(
      record['supplier_type']
    );

    const supplierType: SupplierType | undefined =
      rawType === 'company' ||
      rawType === 'individual'
        ? rawType
        : undefined;

    const cached =
      this.supplierCache.get(id);

    const active =
      this.isTrue(record['is_active']);

    return {

      id,

      name: this.toText(record['name']),

      supplierType,

      phone: this.toText(record['phone_number']),

      email: this.toNullableText(record['email']),

      taxNumber: this.toNullableText(record['tax_number']),

      governorate,
      city,
      area,
      street,

      buildingNumber,
      floorNumber,
      landmark,

      address,

      notes: cached?.notes,

      // Balance is calculated by the frontend.
      balance: cached?.balance ?? 0,

      status: active ? 'Active' : 'Inactive'

    };

  }


  // ==========================================
  // BUILD LARAVEL PAYLOAD
  // ==========================================

  private toApiPayload(
    supplier: SupplierInput
  ): Record<string, unknown> {

    const payload: Record<string, unknown> = {};

    if (supplier.name !== undefined) {
      payload['name'] = supplier.name.trim();
    }

    if (supplier.supplierType !== undefined) {
      payload['supplier_type'] = supplier.supplierType;
    }

    if (supplier.phone !== undefined) {
      payload['phone_number'] = supplier.phone.trim();
    }

    if (supplier.email !== undefined) {
      payload['email'] =
        supplier.email?.trim() || null;
    }

    if (supplier.taxNumber !== undefined) {
      payload['tax_number'] =
        supplier.taxNumber?.trim() || null;
    }

    if (supplier.governorate !== undefined) {
      payload['governorate'] = supplier.governorate.trim();
    }

    if (supplier.city !== undefined) {
      payload['city'] = supplier.city.trim();
    }

    if (supplier.area !== undefined) {
      payload['area'] = supplier.area.trim();
    }

    if (supplier.street !== undefined) {
      payload['street'] = supplier.street.trim();
    }

    if (supplier.buildingNumber !== undefined) {
      payload['building_number'] =
        supplier.buildingNumber?.trim() || null;
    }

    if (supplier.floorNumber !== undefined) {
      payload['floor_number'] =
        supplier.floorNumber?.trim() || null;
    }

    if (supplier.landmark !== undefined) {
      payload['landmark'] =
        supplier.landmark?.trim() || null;
    }

    // balance, notes, status and display address are not API fields.

    return payload;

  }


  // ==========================================
  // REMOVE UNCHANGED FIELDS
  // Prevent balance-only updates from changing
  // the actual supplier record.
  // ==========================================

  private removeUnchangedFields(
    payload: Record<string, unknown>,
    current?: Supplier
  ): Record<string, unknown> {

    if (!current) {
      return payload;
    }

    const currentValues: Record<string, unknown> = {

      name: current.name,
      supplier_type: current.supplierType,
      phone_number: current.phone,
      email: current.email,
      tax_number: current.taxNumber,

      governorate: current.governorate,
      city: current.city,
      area: current.area,
      street: current.street,

      building_number: current.buildingNumber,
      floor_number: current.floorNumber,
      landmark: current.landmark

    };

    const changed: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(payload)) {

      if (
        this.normalizeValue(value) !==
        this.normalizeValue(currentValues[key])
      ) {

        changed[key] = value;

      }

    }

    return changed;

  }


  // ==========================================
  // CACHE
  // ==========================================

  private rememberSupplier(
    supplier: Supplier
  ): Supplier {

    this.supplierCache.set(
      String(supplier.id),
      supplier
    );

    return supplier;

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


  private toNullableText(
    value: unknown
  ): string | null {

    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {

      return null;

    }

    return String(value);

  }


  private isTrue(value: unknown): boolean {

    return (
      value === true ||
      value === 1 ||
      value === '1' ||
      value === 'true'
    );

  }


  private normalizeValue(value: unknown): string {

    return value === null ||
      value === undefined ||
      value === ''
        ? ''
        : String(value).trim();

  }

}