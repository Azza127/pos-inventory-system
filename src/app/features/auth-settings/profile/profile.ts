import { Component, ElementRef, inject, OnInit, OnDestroy, ViewChild, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.css'
})
export class ProfileComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);

  @ViewChild('photoInput') photoInput!: ElementRef<HTMLInputElement>;
  @ViewChild('avatarMenu') avatarMenu!: ElementRef<HTMLElement>;
  @ViewChild('avatarTrigger') avatarTrigger!: ElementRef<HTMLElement>;

  firstName = '';
  lastName = '';

  avatarPreview: string | null = null;
  avatarMenuOpen = false;
  removeAvatarRequested = false;
  avatarError = '';

  currentPassword = '';
  newPassword = '';
  confirmPassword = '';

  profileMessage = '';
  passwordMessage = '';

  isSavingProfile = false;

  get user() {
    return this.authService.currentUser;
  }

  ngOnInit(): void {
    this.loadUserData();
  }

  private loadUserData(): void {
    const user = this.user;

    if (!user) return;

    this.firstName = user.first_name ?? '';
    this.lastName = user.last_name ?? '';
  }

  get displayName(): string {
    return `${this.firstName} ${this.lastName}`.trim() || 'User';
  }

  get initials(): string {
    const first = this.firstName.charAt(0);
    const last = this.lastName.charAt(0);

    return (first + last).toUpperCase() || 'U';
  }

  get avatarSrc(): string | null {
    if (this.removeAvatarRequested) return null;

    return this.avatarPreview ?? this.user?.avatar ?? null;
  }

  toggleAvatarMenu(): void {
    this.avatarMenuOpen = !this.avatarMenuOpen;
  }

  openFilePicker(): void {
    this.avatarMenuOpen = false;
    this.photoInput.nativeElement.click();
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.type)) {
      this.avatarError = 'Please select a JPG, PNG, or WEBP image.';
      input.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      this.avatarError = 'Image size must not exceed 2 MB.';
      input.value = '';
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      this.avatarPreview = reader.result as string;
      this.removeAvatarRequested = false;
      this.avatarError = '';
      this.profileMessage = '';
    };

    reader.onerror = () => {
      this.avatarError = 'Could not read the selected image.';
    };

    reader.readAsDataURL(file);
    input.value = '';
  }

  removePhoto(): void {
    this.avatarPreview = null;
    this.removeAvatarRequested = true;
    this.avatarMenuOpen = false;
    this.avatarError = '';
    this.profileMessage = '';
  }

  get hasProfileChanges(): boolean {
    const user = this.user;

    if (!user) return false;

    return (
      this.firstName.trim() !== (user.first_name ?? '') ||
      this.lastName.trim() !== (user.last_name ?? '') ||
      this.avatarPreview !== null ||
      this.removeAvatarRequested
    );
  }

  @HostListener('document:click', ['$event'])
onDocumentClick(event: MouseEvent): void {
  if (!this.avatarMenuOpen) return;

  const target = event.target as Node;

  const clickedInsideMenu =
    this.avatarMenu?.nativeElement.contains(target);

  const clickedTrigger =
    this.avatarTrigger?.nativeElement.contains(target);

  if (!clickedInsideMenu && !clickedTrigger) {
    this.avatarMenuOpen = false;
  }
}

  saveProfile(): void {
    const user = this.user;

    if (!user || !this.hasProfileChanges) return;

    if (!this.firstName.trim() || !this.lastName.trim()) {
      this.profileMessage = 'First name and last name are required.';
      return;
    }

    this.isSavingProfile = true;

    // Temporary frontend-only update until the profile API is connected.
    this.authService.updateCurrentUser({
      first_name: this.firstName.trim(),
      last_name: this.lastName.trim(),
      name: `${this.firstName.trim()} ${this.lastName.trim()}`,
      avatar: this.removeAvatarRequested
        ? null
        : this.avatarPreview ?? user.avatar ?? null
    });

    this.avatarPreview = null;
    this.removeAvatarRequested = false;
    this.profileMessage = 'Updated locally. Connect the profile API to save permanently.';
    this.isSavingProfile = false;
  }

  get passwordMismatch(): boolean {
    return (
      this.confirmPassword.length > 0 &&
      this.newPassword !== this.confirmPassword
    );
  }

  get passwordFormValid(): boolean {
    return (
      this.currentPassword.trim().length > 0 &&
      this.newPassword.trim().length >= 8 &&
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
    return this.newPassword.length > 0 && this.newPassword.length < 8;
  }

  ngOnDestroy(): void {
    // No object URLs are created in this component.
  }
}
