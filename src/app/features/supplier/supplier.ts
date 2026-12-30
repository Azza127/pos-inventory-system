
import {
  Component,
  OnInit,
  inject,
  ChangeDetectorRef,
  DestroyRef
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormsModule } from '@angular/forms';

import {
  Subject,
  debounceTime,
  switchMap,
  map,
  catchError,
  finalize,
  of
} from 'rxjs';

import { SupplierService } from '../../core/services/supplier.service';

import {
  Supplier as SupplierModel,
  SupplierSavePayload
} from '../../core/models/supplier.model';

import { PopupService } from '../../core/services/popup.service';


// ==========================================
// SEARCH TYPES
// ==========================================

type SupplierView = 'active' | 'trash';

interface SupplierSearchRequest {
  term: string;
  view: SupplierView;
}

interface SupplierSearchResult {
  suppliers: SupplierModel[];
  view: SupplierView;
}


@Component({
  selector: 'app-supplier',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './supplier.html',
  styleUrl: './supplier.css'
})

export class Supplier implements OnInit {

  // ==========================================
  // SERVICES
  // ==========================================

  private readonly supplierService = inject(SupplierService);
  private readonly popupService = inject(PopupService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);


  // ==========================================
  // SEARCH REQUESTS
  // ==========================================

  private readonly searchRequests =
    new Subject<SupplierSearchRequest>();


  // ==========================================
  // SUPPLIERS DATA
  // ==========================================

  suppliers: SupplierModel[] = [];
  filteredSuppliers: SupplierModel[] = [];

  trashedSuppliers: SupplierModel[] = [];
  filteredTrashedSuppliers: SupplierModel[] = [];

  currentView: SupplierView = 'active';

  isLoading = false;
  hasLoadedTrash = false;


  // ==========================================
  // SEARCH
  // ==========================================

  searchTerm = '';


  // ==========================================
  // MESSAGES
  // ==========================================

  errorMessage = '';
  formErrorMessage = '';


  // ==========================================
  // SUPPLIER FORM
  // ==========================================

  showSupplierModal = false;
  editingSupplierId: string | null = null;

  supplierForm: SupplierSavePayload =
    this.createEmptySupplierForm();


  // ==========================================
  // INIT
  // ==========================================

  ngOnInit(): void {

    this.searchRequests.pipe(

      debounceTime(350),

      switchMap(({ term, view }) => {

        this.isLoading = true;
        this.errorMessage = '';

        const request$ = view === 'trash'
          ? this.supplierService.getTrashedSuppliers(term)
          : this.supplierService.getSuppliers(term);

        return request$.pipe(

          map((suppliers: SupplierModel[]): SupplierSearchResult => ({
            suppliers,
            view
          })),

          catchError((error: unknown) => {

            console.error(
              view === 'trash'
                ? 'TRASHED SUPPLIERS SEARCH ERROR:'
                : 'SUPPLIERS SEARCH ERROR:',
              error
            );

            this.errorMessage = view === 'trash'
              ? 'Failed to load trashed suppliers.'
              : 'Failed to load suppliers from the server.';

            return of(null);

          }),

          finalize(() => {

            this.isLoading = false;
            this.cdr.detectChanges();

          })

        );

      }),

      takeUntilDestroyed(this.destroyRef)

    ).subscribe((result: SupplierSearchResult | null) => {

      if (!result) {
        return;
      }

      const loadedSuppliers: SupplierModel[] =
        this.sortSuppliers(

          result.suppliers.map((supplier: SupplierModel) => ({
            ...supplier,
            balance: 0
          }))

        );


      if (result.view === 'active') {

        this.suppliers = loadedSuppliers;

        this.filteredSuppliers = [
          ...loadedSuppliers
        ];

      } else {

        this.trashedSuppliers = loadedSuppliers;

        this.filteredTrashedSuppliers = [
          ...loadedSuppliers
        ];

        this.hasLoadedTrash = true;

      }

      this.cdr.detectChanges();

    });


    // Initial load

    this.loadSuppliers();

  }


  // ==========================================
  // EMPTY FORM
  // ==========================================

  private createEmptySupplierForm(): SupplierSavePayload {

    return {

      name: '',

      supplierType: 'company',

      phone: '',

      email: '',

      taxNumber: '',

      governorate: '',

      city: '',

      area: '',

      street: '',

      buildingNumber: '',

      floorNumber: '',

      landmark: ''

    };

  }


  // ==========================================
  // SORT SUPPLIERS
  // ==========================================

  private sortSuppliers(
    suppliers: SupplierModel[]
  ): SupplierModel[] {

    return [...suppliers].sort((a, b) =>

      a.name.localeCompare(
        b.name,
        undefined,
        { sensitivity: 'base' }
      )

    );

  }


  // ==========================================
  // LOAD ACTIVE SUPPLIERS
  // Laravel API
  // ==========================================

