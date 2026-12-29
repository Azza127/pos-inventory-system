
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize, timeout } from 'rxjs';
import { ActivityLog } from '../../core/models/activity-log.model';
import { ActivityLogService } from '../../core/services/activity-log.service';
import { AuthService } from '../../core/services/auth.service';

interface ActivityDetail {
  label: string;
  value: string;
  previousValue?: string;
}

@Component({
  selector: 'app-activity-logs',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './activity-logs.html',
  styleUrl: './activity-logs.css'
})
export class ActivityLogs implements OnInit {

  private readonly activityLogService = inject(ActivityLogService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly authService = inject(AuthService);

  logs: ActivityLog[] = [];

  isLoading = true;
  errorMessage = '';

  total = 0;

  expandedLogIds = new Set<number>();

  private readonly fieldLabels: Record<string, string> = {
    avatar: 'Profile picture',
    first_name: 'First name',
    last_name: 'Last name',
    full_name: 'Full name',
    email: 'Email address',
    phone: 'Phone number',
    phone_number: 'Phone number',
    password: 'Password',
    is_active: 'Account status',
    status: 'Status',
    role: 'Role',
    name: 'Name',
    address: 'Address',
    quantity: 'Quantity',
    price: 'Price',
    cost_price: 'Cost price',
    total: 'Total',
    notes: 'Notes'
  };

  ngOnInit(): void {
    this.loadLogs();
  }

  // ==========================================
  // LOAD ACTIVITY LOGS
  // ==========================================

  loadLogs(): void {

    this.isLoading = true;
    this.errorMessage = '';

    this.expandedLogIds.clear();

    this.cdr.detectChanges();

    this.activityLogService.getActivityLogs(1)
      .pipe(
        timeout({ first: 10000 }),

        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: response => {

const currentUser = this.authService.currentUser;

this.logs = (response.logs ?? []).map(log => {
  const isCurrentUser =
    currentUser !== null &&
    log.causer !== null &&
    log.causer !== undefined &&
    log.causer.id !== null &&
    log.causer.id !== undefined &&
    String(log.causer.id) === String(currentUser.id);

  if (!isCurrentUser) {
    return log;
  }

  return {
    ...log,
    causer: {
      ...log.causer!,
      avatar: currentUser.avatar ?? null
    }
  };
});
          this.total = response.total ?? this.logs.length;

          this.cdr.detectChanges();

        },

        error: error => {

          console.error('ACTIVITY LOGS ERROR:', error);

          this.logs = [];
          this.total = 0;

          this.errorMessage =
            'Unable to load activity logs. Please try again later.';

          this.cdr.detectChanges();

        }

      });

  }

  // ==========================================
  // ACTIVITY DETAILS
  // ==========================================

  hasProperties(log: ActivityLog): boolean {
    return this.getPropertyDetails(log).length > 0;
  }

  getPropertyDetails(log: ActivityLog): ActivityDetail[] {

    const properties = this.asRecord(log.properties) ?? {};

    // Case 1: Backend sends changed_fields
    if (
      Array.isArray(properties['changed_fields']) &&
      properties['changed_fields'].length > 0
    ) {

      return (properties['changed_fields'] as unknown[]).map(field => {

        const key = String(field);

        return {
          label: this.getFieldLabel(key),
          value: this.isSensitiveField(key)
            ? 'Updated securely'
            : 'Updated'
        };

      });

    }

    // Case 2: Backend sends attributes and old values
    const attributes = this.asRecord(properties['attributes']);
    const oldValues = this.asRecord(properties['old']);

    if (attributes) {

      return Object.entries(attributes).map(([key, value]) => {

        const detail: ActivityDetail = {
          label: this.getFieldLabel(key),
          value: this.formatValue(value, key)
        };

        if (
          oldValues &&
          Object.prototype.hasOwnProperty.call(oldValues, key) &&
          !this.isSensitiveField(key) &&
          key !== 'avatar'
        ) {

          detail.previousValue =
            this.formatValue(oldValues[key], key);

        }

        return detail;

      });

    }

    // Case 3: Backend sends direct properties
    return Object.entries(properties)
      .filter(([key]) =>
        !['changed_fields', 'attributes', 'old'].includes(key)
      )
      .map(([key, value]) => ({
        label: this.getFieldLabel(key),
        value: this.formatValue(value, key)
      }));

  }

  private asRecord(value: unknown): Record<string, unknown> | null {

    if (
      value === null ||
      typeof value !== 'object' ||
      Array.isArray(value)
    ) {
      return null;
    }

    return value as Record<string, unknown>;

  }

