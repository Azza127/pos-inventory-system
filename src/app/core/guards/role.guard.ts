import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PopupService } from '../services/popup.service';
import { AuthService } from '../services/auth.service';

export const roleGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const popupService = inject(PopupService);
  const authService = inject(AuthService);

  // Get the authenticated user from AuthService
  const currentUser = authService.currentUser;

  if (!currentUser) {
    return router.createUrlTree(['/login']);
  }

  // Normalize current user role
  const currentRole = String(currentUser.role ?? '')
    .trim()
    .toLowerCase();

  // Get allowed roles from route configuration
  const allowedRoles = route.data?.['roles'] as string[] | undefined;

  // Allow access if no roles are specified
  if (!allowedRoles || allowedRoles.length === 0) {
    return true;
  }

  // Check whether the current role is allowed
  const hasPermission = allowedRoles.some(
    role => role.trim().toLowerCase() === currentRole
  );

  if (hasPermission) {
    return true;
  }

  popupService.showAlert(
    'You do not have permission to access this page.',
    'error',
    'Access Denied'
  );

  return router.createUrlTree(['/dashboard']);
};