  loadSuppliers(): void {

    this.searchRequests.next({

      term: this.searchTerm.trim(),

      view: 'active'

    });

  }


  // ==========================================
  // LOAD TRASHED SUPPLIERS
  // Laravel API
  // ==========================================

  loadTrashedSuppliers(): void {

    this.searchRequests.next({

      term: this.searchTerm.trim(),

      view: 'trash'

    });

  }


  // ==========================================
  // SWITCH BETWEEN ACTIVE AND TRASH
  // ==========================================

  setView(view: SupplierView): void {

    this.currentView = view;

    this.searchTerm = '';

    this.errorMessage = '';

    if (view === 'trash') {

      this.loadTrashedSuppliers();

    } else {

      this.loadSuppliers();

    }

    this.cdr.detectChanges();

  }


  // ==========================================
  // RELOAD CURRENT VIEW
  // ==========================================

  reloadCurrentView(): void {

    if (this.currentView === 'trash') {

      this.loadTrashedSuppliers();

    } else {

      this.loadSuppliers();

    }

  }


  // ==========================================
  // SERVER-SIDE SEARCH
  // ==========================================

  applyFilters(): void {

    this.searchRequests.next({

      term: this.searchTerm.trim(),

      view: this.currentView

    });

  }


  // ==========================================
  // ADD SUPPLIER MODAL
  // ==========================================

  openAddSupplierModal(): void {

    this.editingSupplierId = null;

    this.supplierForm =
      this.createEmptySupplierForm();

    this.formErrorMessage = '';
    this.errorMessage = '';

    this.showSupplierModal = true;

    this.cdr.detectChanges();

  }


  // ==========================================
  // EDIT SUPPLIER MODAL
  // ==========================================

  openEditSupplierModal(
    supplier: SupplierModel
  ): void {

    this.editingSupplierId = supplier.id;

    this.supplierForm = {

      name: supplier.name,

      supplierType: supplier.supplierType ?? 'company',

      phone: supplier.phone,

      email: supplier.email ?? '',

      taxNumber: supplier.taxNumber ?? '',

      governorate: supplier.governorate ?? '',

      city: supplier.city ?? '',

      area: supplier.area ?? '',

      street: supplier.street ?? '',

      buildingNumber: supplier.buildingNumber ?? '',

      floorNumber: supplier.floorNumber ?? '',

      landmark: supplier.landmark ?? ''

    };

    this.formErrorMessage = '';
    this.errorMessage = '';

    this.showSupplierModal = true;

    this.cdr.detectChanges();

  }


  // ==========================================
  // CLOSE SUPPLIER MODAL
  // ==========================================

  closeSupplierModal(): void {

    this.showSupplierModal = false;

    this.editingSupplierId = null;

    this.formErrorMessage = '';

    this.supplierForm =
      this.createEmptySupplierForm();

    this.cdr.detectChanges();

  }


  // ==========================================
  // BUILD SUPPLIER PAYLOAD
  // ==========================================

  private buildSupplierPayload(): SupplierSavePayload {

    return {

      name: this.supplierForm.name.trim(),

      supplierType: this.supplierForm.supplierType,

      phone: this.supplierForm.phone.trim(),

      email:
        this.supplierForm.email?.trim() || null,

      taxNumber:
        this.supplierForm.taxNumber?.trim() || null,

      governorate:
        this.supplierForm.governorate.trim(),

      city:
        this.supplierForm.city.trim(),

      area:
        this.supplierForm.area.trim(),

      street:
        this.supplierForm.street.trim(),

      buildingNumber:
        this.supplierForm.buildingNumber?.trim() || null,

      floorNumber:
        this.supplierForm.floorNumber?.trim() || null,

      landmark:
        this.supplierForm.landmark?.trim() || null

    };

  }


  // ==========================================
  // VALIDATE SUPPLIER
  // ==========================================

  private validateSupplier(
    payload: SupplierSavePayload
  ): boolean {

    if (

      !payload.name ||

      !payload.phone ||

      !payload.governorate ||

      !payload.city ||

      !payload.area ||

      !payload.street

    ) {

      this.formErrorMessage =
        'Name, phone, governorate, city, area and street are required.';

      return false;

    }

    return true;

  }


  // ==========================================
  // SAVE SUPPLIER
  // ADD / EDIT
  // ==========================================

