import {
  Component,
  OnInit,
  inject,
  DestroyRef,
  ChangeDetectorRef
} from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StoreSettingsService } from '../../../core/services/store-settings.service';
import { StoreSettings } from '../../../core/models/store-settings.model';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './header.html',
  styleUrl: './header.css'
})

export class HeaderComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly settingService = inject(StoreSettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  settings: StoreSettings | null = null;
  userName = 'Store Owner';
  userAvatar: string | null = null;

  ngOnInit(): void {
    this.loadCurrentUser();
    this.loadStoreSettings();
  }

  private loadStoreSettings(): void {
    this.settingService.getOrLoadSettings().subscribe({
      next: (settings) => {
        if (settings) {
          this.settings = settings;
        }
      },
      error: (error) => {
        console.error('Failed to load store settings:', error);
      }
    });
  }

private loadCurrentUser(): void {
  this.authService.currentUser$
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe(user => {
      this.userName = user?.name || 'Store Owner';
      this.userAvatar = user?.avatar || null;

      // Update the header immediately when user data changes
      this.cdr.detectChanges();
    });
}

  openProfile(): void {
    this.router.navigate(['/profile']);
  }
}
