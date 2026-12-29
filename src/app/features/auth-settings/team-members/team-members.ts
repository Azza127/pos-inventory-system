
import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  ChangeDetectorRef,
  HostListener
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs';

import {
  TeamMember,
  ManagedTeamRole,
  CreateTeamMemberPayload,
  UpdateTeamMemberPayload
} from '../../../core/models/team-member.model';

import { TeamMemberService } from '../../../core/services/team-member.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopupService } from '../../../core/services/popup.service';


interface TeamMemberForm {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  password: string;
  password_confirmation: string;
  role: ManagedTeamRole;
}


@Component({
  selector: 'app-team-members',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './team-members.html',
  styleUrl: './team-members.css'
})
export class TeamMembers implements OnInit, OnDestroy {

  private readonly teamMemberService = inject(TeamMemberService);
  private readonly authService = inject(AuthService);
  private readonly popupService = inject(PopupService);
  private readonly cdr = inject(ChangeDetectorRef);

  users: TeamMember[] = [];
  trashedUsers: TeamMember[] = [];

  activeTab: 'members' | 'trash' = 'members';

  showModal = false;
  isEditMode = false;
  isSaving = false;

  isLoadingUsers = false;
  isLoadingMoreUsers = false;

  isLoadingTrash = false;
  isLoadingMoreTrash = false;

  selectedUserId: string | null = null;

  // Active users pagination
  currentUsersPage = 0;
  lastUsersPage = 1;
  totalUsers = 0;

  // Trash pagination
  currentTrashPage = 0;
  lastTrashPage = 1;
  totalTrashedUsers = 0;

  // Live countdown
  private currentTime = Date.now();
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  // Custom dropdowns
  openRoleDropdownId: string | null = null;
  isAddRoleDropdownOpen = false;

  userForm: TeamMemberForm = this.createEmptyForm();


  // ==========================================
  // LIFECYCLE
  // ==========================================

  ngOnInit(): void {
    this.startCountdown();
    this.loadUsers();
    this.loadTrash();
  }

  ngOnDestroy(): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private startCountdown(): void {
    this.countdownTimer = setInterval(() => {
      this.currentTime = Date.now();
      this.cdr.markForCheck();
    }, 1000);
  }


  // ==========================================
  // FORM
  // ==========================================

  private createEmptyForm(): TeamMemberForm {
    return {
      first_name: '',
      last_name: '',
      email: '',
      phone_number: '',
      password: '',
      password_confirmation: '',
      role: 'employee'
    };
  }


  // ==========================================
  // CURRENT USER AND PERMISSIONS
  // ==========================================

  getCurrentUser() {
    return this.authService.currentUser;
  }

  // ==========================================
  // CURRENT OWNER ROW
  // Add the logged-in Owner to the frontend list.
  // Backend users API returns Managers and Employees only.
  // ==========================================

  private getCurrentOwnerMember(): TeamMember | null {

    const currentUser = this.getCurrentUser();

    if (
      !currentUser ||
      currentUser.role?.toLowerCase() !== 'owner'
    ) {
      return null;
    }

    return {
      id: String(currentUser.id),

      first_name: currentUser.first_name ?? '',
      last_name: currentUser.last_name ?? '',

      email: currentUser.email ?? currentUser.username ?? '',

      phone_number: currentUser.phone_number ?? null,
      avatar: currentUser.avatar ?? null,

      role: 'owner',
      roles: ['owner'],

      is_active: currentUser.status === 'Active',
      deleted_at: null
    };
  }

  getCurrentRole(): string | null {
    return this.getCurrentUser()?.role ?? null;
  }

  canManageTeam(): boolean {
    return this.getCurrentRole()?.toLowerCase() === 'owner';
  }

  isOwnAccount(user: TeamMember): boolean {
    const currentUser = this.getCurrentUser();

    return !!currentUser &&
      String(currentUser.id) === String(user.id);
  }

  canEditUser(user: TeamMember): boolean {
    return this.canManageTeam() &&
      !this.isOwnAccount(user) &&
      user.role !== 'owner';
  }

  canDeleteUser(user: TeamMember): boolean {
    return this.canEditUser(user);
  }

  canChangeRole(user: TeamMember): boolean {
    return this.canEditUser(user);
  }

  canChangeStatus(user: TeamMember): boolean {
    return this.canEditUser(user);
  }


  // ==========================================
  // CUSTOM DROPDOWNS
  // ==========================================

