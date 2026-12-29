import {
  Component,
  ElementRef,
  inject,
  OnInit,
  ViewChild,
  HostListener,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';

import {
  concat,
  finalize,
  last,
  Observable
} from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { User } from '../../../core/models/user.model';


@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.css'
})
export class ProfileComponent implements OnInit {

  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('photoInput')
  photoInput!: ElementRef<HTMLInputElement>;

  @ViewChild('avatarMenu')
  avatarMenu!: ElementRef<HTMLElement>;

  @ViewChild('avatarTrigger')
  avatarTrigger!: ElementRef<HTMLElement>;


  // ==========================================
  // PERSONAL INFORMATION
  // ==========================================

  firstName = '';
  lastName = '';
  email = '';
  phoneNumber = '';


  // ==========================================
  // AVATAR
  // ==========================================

  avatarPreview: string | null = null;
  selectedAvatarFile: File | null = null;

  avatarMenuOpen = false;
  removeAvatarRequested = false;
  avatarError = '';


  // ==========================================
  // PASSWORD
  // ==========================================

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';

  isSavingPassword = false;


  // ==========================================
  // MESSAGES AND LOADING
  // ==========================================

  profileMessage = '';
  passwordMessage = '';

  isSavingProfile = false;


  // ==========================================
  // CURRENT USER
  // ==========================================

  get user(): User | null {
    return this.authService.currentUser;
  }

  get canEditEmail(): boolean {
    return this.user?.role === 'Owner';
  }


  // ==========================================
  // LIFECYCLE
  // ==========================================

  ngOnInit(): void {
    this.loadUserData();
  }


  // ==========================================
  // LOAD USER DATA
  // ==========================================

  private loadUserData(): void {

    const user = this.user;

    if (!user) {
      return;
    }

    this.firstName = user.first_name ?? '';
    this.lastName = user.last_name ?? '';
    this.email = user.email ?? '';
    this.phoneNumber = user.phone_number ?? '';
  }


  // ==========================================
  // DISPLAY HELPERS
  // ==========================================

  get displayName(): string {
    return `${this.firstName} ${this.lastName}`.trim() || 'User';
  }

  get initials(): string {

    const first = this.firstName.charAt(0);
    const last = this.lastName.charAt(0);

    return (first + last).toUpperCase() || 'U';
  }

  get avatarSrc(): string | null {

    if (this.removeAvatarRequested) {
      return null;
    }

    return this.avatarPreview ?? this.user?.avatar ?? null;
  }


  // ==========================================
  // ERROR MESSAGE
  // ==========================================

  private getErrorMessage(
    error: unknown,
    fallback: string
  ): string {

    if (error instanceof HttpErrorResponse) {

      const validationErrors =
        error.error?.errors as Record<string, unknown> | undefined;

      if (validationErrors) {

        for (const value of Object.values(validationErrors)) {

          if (Array.isArray(value) && typeof value[0] === 'string') {
            return value[0];
          }

          if (typeof value === 'string') {
            return value;
          }
        }
      }

      const message = error.error?.message;

      if (typeof message === 'string' && message.trim()) {
        return message;
      }
    }

    return fallback;
  }


  // ==========================================
  // AVATAR MENU
  // ==========================================

  toggleAvatarMenu(): void {
    this.avatarMenuOpen = !this.avatarMenuOpen;
  }

  openFilePicker(): void {

    this.avatarMenuOpen = false;

    this.photoInput.nativeElement.click();
  }


  // ==========================================
  // SELECT AVATAR
  // ==========================================

