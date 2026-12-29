import {
  ChangeDetectorRef,
  Component,
  inject,
  OnInit
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import { CategoryApiService } from '../../core/services/category-api.service';
import { Category } from '../../core/models/category.model';
import { PopupService } from '../../core/services/popup.service';


interface ApiErrorResponse {
  message?: unknown;
  errors?: Record<string, unknown>;
}


@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './categories.html',
  styleUrl: './categories.css',
})

export class Categories implements OnInit {

  private readonly categoryApiService = inject(CategoryApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly popupService = inject(PopupService);


  // ==========================================
  // USER ROLE
  // ==========================================

  userRole = '';

  get isOwner(): boolean {
    return this.userRole.trim().toLowerCase() === 'owner';
  }


  // ==========================================
  // PAGE DATA
  // ==========================================

  categories: Category[] = [];

  isLoading = false;
  loadError: string | null = null;

  newCategoryName = '';
  editingCategoryId: string | null = null;

  showCategoryModal = false;
  isSaving = false;

  updatingCategoryStatusId: string | null = null;


  // ==========================================
  // INITIALIZATION
  // ==========================================

  ngOnInit(): void {

    const storedUser = localStorage.getItem('currentUser');

    if (!storedUser) {

      this.popupService.showAlert(
        'You are not authorized to access categories.',
        'error',
        'Access Denied'
      );

      return;
    }

    try {

      const currentUser = JSON.parse(storedUser);

      this.userRole = String(currentUser.role ?? '');

    } catch {

      this.popupService.showAlert(
        'Unable to read current user information.',
        'error'
      );

      return;
    }

    if (!this.isOwner) {

      this.popupService.showAlert(
        'Only the Owner can manage categories.',
        'error',
        'Access Denied'
      );

      return;
    }

    // Load categories from Laravel.
    this.loadCategories();
  }


  // ==========================================
  // SORT CATEGORIES BY ID - ASCENDING
  // ==========================================

  private sortCategoriesById(
    categories: Category[]
  ): Category[] {

    return [...categories].sort((a, b) => {

      const firstId = Number(a.id);
      const secondId = Number(b.id);

      if (
        Number.isFinite(firstId) &&
        Number.isFinite(secondId)
      ) {

        return firstId - secondId;

      }

      return a.id.localeCompare(
        b.id,
        undefined,
        { numeric: true }
      );

    });

  }


  // ==========================================
  // LOAD CATEGORIES
  // ==========================================

  loadCategories(): void {

    if (!this.isOwner || this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.loadError = null;

    this.categoryApiService
      .getCategories()
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({

        next: (categories) => {

          // Always display categories by ascending ID.
          this.categories = this.sortCategoriesById(categories);

          this.loadError = null;

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error('Failed to load categories:', error);

          this.loadError = this.getApiErrorMessage(
            error,
            'Failed to load categories.'
          );

          this.popupService.showAlert(
            this.loadError,
            'error'
          );

          this.cdr.markForCheck();
        }

      });

  }


  // ==========================================
  // OPEN ADD CATEGORY MODAL
  // ==========================================

  openAddCategory(): void {

    if (!this.isOwner || this.isSaving) {
      return;
    }

    this.newCategoryName = '';
    this.editingCategoryId = null;

    this.showCategoryModal = true;
  }


  // ==========================================
  // OPEN EDIT CATEGORY MODAL
  // ==========================================

  openEditCategory(category: Category): void {

    if (!this.isOwner || this.isSaving) {
      return;
    }

    this.newCategoryName = category.name;
    this.editingCategoryId = category.id;

    this.showCategoryModal = true;
  }


  // ==========================================
  // CLOSE CATEGORY MODAL
  // ==========================================

  closeCategoryModal(): void {

    if (this.isSaving) {
      return;
    }

    this.newCategoryName = '';
    this.editingCategoryId = null;

    this.showCategoryModal = false;
  }


  // ==========================================
  // ADD / UPDATE CATEGORY
  // ==========================================

  saveCategory(): void {

    if (!this.isOwner || this.isSaving) {
      return;
    }

    const name = this.newCategoryName.trim();

    if (!name) {

      this.popupService.showAlert(
        'Category name is required.',
        'warning'
      );

      return;
    }

    const isEditing = this.editingCategoryId !== null;

    const editingId = this.editingCategoryId;

    const request$ = isEditing

      ? this.categoryApiService.updateCategory(
          editingId!,
          { name }
        )

      : this.categoryApiService.addCategory({ name });


    this.isSaving = true;

    request$
      .pipe(
        finalize(() => {
          this.isSaving = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({

        next: (savedCategory) => {

          if (isEditing) {

            // Update existing category and preserve ID order.
            this.categories = this.sortCategoriesById(
              this.categories.map(category =>
                category.id === savedCategory.id
                  ? savedCategory
                  : category
              )
            );

          } else {

            // Add the new category in its correct ID position.
            this.categories = this.sortCategoriesById([
              ...this.categories,
              savedCategory
            ]);

          }

          // Close modal and clear form.
          this.showCategoryModal = false;
          this.newCategoryName = '';
          this.editingCategoryId = null;

          this.popupService.showAlert(
            isEditing
              ? 'Category updated successfully.'
              : 'Category created successfully.',
            'success'
          );

          // Reload the new category from Laravel.
          // This ensures the frontend displays the saved server data.
          if (!isEditing) {
            this.loadCategories();
          }

          this.cdr.markForCheck();
        },

        error: (error) => {

          console.error('Failed to save category:', error);

          this.popupService.showAlert(
            this.getApiErrorMessage(
              error,
              isEditing
                ? 'Failed to update category.'
                : 'Failed to create category.'
            ),
            'error'
          );

        }

      });

  }


  // ==========================================
  // ACTIVATE / DEACTIVATE CATEGORY
  // ==========================================

  toggleCategoryStatus(category: Category): void {

    if (
      !this.isOwner ||
      this.updatingCategoryStatusId !== null
    ) {
      return;
    }

    const isCurrentlyActive = category.is_active !== false;

    const confirmationMessage = isCurrentlyActive

      ? `Are you sure you want to deactivate "${category.name}"? The category will remain saved and can be activated again later.`

      : `Are you sure you want to activate "${category.name}"?`;


    this.popupService
      .showConfirm(
        confirmationMessage,
        isCurrentlyActive
          ? 'Deactivate Category?'
          : 'Activate Category?'
      )
      .subscribe(confirmed => {

        if (!confirmed) {
          return;
        }

        this.updatingCategoryStatusId = category.id;

        this.categoryApiService
          .toggleCategoryStatus(category.id)
          .pipe(
            finalize(() => {
              this.updatingCategoryStatusId = null;
              this.cdr.markForCheck();
            })
          )
          .subscribe({

            next: (updatedCategory) => {

              // Update category without changing its position.
              this.categories = this.categories.map(item =>
                item.id === updatedCategory.id
                  ? updatedCategory
                  : item
              );

              this.popupService.showAlert(
                updatedCategory.is_active
                  ? 'Category activated successfully.'
                  : 'Category deactivated successfully.',
                'success'
              );

              this.cdr.markForCheck();
            },

            error: (error) => {

              console.error(
                'Failed to update category status:',
                error
              );

              this.popupService.showAlert(
                this.getApiErrorMessage(
                  error,
                  'Failed to update category status.'
                ),
                'error'
              );

            }

          });

      });

  }


  // ==========================================
  // API ERROR HANDLING
  // ==========================================

  private getApiErrorMessage(
    error: unknown,
    fallback: string
  ): string {

    if (error instanceof HttpErrorResponse) {

      const response = error.error as ApiErrorResponse | null;

      // Laravel validation errors.
      if (
        response?.errors &&
        typeof response.errors === 'object'
      ) {

        for (const value of Object.values(response.errors)) {

          if (Array.isArray(value)) {

            const validationMessage = value.find(
              item => typeof item === 'string'
            );

            if (typeof validationMessage === 'string') {
              return validationMessage;
            }

          }

        }

      }

      // Laravel response message.
      if (typeof response?.message === 'string') {
        return response.message;
      }

      if (error.status === 401) {
        return 'Your session has expired. Please log in again.';
      }

      if (error.status === 403) {
        return 'You do not have permission to manage categories.';
      }

    }

    return fallback;
  }

}