  toggleRoleDropdown(userId: string): void {
    this.isAddRoleDropdownOpen = false;

    this.openRoleDropdownId =
      this.openRoleDropdownId === userId ? null : userId;
  }

  selectRole(user: TeamMember, newRole: ManagedTeamRole): void {
    this.openRoleDropdownId = null;
    this.changeRole(user, newRole);
  }

  toggleAddRoleDropdown(): void {
    this.openRoleDropdownId = null;
    this.isAddRoleDropdownOpen = !this.isAddRoleDropdownOpen;
  }

  selectAddRole(role: ManagedTeamRole): void {
    this.userForm.role = role;
    this.isAddRoleDropdownOpen = false;
    this.cdr.markForCheck();
  }

  @HostListener('document:click')
  closeDropdowns(): void {
    this.openRoleDropdownId = null;
    this.isAddRoleDropdownOpen = false;
  }


  // ==========================================
  // ALERTS AND ERRORS
  // ==========================================

  showAlert(
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'warning',
    title?: string
  ): void {
    this.popupService.showAlert(message, type, title);
  }

  private getErrorMessage(
    error: unknown,
    fallback: string
  ): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;

      if (typeof message === 'string' && message.trim()) {
        return message;
      }
    }

    return fallback;
  }


  // ==========================================
  // LOAD FIRST PAGE - ACTIVE USERS
  // ==========================================

  loadUsers(): void {
    this.users = [];
    this.currentUsersPage = 0;
    this.lastUsersPage = 1;
    this.totalUsers = 0;

    this.isLoadingUsers = true;
    this.isLoadingMoreUsers = false;

    this.teamMemberService.getUsers(1)
      .pipe(
        finalize(() => {
          this.isLoadingUsers = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: page => {

          const owner = this.getCurrentOwnerMember();

          // Avoid duplicates if the API ever returns the Owner.
          const apiUsers = page.users.filter(
            user => !owner || String(user.id) !== String(owner.id)
          );

          // Show the logged-in Owner as the first row.
          this.users = owner
            ? [owner, ...apiUsers]
            : apiUsers;

          this.currentUsersPage = page.currentPage;
          this.lastUsersPage = page.lastPage;

          // Include the Owner in the displayed total.
          this.totalUsers = page.total + (owner ? 1 : 0);

          this.cdr.markForCheck();
        },

        error: error => {
          console.error('Failed to load team members:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to load team members.'
            ),
            'error'
          );
        }
      });
  }


  // ==========================================
  // LOAD MORE ACTIVE USERS
  // ==========================================

  loadMoreUsers(): void {
    if (
      this.isLoadingUsers ||
      this.isLoadingMoreUsers ||
      this.currentUsersPage >= this.lastUsersPage ||
      !this.canManageTeam()
    ) {
      return;
    }

    const nextPage = this.currentUsersPage + 1;

    this.isLoadingMoreUsers = true;

    this.teamMemberService.getUsers(nextPage)
      .pipe(
        finalize(() => {
          this.isLoadingMoreUsers = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: page => {
          const existingIds = new Set(
            this.users.map(user => user.id)
          );

          const newUsers = page.users.filter(
            user => !existingIds.has(user.id)
          );

          this.users = [...this.users, ...newUsers];

          this.currentUsersPage = page.currentPage;
          this.lastUsersPage = page.lastPage;

          // Keep the Owner included after loading more pages.
          const ownerIsDisplayed = this.users.some(
            user => user.role === 'owner' && this.isOwnAccount(user)
          );

          this.totalUsers = page.total + (ownerIsDisplayed ? 1 : 0);

          this.cdr.markForCheck();
        },

        error: error => {
          console.error('Failed to load more team members:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to load more team members.'
            ),
            'error'
          );
        }
      });
  }


  // ==========================================
  // LOAD FIRST PAGE - TRASH
  // ==========================================

  loadTrash(): void {
    this.trashedUsers = [];
    this.currentTrashPage = 0;
    this.lastTrashPage = 1;
    this.totalTrashedUsers = 0;

    this.isLoadingTrash = true;
    this.isLoadingMoreTrash = false;

    this.teamMemberService.getTrashedUsers(1)
      .pipe(
        finalize(() => {
          this.isLoadingTrash = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: page => {
          this.trashedUsers = page.users;
          this.currentTrashPage = page.currentPage;
          this.lastTrashPage = page.lastPage;
          this.totalTrashedUsers = page.total;

          this.cdr.markForCheck();
        },

        error: error => {
          console.error('Failed to load deleted accounts:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to load deleted accounts.'
            ),
            'error'
          );
        }
      });
  }


  // ==========================================
  // LOAD MORE TRASH
  // ==========================================

  loadMoreTrash(): void {
    if (
      this.isLoadingTrash ||
      this.isLoadingMoreTrash ||
      this.currentTrashPage >= this.lastTrashPage ||
      !this.canManageTeam()
    ) {
      return;
    }

    const nextPage = this.currentTrashPage + 1;

    this.isLoadingMoreTrash = true;

    this.teamMemberService.getTrashedUsers(nextPage)
      .pipe(
        finalize(() => {
          this.isLoadingMoreTrash = false;
          this.cdr.markForCheck();
        })
      )
      .subscribe({
        next: page => {
          const existingIds = new Set(
            this.trashedUsers.map(user => user.id)
          );

          const newUsers = page.users.filter(
            user => !existingIds.has(user.id)
          );

          this.trashedUsers = [
            ...this.trashedUsers,
            ...newUsers
          ];

          this.currentTrashPage = page.currentPage;
          this.lastTrashPage = page.lastPage;
          this.totalTrashedUsers = page.total;

          this.cdr.markForCheck();
        },

        error: error => {
          console.error('Failed to load more deleted accounts:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to load more deleted accounts.'
            ),
            'error'
          );
        }
      });
  }


  // ==========================================
  // INFINITE SCROLL EVENTS
  // ==========================================

  onMembersScroll(event: Event): void {
    const element = event.target as HTMLElement;

    const distanceFromBottom =
      element.scrollHeight -
      element.scrollTop -
      element.clientHeight;

    if (distanceFromBottom <= 120) {
      this.loadMoreUsers();
    }
  }

  onTrashScroll(event: Event): void {
    const element = event.target as HTMLElement;

    const distanceFromBottom =
      element.scrollHeight -
      element.scrollTop -
      element.clientHeight;

    if (distanceFromBottom <= 120) {
      this.loadMoreTrash();
    }
  }


  // ==========================================
  // TABS
  // ==========================================

  setActiveTab(tab: 'members' | 'trash'): void {
    if (!this.canManageTeam()) {
      return;
    }

    this.activeTab = tab;
    this.closeDropdowns();

    if (tab === 'members') {
      this.loadUsers();
    } else {
      this.loadTrash();
    }
  }


  // ==========================================
  // DISPLAY HELPERS
  // ==========================================

  getFullName(user: TeamMember): string {
    return `${user.first_name} ${user.last_name}`.trim();
  }

  getInitial(user: TeamMember): string {
    return user.first_name?.charAt(0).toUpperCase() || '?';
  }

  getRoleLabel(role: string): string {
    return role.charAt(0).toUpperCase() + role.slice(1);
  }

  getStatusLabel(user: TeamMember): string {
    return user.is_active ? 'Active' : 'Inactive';
  }

  private updateUserInList(updatedUser: TeamMember): void {
    this.users = this.users.map(user =>
      user.id === updatedUser.id ? updatedUser : user
    );

    this.cdr.markForCheck();
  }


  // ==========================================
  // LIVE 24-HOUR COUNTDOWN
  // ==========================================

  getRemainingTime(deletedAt: string | null): string {
    if (!deletedAt) {
      return 'Unavailable';
    }

    const deletedTime = new Date(deletedAt).getTime();

    if (Number.isNaN(deletedTime)) {
      return 'Unavailable';
    }

    const remaining =
      deletedTime + (24 * 60 * 60 * 1000) - this.currentTime;

    if (remaining <= 0) {
      return 'Expired — awaiting permanent deletion';
    }

    const totalSeconds = Math.ceil(remaining / 1000);

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor(
      (totalSeconds % 3600) / 60
    );

    const seconds = totalSeconds % 60;

    return `${hours}h ${minutes}m ${seconds}s remaining`;
  }


  // ==========================================
  // ADD MEMBER MODAL
  // ==========================================

  openAddModal(): void {
    if (!this.canManageTeam()) {
      this.showAlert(
        'Only the Owner can add team members.',
        'error',
        'Access Denied'
      );
      return;
    }

    this.closeDropdowns();

    this.isEditMode = false;
    this.selectedUserId = null;
    this.userForm = this.createEmptyForm();
    this.showModal = true;
  }


  // ==========================================
  // EDIT MEMBER MODAL
  // ==========================================

  openEditModal(user: TeamMember): void {
    if (!this.canEditUser(user)) {
      this.showAlert(
        'You cannot edit this account.',
        'error',
        'Access Denied'
      );
      return;
    }

    this.closeDropdowns();

    this.isEditMode = true;
    this.selectedUserId = user.id;

    this.userForm = {
      first_name: user.first_name,
      last_name: user.last_name,
      email: user.email,
      phone_number: user.phone_number ?? '',
      password: '',
      password_confirmation: '',
      role: user.role === 'manager' ? 'manager' : 'employee'
    };

    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.isEditMode = false;
    this.selectedUserId = null;
    this.isSaving = false;
    this.isAddRoleDropdownOpen = false;
    this.userForm = this.createEmptyForm();
  }


  // ==========================================
  // SAVE MEMBER
  // ==========================================

  saveUser(): void {
    if (!this.canManageTeam()) {
      this.showAlert(
        'Only the Owner can manage team members.',
        'error'
      );
      return;
    }

    const firstName = this.userForm.first_name.trim();
    const lastName = this.userForm.last_name.trim();
    const email = this.userForm.email.trim();
    const phoneNumber = this.userForm.phone_number.trim();

    if (!firstName || !lastName || !email) {
      this.showAlert('Please fill all required fields.');
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      this.showAlert('Please enter a valid email address.');
      return;
    }

    if (phoneNumber.length > 15) {
      this.showAlert(
        'Phone number cannot exceed 15 characters.'
      );
      return;
    }

    if (this.isSaving) {
      return;
    }

    if (this.isEditMode) {
      this.updateExistingUser(
        firstName,
        lastName,
        email,
        phoneNumber
      );
      return;
    }

    this.createNewUser(
      firstName,
      lastName,
      email,
      phoneNumber
    );
  }


  // ==========================================
  // CREATE USER
  // ==========================================

  private createNewUser(
    firstName: string,
    lastName: string,
    email: string,
    phoneNumber: string
  ): void {

    const password = this.userForm.password;
    const confirmation = this.userForm.password_confirmation;

    if (!password || !confirmation) {
      this.showAlert(
        'Password and confirmation are required.'
      );
      return;
    }

    if (password.length < 8) {
      this.showAlert(
        'Password must be at least 8 characters.'
      );
      return;
    }

    if (password !== confirmation) {
      this.showAlert(
        'Password confirmation does not match.'
      );
      return;
    }

    const payload: CreateTeamMemberPayload = {
      first_name: firstName,
      last_name: lastName,
      email,
      phone_number: phoneNumber || null,
      password,
      password_confirmation: confirmation,
      role: this.userForm.role
    };

    this.isSaving = true;

    this.teamMemberService.createUser(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeModal();

        // The newly created account is at the top of the list.
        this.loadUsers();

        this.showAlert(
          'Team member created successfully.',
          'success'
        );
      },

      error: error => {
        this.isSaving = false;

        console.error('CREATE TEAM MEMBER ERROR:', error);

        this.showAlert(
          this.getErrorMessage(
            error,
            'Failed to create team member.'
          ),
          'error'
        );
      }
    });
  }


  // ==========================================
  // UPDATE USER
  // ==========================================

  private updateExistingUser(
    firstName: string,
    lastName: string,
    email: string,
    phoneNumber: string
  ): void {

    if (!this.selectedUserId) {
      return;
    }

    const targetUser = this.users.find(
      user => user.id === this.selectedUserId
    );

    if (!targetUser || !this.canEditUser(targetUser)) {
      this.showAlert(
        'You cannot edit this account.',
        'error'
      );
      return;
    }

    const payload: UpdateTeamMemberPayload = {
      first_name: firstName,
      last_name: lastName,
      email,
      phone_number: phoneNumber || null
    };

    this.isSaving = true;

    this.teamMemberService.updatePersonalInfo(
      this.selectedUserId,
      payload
    ).subscribe({
      next: updatedUser => {
        this.isSaving = false;
        this.closeModal();

        this.updateUserInList(updatedUser);

        this.showAlert(
          'Team member updated successfully.',
          'success'
        );
      },

      error: error => {
        this.isSaving = false;

        console.error('UPDATE TEAM MEMBER ERROR:', error);

        this.showAlert(
          this.getErrorMessage(
            error,
            'Failed to update team member.'
          ),
          'error'
        );
      }
    });
  }


  // ==========================================
  // CHANGE ROLE
  // ==========================================

  changeRole(
    user: TeamMember,
    newRole: ManagedTeamRole
  ): void {

    if (!this.canChangeRole(user)) {
      this.showAlert(
        'You cannot change this account role.',
        'error'
      );
      return;
    }

    if (user.role === newRole) {
      return;
    }

    this.popupService.showConfirm(
      `Change ${this.getFullName(user)} role to ${this.getRoleLabel(newRole)}?`,
      'Change Member Role'
    ).subscribe(confirmed => {

      if (!confirmed) {
        return;
      }

      this.teamMemberService.changeRole(
        user.id,
        newRole
      ).subscribe({
        next: updatedUser => {
          this.updateUserInList(updatedUser);

          this.showAlert(
            'Member role updated successfully.',
            'success'
          );
        },

        error: error => {
          console.error('CHANGE ROLE ERROR:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to change member role.'
            ),
            'error'
          );
        }
      });
    });
  }


  // ==========================================
  // CHANGE STATUS
  // ==========================================

  toggleStatus(user: TeamMember): void {

    if (!this.canChangeStatus(user)) {
      this.showAlert(
        'You cannot change this account status.',
        'error'
      );
      return;
    }

    const nextStatus = user.is_active
      ? 'Inactive'
      : 'Active';

    this.popupService.showConfirm(
      `Change ${this.getFullName(user)} status to ${nextStatus}?`,
      'Change Member Status'
    ).subscribe(confirmed => {

      if (!confirmed) {
        return;
      }

      this.teamMemberService.toggleStatus(user.id).subscribe({
        next: updatedUser => {
          this.updateUserInList(updatedUser);

          this.showAlert(
            'Member status updated successfully.',
            'success'
          );
        },

        error: error => {
          console.error('TOGGLE STATUS ERROR:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to change member status.'
            ),
            'error'
          );
        }
      });
    });
  }


  // ==========================================
  // SOFT DELETE
  // ==========================================

  deleteUser(user: TeamMember): void {

    if (!this.canDeleteUser(user)) {
      this.showAlert(
        'You cannot delete this account.',
        'error',
        'Access Denied'
      );
      return;
    }

    this.popupService.showConfirm(
      `Move ${this.getFullName(user)} to Trash? The account can be restored within 24 hours.`,
      'Move Account to Trash'
    ).subscribe(confirmed => {

      if (!confirmed) {
        return;
      }

      this.teamMemberService.deleteUser(user.id).subscribe({
        next: () => {
          this.loadUsers();
          this.loadTrash();

          this.showAlert(
            'Account moved to Trash successfully.',
            'success'
          );
        },

        error: error => {
          console.error('DELETE TEAM MEMBER ERROR:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to move account to Trash.'
            ),
            'error'
          );
        }
      });
    });
  }


  // ==========================================
  // RESTORE
  // ==========================================

  restoreUser(user: TeamMember): void {

    if (!this.canManageTeam()) {
      this.showAlert(
        'Only the Owner can restore accounts.',
        'error'
      );
      return;
    }

    this.popupService.showConfirm(
      `Restore ${this.getFullName(user)}?`,
      'Restore Account'
    ).subscribe(confirmed => {

      if (!confirmed) {
        return;
      }

      this.teamMemberService.restoreUser(user.id).subscribe({
        next: () => {
          this.loadUsers();
          this.loadTrash();

          this.showAlert(
            'Account restored successfully.',
            'success'
          );
        },

        error: error => {
          console.error('RESTORE TEAM MEMBER ERROR:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to restore account.'
            ),
            'error'
          );

          this.loadTrash();
        }
      });
    });
  }


  // ==========================================
  // FORCE DELETE
  // ==========================================

  forceDeleteUser(user: TeamMember): void {

    if (!this.canManageTeam()) {
      this.showAlert(
        'Only the Owner can permanently delete accounts.',
        'error'
      );
      return;
    }

    this.popupService.showConfirm(
      `Permanently delete ${this.getFullName(user)}? This action cannot be undone and the email address will become available again.`,
      'Permanently Delete Account'
    ).subscribe(confirmed => {

      if (!confirmed) {
        return;
      }

      this.teamMemberService.forceDeleteUser(user.id).subscribe({
        next: () => {
          this.loadTrash();

          this.showAlert(
            'Account permanently deleted successfully.',
            'success'
          );
        },

        error: error => {
          console.error('FORCE DELETE TEAM MEMBER ERROR:', error);

          this.showAlert(
            this.getErrorMessage(
              error,
              'Failed to permanently delete account.'
            ),
            'error'
          );

          this.loadTrash();
        }
      });
    });
  }

}