  onPhotoSelected(event: Event): void {

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {

      this.avatarError =
        'Please select a JPG, PNG, or WEBP image.';

      input.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {

      this.avatarError =
        'Image size must not exceed 2 MB.';

      input.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {

      this.selectedAvatarFile = file;

      this.avatarPreview = reader.result as string;

      this.removeAvatarRequested = false;

      this.cdr.detectChanges();
      this.avatarError = '';
      this.profileMessage = '';
    };

    reader.onerror = () => {

      this.avatarError =
        'Could not read the selected image.';
    };

    reader.readAsDataURL(file);

    input.value = '';
  }


  // ==========================================
  // REMOVE AVATAR
  // ==========================================

  removePhoto(): void {

    this.avatarPreview = null;
    this.selectedAvatarFile = null;

    this.removeAvatarRequested = true;

    this.avatarMenuOpen = false;

    this.avatarError = '';
    this.profileMessage = '';
  }


  // ==========================================
  // DOCUMENT CLICK
  // ==========================================

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {

    if (!this.avatarMenuOpen) {
      return;
    }

    const target = event.target as Node;

    const clickedInsideMenu =
      this.avatarMenu?.nativeElement.contains(target);

    const clickedTrigger =
      this.avatarTrigger?.nativeElement.contains(target);

    if (!clickedInsideMenu && !clickedTrigger) {
      this.avatarMenuOpen = false;
    }
  }


  // ==========================================
  // PROFILE CHANGE CHECK
  // ==========================================

  get hasProfileChanges(): boolean {

    const user = this.user;

    if (!user) {
      return false;
    }

    const personalInfoChanged =
      this.firstName.trim() !== (user.first_name ?? '') ||
      this.lastName.trim() !== (user.last_name ?? '') ||
      this.phoneNumber.trim() !== (user.phone_number ?? '') ||
      (
        this.canEditEmail &&
        this.email.trim() !== (user.email ?? '')
      );

    return (
      personalInfoChanged ||
      this.selectedAvatarFile !== null ||
      this.removeAvatarRequested
    );
  }


  // ==========================================
  // SAVE PROFILE
  // ==========================================

  saveProfile(): void {

    const user = this.user;

    if (!user || !this.hasProfileChanges || this.isSavingProfile) {
      return;
    }

    const firstName = this.firstName.trim();
    const lastName = this.lastName.trim();
    const phoneNumber = this.phoneNumber.trim();
    const email = this.email.trim();

    if (!firstName || !lastName) {

      this.profileMessage =
        'First name and last name are required.';

      return;
    }

    if (phoneNumber.length > 15) {

      this.profileMessage =
        'Phone number cannot exceed 15 characters.';

      return;
    }

    if (this.canEditEmail) {

      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(email)) {

        this.profileMessage =
          'Please enter a valid email address.';

        return;
      }
    }


    // Prepare requests.
    const requests: Observable<User>[] = [];


    // Check personal information changes.
    const personalInfoChanged =
      firstName !== (user.first_name ?? '') ||
      lastName !== (user.last_name ?? '') ||
      phoneNumber !== (user.phone_number ?? '') ||
      (
        this.canEditEmail &&
        email !== (user.email ?? '')
      );


    // Update personal information.
    if (personalInfoChanged) {

      const payload = {
        first_name: firstName,
        last_name: lastName,
        phone_number: phoneNumber || null,
        ...(this.canEditEmail ? { email } : {})
      };

      requests.push(
        this.authService.updateOwnPersonalInfo(payload)
      );
    }


    // Upload new avatar.
    if (this.selectedAvatarFile) {

      requests.push(
        this.authService.updateAvatar(this.selectedAvatarFile)
      );
    }

    // Or remove existing avatar.
    else if (this.removeAvatarRequested) {

      requests.push(
        this.authService.removeAvatar()
      );
    }


    if (requests.length === 0) {
      return;
    }


    this.isSavingProfile = true;

    this.profileMessage = '';


    // Execute requests in sequence.
    concat(...requests)
      .pipe(
        last(),
        finalize(() => {
          this.isSavingProfile = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({

        next: () => {

          // AuthService already updated currentUser and localStorage.
          this.loadUserData();

          this.avatarPreview = null;
          this.selectedAvatarFile = null;

          this.removeAvatarRequested = false;

          this.avatarError = '';

          this.profileMessage =
            'Profile updated successfully.';

        },

        error: error => {

          console.error('PROFILE UPDATE ERROR:', error);

          this.profileMessage = this.getErrorMessage(
            error,
            'Failed to update profile. Please try again.'
          );
        }

      });
  }


  // ==========================================
  // PASSWORD VALIDATION
  // ==========================================

  get passwordMismatch(): boolean {

    return (
      this.confirmPassword.length > 0 &&
      this.newPassword !== this.confirmPassword
    );
  }

  get passwordFormValid(): boolean {

    return (
      this.currentPassword.length > 0 &&
      this.newPassword.length >= 8 &&
      this.confirmPassword.length > 0 &&
      this.newPassword === this.confirmPassword &&
      this.newPassword !== this.currentPassword
    );
  }

  get hasPasswordInput(): boolean {

    return !!(
      this.currentPassword ||
      this.newPassword ||
      this.confirmPassword
    );
  }

  get passwordTooShort(): boolean {

    return (
      this.newPassword.length > 0 &&
      this.newPassword.length < 8
    );
  }


  // ==========================================
  // UPDATE PASSWORD
  // ==========================================

  updatePassword(): void {

    if (!this.passwordFormValid || this.isSavingPassword) {
      return;
    }

    this.isSavingPassword = true;
    this.passwordMessage = '';

    this.authService.updateOwnPassword({

      current_password: this.currentPassword,

      password: this.newPassword,

      password_confirmation: this.confirmPassword

    })
    .pipe(
      finalize(() => {
        this.isSavingPassword = false;
      })
    )
    .subscribe({

      next: () => {

        this.currentPassword = '';
        this.newPassword = '';
        this.confirmPassword = '';

        this.passwordMessage =
          'Password updated successfully.';

      },

      error: error => {

        console.error('PASSWORD UPDATE ERROR:', error);

        this.passwordMessage = this.getErrorMessage(
          error,
          'Failed to update password. Please try again.'
        );
      }

    });
  }

}