  private getFieldLabel(field: string): string {

    if (this.fieldLabels[field]) {
      return this.fieldLabels[field];
    }

    const readable = field
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]/g, ' ')
      .trim();

    return readable.charAt(0).toUpperCase() + readable.slice(1);

  }

  private isSensitiveField(field: string): boolean {

    return [
      'password',
      'password_confirmation',
      'token',
      'remember_token'
    ].includes(field.toLowerCase());

  }

  private formatValue(value: unknown, field: string): string {

    if (this.isSensitiveField(field)) {
      return 'Updated securely';
    }

    if (field === 'avatar') {
      return 'Updated';
    }

    if (value === null || value === undefined || value === '') {
      return 'Not set';
    }

    if (typeof value === 'boolean') {

      if (field === 'is_active' || field === 'status') {
        return value ? 'Active' : 'Inactive';
      }

      return value ? 'Yes' : 'No';

    }

    if (Array.isArray(value)) {
      return value.map(item => String(item)).join(', ');
    }

    if (typeof value === 'object') {
      return 'Updated';
    }

    return String(value);

  }

  isExpanded(id: number): boolean {
    return this.expandedLogIds.has(id);
  }

  toggleDetails(id: number): void {

    if (this.expandedLogIds.has(id)) {
      this.expandedLogIds.delete(id);
    } else {
      this.expandedLogIds.add(id);
    }

  }

  // ==========================================
  // DISPLAY HELPERS
  // ==========================================


  private detectActionType(value: string | null): string | null {

    if (!value) {
      return null;
    }
  
    const text = value.toLowerCase().replace(/[_-]+/g, ' ');
  
    // Restored
    if (/\b(restor(?:e|ed|ing|ation))\b/.test(text)) {
      return 'restored';
    }
  
    // Deactivated
    if (/\bdeactivat(?:e|ed|es|ing|ion)\b|\bdisabled?\b/.test(text)) {
      return 'deactivated';
    }
  
    // Activated
    if (/\bactivat(?:e|ed|es|ing|ion)\b|\benabled?\b/.test(text)) {
      return 'activated';
    }
  
    // Deleted / moved to trash
    if (/\b(delet(?:e|ed|es|ing|ion)|remov(?:e|ed|es|ing|al)|trash(?:ed)?|moved to trash)\b/.test(text)) {
      return 'deleted';
    }
  
    // Created
    if (/\b(creat(?:e|ed|es|ing|ion)|add(?:ed|s|ing)?|register(?:ed|s|ing)?)\b/.test(text)) {
      return 'created';
    }
  
    // Updated / changed
    if (/\b(updat(?:e|ed|es|ing)|chang(?:e|ed|es|ing)|edit(?:ed|s|ing)?|modif(?:y|ied|ies|ying))\b/.test(text)) {
      return 'updated';
    }
  
    return null;
  }
  
  private getActivityAction(
    event: string | null,
    description: string | null
  ): string | null {
  
    // Description is more specific for custom activity messages.
    return this.detectActionType(description)
        ?? this.detectActionType(event);
  }
  
  getEventLabel(
    event: string | null,
    description: string | null = null
  ): string {
  
    const action = this.getActivityAction(event, description);
  
    const labels: Record<string, string> = {
      created: 'Created',
      updated: 'Updated',
      deleted: 'Deleted',
      restored: 'Restored',
      activated: 'Activated',
      deactivated: 'Deactivated'
    };
  
    if (action) {
      return labels[action] ?? action;
    }
  
    if (!event) {
      return 'Activity';
    }
  
    return event
      .replace(/[_-]/g, ' ')
      .replace(/\b\w/g, char => char.toUpperCase());
  }
  
  getEventClass(
    event: string | null,
    description: string | null = null
  ): string {
  
    return this.getActivityAction(event, description)
      ?? (event
        ? event.toLowerCase().replace(/[^a-z0-9-]/g, '-')
        : 'activity');
  }  

  getSubjectLabel(log: ActivityLog): string {

    const type = log.subject?.type;
    const id = log.subject?.id;

    if (!type) {
      return '—';
    }

    return id !== null && id !== undefined
      ? `${type} #${id}`
      : type;

  }

  getCauserName(log: ActivityLog): string {
    return log.causer?.full_name || 'System';
  }

  getInitials(name: string): string {

    const parts = name.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
      return 'S';
    }

    return parts
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');

  }

  // ==========================================
  // AVATAR FALLBACK
  // ==========================================

  onAvatarError(event: Event): void {

    const image = event.target as HTMLImageElement;

    image.style.display = 'none';

  }

  // ==========================================
  // TRACK BY
  // ==========================================

  trackByLogId(
    _index: number,
    log: ActivityLog
  ): number {

    return log.id;

  }

}
