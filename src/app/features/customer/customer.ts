import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import {
  Customer as CustomerModel,
  CustomerPayload
} from '../../core/models/customer-api.model';

import { CustomerApiService } from '../../core/services/customer-api.service';
import { PopupService } from '../../core/services/popup.service';
import { AuthService } from '../../core/services/auth.service';

interface CustomerForm {
  first_name: string;
  last_name: string;
  phone_number: string;
  governorate: string;
  city: string;
  area: string;
  street: string;
  building_number: string;
  floor_number: string;
  apartment_number: string;
  landmark: string;
}

@Component({
  selector: 'app-customer',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './customer.html',
  styleUrl: './customer.css'
})
export class Customer implements OnInit {

  private readonly customerService = inject(CustomerApiService);
  private readonly popupService = inject(PopupService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly authService = inject(AuthService);

  updatingStatusIds = new Set<string>();

  customers: CustomerModel[] = [];
  filteredCustomers: CustomerModel[] = [];

  searchTerm = '';

  errorMessage = '';
  isLoading = false;

  showCustomerModal = false;
  editingCustomerId: string | null = null;

  isSaving = false;
  modalErrorMessage = '';

  customerForm: CustomerForm = this.emptyCustomerForm();

  // ==========================================
  // CUSTOMER TRASH
  // ==========================================

  showTrash = false;

  trashedCustomers: CustomerModel[] = [];
  filteredTrashedCustomers: CustomerModel[] = [];

  isTrashLoading = false;
  trashErrorMessage = '';

  processingTrashIds = new Set<string>();

  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit(): void {
    this.loadCustomers();
  }

  // ==========================================
  // EMPTY CUSTOMER FORM
  // ==========================================

  private emptyCustomerForm(): CustomerForm {
    return {
      first_name: '',
      last_name: '',
      phone_number: '',
      governorate: '',
      city: '',
      area: '',
      street: '',
      building_number: '',
      floor_number: '',
      apartment_number: '',
      landmark: ''
    };
  }

  // ==========================================
  // LOAD CUSTOMERS
  // ==========================================

  loadCustomers(): void {

    this.isLoading = true;
    this.errorMessage = '';

    this.cdr.detectChanges();

    this.customerService.getCustomers()
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: customers => {

          this.customers = customers;

          this.applyFilters();

          this.cdr.detectChanges();

        },

        error: error => {

          console.error('CUSTOMERS ERROR:', error);

          this.customers = [];
          this.filteredCustomers = [];

          this.errorMessage = this.getApiErrorMessage(
            error,
            'Failed to load customers.'
          );

          this.cdr.detectChanges();

        }

      });

  }

  // ==========================================
  // LOCAL SEARCH
  // Search by name or phone number.
  // Works for active and trashed customers.
  // ==========================================

  applyFilters(): void {

    const term = this.searchTerm.trim().toLowerCase();

    const filterCustomers = (
      customers: CustomerModel[]
    ): CustomerModel[] => {

      if (!term) {
        return [...customers];
      }

      return customers.filter(customer => {

        const customerName = this.getCustomerName(customer)
          .toLowerCase();

        const phoneNumber = (customer.phone_number || '')
          .toLowerCase();

        return customerName.includes(term) ||
          phoneNumber.includes(term);

      });

    };

    this.filteredCustomers = filterCustomers(this.customers);

    this.filteredTrashedCustomers =
      filterCustomers(this.trashedCustomers);

  }

  // ==========================================
  // OWNER PERMISSION
  // ==========================================

  get isOwner(): boolean {
    return this.authService.currentUser?.role?.toLowerCase() === 'owner';
  }

  get canViewTrash(): boolean {

    const role = this.authService.currentUser?.role?.toLowerCase();

    return role === 'owner' || role === 'manager';

  }

  // ==========================================
  // CUSTOMER STATUS
  // ==========================================

  isStatusUpdating(customerId: string): boolean {
    return this.updatingStatusIds.has(customerId);
  }

  toggleCustomerStatus(customer: CustomerModel): void {

    // Owner only.
    if (!this.isOwner || this.isStatusUpdating(customer.id)) {
      return;
    }

    this.updatingStatusIds.add(customer.id);
    this.cdr.detectChanges();

    this.customerService
      .toggleActivationStatus(customer.id)
      .pipe(
        finalize(() => {
          this.updatingStatusIds.delete(customer.id);
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: updatedCustomer => {

          this.customers = this.customers.map(item =>
            item.id === updatedCustomer.id
              ? updatedCustomer
              : item
          );

          this.applyFilters();

          this.popupService.showAlert(
            `Customer ${this.getCustomerName(updatedCustomer)} has been ${
              updatedCustomer.is_active ? 'activated' : 'deactivated'
            } successfully.`,
            'success'
          );

          this.cdr.detectChanges();

        },

        error: error => {

          console.error('CUSTOMER STATUS ERROR:', error);

          this.popupService.showAlert(
            this.getApiErrorMessage(
              error,
              'Failed to update customer status.'
            ),
            'error'
          );

          this.cdr.detectChanges();

        }

      });

  }

  // ==========================================
  // CUSTOMER NAME
  // ==========================================

  getCustomerName(customer: CustomerModel): string {

    return customer.full_name ||
      `${customer.first_name} ${customer.last_name}`.trim() ||
      'Unnamed customer';

  }

  // ==========================================
  // CUSTOMER ADDRESS
  // ==========================================

  getCustomerAddress(customer: CustomerModel): string {

    const addressParts = [
      customer.governorate,
      customer.city,
      customer.area,
      customer.street,
      customer.building_number
        ? `Building ${customer.building_number}` : '',
      customer.floor_number
        ? `Floor ${customer.floor_number}` : '',
      customer.apartment_number
        ? `Apartment ${customer.apartment_number}` : '',
      customer.landmark
    ];

    return addressParts
      .filter(value => !!value)
      .join(', ') || '—';

  }

  // ==========================================
  // ADD CUSTOMER
  // ==========================================

  openAddCustomerModal(): void {

    this.editingCustomerId = null;
    this.customerForm = this.emptyCustomerForm();
    this.modalErrorMessage = '';
    this.showCustomerModal = true;

    this.cdr.detectChanges();

  }

  // ==========================================
  // EDIT CUSTOMER
  // ==========================================

  openEditCustomerModal(customer: CustomerModel): void {

    this.editingCustomerId = customer.id;

    this.customerForm = {
      first_name: customer.first_name,
      last_name: customer.last_name,
      phone_number: customer.phone_number,
      governorate: customer.governorate,
      city: customer.city,
      area: customer.area,
      street: customer.street,
      building_number: customer.building_number ?? '',
      floor_number: customer.floor_number ?? '',
      apartment_number: customer.apartment_number ?? '',
      landmark: customer.landmark ?? ''
    };

    this.modalErrorMessage = '';
    this.showCustomerModal = true;

    this.cdr.detectChanges();

  }

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  closeCustomerModal(): void {

    if (this.isSaving) {
      return;
    }

    this.showCustomerModal = false;
    this.editingCustomerId = null;
    this.modalErrorMessage = '';

    this.cdr.detectChanges();

  }

  // ==========================================
  // BUILD PAYLOAD
  // ==========================================

  private buildCustomerPayload(): CustomerPayload {

    return {
      first_name: this.customerForm.first_name.trim(),
      last_name: this.customerForm.last_name.trim(),
      phone_number: this.customerForm.phone_number.trim(),
      governorate: this.customerForm.governorate.trim(),
      city: this.customerForm.city.trim(),
      area: this.customerForm.area.trim(),
      street: this.customerForm.street.trim(),

      building_number:
        this.customerForm.building_number.trim() || null,

      floor_number:
        this.customerForm.floor_number.trim() || null,

      apartment_number:
        this.customerForm.apartment_number.trim() || null,

      landmark:
        this.customerForm.landmark.trim() || null
    };

  }

  // ==========================================
  // SAVE CUSTOMER
  // ==========================================

  saveCustomer(): void {

    const requiredFields = [
      { value: this.customerForm.first_name, label: 'First name' },
      { value: this.customerForm.last_name, label: 'Last name' },
      { value: this.customerForm.phone_number, label: 'Phone number' },
      { value: this.customerForm.governorate, label: 'Governorate' },
      { value: this.customerForm.city, label: 'City' },
      { value: this.customerForm.area, label: 'Area' },
      { value: this.customerForm.street, label: 'Street' }
    ];

    const missingFields = requiredFields
      .filter(field => !field.value.trim())
      .map(field => field.label);

    if (missingFields.length > 0) {

      this.modalErrorMessage =
        `Please enter: ${missingFields.join(', ')}.`;

      return;

    }

    if (this.customerForm.phone_number.trim().length > 15) {

      this.modalErrorMessage =
        'Phone number cannot exceed 15 characters.';

      return;

    }

    const payload = this.buildCustomerPayload();
    const editingId = this.editingCustomerId;

    const request = editingId !== null
      ? this.customerService.updateCustomer(editingId, payload)
      : this.customerService.addCustomer(payload);

    this.isSaving = true;
    this.modalErrorMessage = '';

    request
      .pipe(
        finalize(() => {
          this.isSaving = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: customer => {

          if (editingId !== null) {

            this.customers = this.customers.map(item =>
              item.id === customer.id ? customer : item
            );

          } else {

            this.customers = [
              customer,
              ...this.customers
            ];

          }

          this.applyFilters();

          this.showCustomerModal = false;
          this.editingCustomerId = null;
          this.modalErrorMessage = '';

          this.cdr.detectChanges();

        },

        error: error => {

          console.error('SAVE CUSTOMER ERROR:', error);

          this.modalErrorMessage = this.getApiErrorMessage(
            error,
            editingId !== null
              ? 'Failed to update customer.'
              : 'Failed to add customer.'
          );

          this.cdr.detectChanges();

        }

      });

  }

  // ==========================================
  // DELETE CUSTOMER
  // ==========================================

  deleteCustomer(customer: CustomerModel): void {

    const customerName = this.getCustomerName(customer);

    this.popupService
      .showConfirm(
        `Are you sure you want to delete "${customerName}"?`,
        'Delete Customer'
      )
      .subscribe((confirmed: boolean) => {

        if (!confirmed) {
          return;
        }

        this.customerService
          .deleteCustomer(customer.id)
          .subscribe({

            next: () => {

              this.customers = this.customers.filter(
                item => item.id !== customer.id
              );

              this.applyFilters();

              this.popupService.showAlert(
                'Customer moved to trash successfully.',
                'success'
              );

              this.cdr.detectChanges();

            },

            error: error => {

              console.error('DELETE CUSTOMER ERROR:', error);

              this.popupService.showAlert(
                this.getApiErrorMessage(
                  error,
                  'Failed to delete customer.'
                ),
                'error'
              );

              this.cdr.detectChanges();

            }

          });

      });

  }

  // ==========================================
  // OPEN CUSTOMER TRASH
  // ==========================================

  openTrash(): void {

    if (!this.canViewTrash) {
      return;
    }

    this.showTrash = true;
    this.searchTerm = '';
    this.trashErrorMessage = '';

    this.applyFilters();
    this.loadTrashedCustomers();

  }

  // ==========================================
  // BACK TO ACTIVE CUSTOMERS
  // ==========================================

  backToCustomers(): void {

    this.showTrash = false;
    this.searchTerm = '';

    this.applyFilters();

  }

  // ==========================================
  // LOAD TRASHED CUSTOMERS
  // ==========================================

  loadTrashedCustomers(): void {

    this.isTrashLoading = true;
    this.trashErrorMessage = '';

    this.cdr.detectChanges();

    this.customerService
      .getTrashedCustomers()
      .pipe(
        finalize(() => {
          this.isTrashLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: customers => {

          this.trashedCustomers = customers;

          this.applyFilters();

          this.cdr.detectChanges();

        },

        error: error => {

          console.error('CUSTOMER TRASH ERROR:', error);

          this.trashedCustomers = [];
          this.filteredTrashedCustomers = [];

          this.trashErrorMessage = this.getApiErrorMessage(
            error,
            'Failed to load deleted customers.'
          );

          this.cdr.detectChanges();

        }

      });

  }

  // ==========================================
  // CHECK TRASH ACTION LOADING
  // ==========================================

  isTrashActionProcessing(id: string): boolean {
    return this.processingTrashIds.has(id);
  }

  // ==========================================
  // RESTORE CUSTOMER
  // ==========================================

  restoreCustomer(customer: CustomerModel): void {

    if (this.isTrashActionProcessing(customer.id)) {
      return;
    }

    this.popupService
      .showConfirm(
        `Are you sure you want to restore "${this.getCustomerName(customer)}"?`,
        'Restore Customer'
      )
      .subscribe(confirmed => {

        if (!confirmed) {
          return;
        }

        this.processingTrashIds.add(customer.id);
        this.cdr.detectChanges();

        this.customerService
          .restoreCustomer(customer.id)
          .pipe(
            finalize(() => {
              this.processingTrashIds.delete(customer.id);
              this.cdr.detectChanges();
            })
          )
          .subscribe({

            next: restoredCustomer => {

              this.trashedCustomers =
                this.trashedCustomers.filter(
                  item => item.id !== customer.id
                );

              this.customers = [
                restoredCustomer,
                ...this.customers.filter(
                  item => item.id !== restoredCustomer.id
                )
              ];

              this.applyFilters();

              this.popupService.showAlert(
                'Customer restored successfully.',
                'success'
              );

              this.cdr.detectChanges();

            },

            error: error => {

              console.error('RESTORE CUSTOMER ERROR:', error);

              this.popupService.showAlert(
                this.getApiErrorMessage(
                  error,
                  'Failed to restore customer.'
                ),
                'error'
              );

              this.cdr.detectChanges();

            }

          });

      });

  }

  // ==========================================
  // PERMANENTLY DELETE CUSTOMER
  // ==========================================

  permanentlyDeleteCustomer(customer: CustomerModel): void {

    if (this.isTrashActionProcessing(customer.id)) {
      return;
    }

    this.popupService
      .showConfirm(
        `Are you sure you want to permanently delete "${this.getCustomerName(customer)}"? This action cannot be undone.`,
        'Permanently Delete Customer'
      )
      .subscribe(confirmed => {

        if (!confirmed) {
          return;
        }

        this.processingTrashIds.add(customer.id);
        this.cdr.detectChanges();

        this.customerService
          .forceDeleteCustomer(customer.id)
          .pipe(
            finalize(() => {
              this.processingTrashIds.delete(customer.id);
              this.cdr.detectChanges();
            })
          )
          .subscribe({

            next: () => {

              this.trashedCustomers =
                this.trashedCustomers.filter(
                  item => item.id !== customer.id
                );

              this.applyFilters();

              this.popupService.showAlert(
                'Customer permanently deleted.',
                'success'
              );

              this.cdr.detectChanges();

            },

            error: error => {

              console.error('FORCE DELETE CUSTOMER ERROR:', error);

              this.popupService.showAlert(
                this.getApiErrorMessage(
                  error,
                  'Failed to permanently delete customer.'
                ),
                'error'
              );

              this.cdr.detectChanges();

            }

          });

      });

  }

  // ==========================================
  // API ERROR MESSAGE
  // ==========================================

  private getApiErrorMessage(
    error: unknown,
    fallback: string
  ): string {

    const httpError = error as {
      error?: {
        message?: string;
        errors?: Record<string, unknown>;
      };
    };

    const validationErrors = httpError?.error?.errors;

    if (validationErrors) {

      for (const messages of Object.values(validationErrors)) {

        if (Array.isArray(messages) && messages.length > 0) {
          return String(messages[0]);
        }

        if (typeof messages === 'string') {
          return messages;
        }

      }

    }

    return httpError?.error?.message || fallback;

  }

}