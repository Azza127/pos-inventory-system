import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { ActivityLog, ActivityLogPage } from '../models/activity-log.model';

@Injectable({
    providedIn: 'root'
})
export class ActivityLogService {

    private readonly http = inject(HttpClient);
    private readonly apiUrl = '/api/activity-logs';
    private readonly requestOptions = {
        withCredentials: true
    };

    getActivityLogs(page = 1): Observable<ActivityLogPage> {

        return this.http.get<unknown>(
        this.apiUrl,
        {
            ...this.requestOptions,
            params: {
            page: page.toString()
            }
        }
        ).pipe(
        map(response => this.mapPaginatedResponse(response, page))
        );
    }

    private mapPaginatedResponse(
        response: unknown,
        requestedPage: number
    ): ActivityLogPage {

        if (!response || typeof response !== 'object') {
        throw new Error('Invalid activity logs response.');
        }

        const outer = response as Record<string, unknown>;

        const data = Array.isArray(outer['data'])
        ? outer['data']
        : [];

        const metaValue = outer['meta'];

        const meta =
        metaValue && typeof metaValue === 'object'
            ? metaValue as Record<string, unknown>
            : {};

        const currentPage = this.getPositiveNumber(
        meta['current_page'],
        requestedPage
        );

        const perPage = this.getPositiveNumber(
        meta['per_page'],
        15
        );

        const lastPage = this.getPositiveNumber(
        meta['last_page'],
        1
        );

        const total = this.getNonNegativeNumber(
        meta['total'],
        data.length
        );

        return {
        logs: data.map(item => this.mapActivityLog(item)),
        currentPage,
        lastPage,
        total,
        perPage
        };
    }

    private mapActivityLog(value: unknown): ActivityLog {

        if (!value || typeof value !== 'object') {
        throw new Error('Invalid activity log record.');
        }

        const item = value as Record<string, unknown>;

        const causerValue = item['causer'];

        let causer: ActivityLog['causer'] = null;

        if (
        causerValue &&
        typeof causerValue === 'object' &&
        !Array.isArray(causerValue)
        ) {
        const apiCauser = causerValue as Record<string, unknown>;

        causer = {
            id: String(apiCauser['id'] ?? ''),
            full_name: String(apiCauser['full_name'] ?? ''),
            avatar:
            apiCauser['avatar'] == null
                ? null
                : String(apiCauser['avatar'])
        };
        }

        const subjectValue = item['subject'];

        const subject =
        subjectValue &&
        typeof subjectValue === 'object' &&
        !Array.isArray(subjectValue)
            ? subjectValue as Record<string, unknown>
            : {};

        const propertiesValue = item['properties'];

        const properties =
        propertiesValue &&
        typeof propertiesValue === 'object' &&
        !Array.isArray(propertiesValue)
            ? propertiesValue as Record<string, unknown>
            : {};

        return {
        id: Number(item['id']),
        description: String(item['description'] ?? ''),
        event:
            item['event'] == null
            ? null
            : String(item['event']),
        causer,
        subject: {
            type:
            subject['type'] == null
                ? null
                : String(subject['type']),
            id:
            subject['id'] == null
                ? null
                : String(subject['id'])
        },
        properties,
        created_at: String(item['created_at'] ?? '')
        };
    }

    private getPositiveNumber(
        value: unknown,
        fallback: number
    ): number {

        const number = Number(value);

        return Number.isFinite(number) && number > 0
        ? number
        : fallback;
    }

    private getNonNegativeNumber(
        value: unknown,
        fallback: number
    ): number {

        const number = Number(value);

        return Number.isFinite(number) && number >= 0
        ? number
        : fallback;
    }
    }