  saveSupplier(): void {

    this.formErrorMessage = '';

    const payload = this.buildSupplierPayload();

    if (!this.validateSupplier(payload)) {
      return;
    }


    // ========================================
    // UPDATE EXISTING SUPPLIER
    // ========================================

    if (this.editingSupplierId) {

      const supplierId = this.editingSupplierId;

      const currentSupplier = this.suppliers.find(

        (supplier: SupplierModel) =>
          supplier.id === supplierId

      );

      if (!currentSupplier) {

        this.formErrorMessage =
          'Supplier could not be found. Please refresh the page.';

        return;

      }


      const updatedSupplier = {

        ...payload,

        balance: currentSupplier.balance,

        status: currentSupplier.status

      };


      this.supplierService

        .updateSupplier(
          supplierId,
          updatedSupplier
        )

        .subscribe({

          next: (supplier: SupplierModel) => {

            this.suppliers = this.sortSuppliers(

              this.suppliers.map((item: SupplierModel) =>

                item.id === supplier.id

                  ? {
                      ...supplier,
                      balance: currentSupplier.balance
                    }

                  : item

              )

            );

            this.closeSupplierModal();

            this.applyFilters();

            this.popupService.showAlert(
              'Supplier updated successfully.',
              'success'
            );

          },


          error: (error: unknown) => {

            console.error(
              'SUPPLIER UPDATE ERROR:',
              error
            );

            this.formErrorMessage =
              'Failed to update supplier. Please check the entered information.';

            this.cdr.detectChanges();

          }

        });

      return;

    }


    // ========================================
    // ADD NEW SUPPLIER
    // ========================================

    const newSupplier = {

      ...payload,

      balance: 0,

      status: 'Active' as const

    };


    this.supplierService

      .addSupplier(newSupplier)

      .subscribe({

        next: (supplier: SupplierModel) => {

          const supplierToAdd: SupplierModel = {

            ...supplier,

            balance: 0

          };

          this.suppliers = this.sortSuppliers([

            ...this.suppliers,

            supplierToAdd

          ]);

          this.closeSupplierModal();

          this.applyFilters();

          this.popupService.showAlert(
            'Supplier added successfully.',
            'success'
          );

        },


        error: (error: unknown) => {

          console.error(
            'SUPPLIER CREATE ERROR:',
            error
          );

          this.formErrorMessage =
            'Failed to add supplier. Please check the entered information.';

          this.cdr.detectChanges();

        }

      });

  }


  // ==========================================
  // MOVE SUPPLIER TO TRASH
  // Soft Delete
  // ==========================================

  deleteSupplier(
    supplier: SupplierModel
  ): void {

    this.popupService

      .showConfirm(

        `Are you sure you want to move "${supplier.name}" to Trash? This action can be reversed by restoring the supplier.`,

        'Move Supplier to Trash'

      )

      .subscribe((confirmed: boolean) => {

        if (!confirmed) {
          return;
        }


        this.supplierService

          .deleteSupplier(supplier.id)

          .subscribe({

            next: () => {

              this.suppliers = this.suppliers.filter(

                (item: SupplierModel) =>
                  item.id !== supplier.id

              );


              if (this.hasLoadedTrash) {

                const alreadyInTrash =
                  this.trashedSuppliers.some(

                    (item: SupplierModel) =>
                      item.id === supplier.id

                  );

                if (!alreadyInTrash) {

                  this.trashedSuppliers = [

                    supplier,

                    ...this.trashedSuppliers

                  ];

                }

              }


              this.applyFilters();

              this.popupService.showAlert(
                'Supplier moved to Trash successfully.',
                'success'
              );

              this.cdr.detectChanges();

            },


            error: (error: unknown) => {

              console.error(
                'SUPPLIER DELETE ERROR:',
                error
              );

              this.popupService.showAlert(
                'Failed to move supplier to Trash.',
                'error'
              );

              this.cdr.detectChanges();

            }

          });

      });

  }


  // ==========================================
  // RESTORE SUPPLIER
  // ==========================================

  restoreSupplier(
    supplier: SupplierModel
  ): void {

    this.popupService

      .showConfirm(

        `Are you sure you want to restore "${supplier.name}"?`,

        'Restore Supplier'

      )

      .subscribe((confirmed: boolean) => {

        if (!confirmed) {
          return;
        }


        this.supplierService

          .restoreSupplier(supplier.id)

          .subscribe({

            next: (restoredSupplier: SupplierModel) => {

              const supplierToRestore: SupplierModel = {

                ...restoredSupplier,

                balance: 0

              };

              this.trashedSuppliers =
                this.trashedSuppliers.filter(

                  (item: SupplierModel) =>
                    item.id !== supplier.id

                );


              const alreadyActive =
                this.suppliers.some(

                  (item: SupplierModel) =>
                    item.id === supplier.id

                );

              if (!alreadyActive) {

                this.suppliers = this.sortSuppliers([

                  ...this.suppliers,

                  supplierToRestore

                ]);

              }


              this.applyFilters();

              this.popupService.showAlert(
                'Supplier restored successfully.',
                'success'
              );

              this.cdr.detectChanges();

            },


            error: (error: unknown) => {

              console.error(
                'SUPPLIER RESTORE ERROR:',
                error
              );

              this.popupService.showAlert(
                'Failed to restore supplier. Please try again.',
                'error'
              );

              this.cdr.detectChanges();

            }

          });

      });

  }

}
