import { Component, inject } from '@angular/core';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  NavigationEnd
} from '@angular/router';

import { CommonModule } from '@angular/common';
import { filter } from 'rxjs';

import { PopupService } from '../../../core/services/popup.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css'
})

export class SidebarComponent {

  // SERVICES
  private readonly popupService = inject(PopupService);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  userRole = 'Employee';
  currentPageTitle = 'Dashboard';

  // CONSTRUCTOR
  constructor() {

    const user = localStorage.getItem('currentUser');

    if (user) {
      try {
        const currentUser = JSON.parse(user);
        this.userRole = currentUser.role || 'Employee';

      } catch (e) {
        this.popupService.showAlert(
          'Error parsing current user in sidebar',
          'error'
        );
      }
    }

    // Update page title whenever the route changes
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd)
      )
      .subscribe((event) => {

        const navigationEnd = event as NavigationEnd;

        this.updatePageTitle(
          navigationEnd.urlAfterRedirects
        );

      });

    // Set initial page title
    this.updatePageTitle(this.router.url);
  }


  // LOGOUT
  logout(): void {

    this.popupService
      .showConfirm(
        'Are you sure you want to logout?',
        'logout'
      )
      .subscribe({

        next: (confirmed) => {

          if (!confirmed) {
            return;
          }

          this.authService.logout().subscribe({

            next: () => {
              this.router.navigate(['/login']);
            },

            error: (error) => {

              console.error('LOGOUT ERROR:', error);

              this.popupService.showAlert(
                'Unable to log out. Please try again.',
                'error'
              );
            }
          });
        }
      });
  }


  // UPDATE CURRENT PAGE TITLE
  private updatePageTitle(url: string): void {

    const path = url
      .split('?')[0]
      .split('#')[0]
      .replace(/^\/+/, '')
      .split('/')[0];

    const pageTitles: { [key: string]: string } = {

      dashboard: 'Dashboard',
      inventory: 'Inventory',
      categories: 'Categories',
      products: 'Inventory',
      'purchase-invoices': 'Purchase Invoices',
      pos: 'Sales (POS)',
      sales: 'Sales (POS)',
      customers: 'Customers',
      accounts: 'Accounts',
      treasury: 'Treasury',
      'cash-movements': 'Cash Movements',
      orders: 'Orders',
      returns: 'Returns',
      reports: 'Reports',
      'team-members': 'Users',
      'activity-logs': 'Activity Logs',
      'store-settings': 'Settings',
      attendance: 'Attendance'
    };

    this.currentPageTitle = pageTitles[path] || '';
  }
}