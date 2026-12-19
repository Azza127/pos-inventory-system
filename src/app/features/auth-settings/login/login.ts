import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  email = '';
  password = '';
  showPassword = false;
  errorMessage = '';
  isLoading = false;

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  login(): void {
    this.errorMessage = '';
    const email = this.email.trim();
    const password = this.password;

    if (!email) {
      this.errorMessage = 'Please enter your email.';
      return;
    }

    if (!password) {
      this.errorMessage = 'Please enter your password.';
      return;
    }

    this.isLoading = true;
    this.authService.login(email, password).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },

      error: (error: HttpErrorResponse) => {
        this.isLoading = false;
        if (error.status === 401) {
          this.errorMessage = 'Invalid email or password.';
        } else if (error.status === 422) {
          this.errorMessage = 'Please check your email and password.';
        } else if (error.status === 0) {
          this.errorMessage = 'Unable to connect to the server.';
        } else {
          this.errorMessage =  error.error?.message || 'Something went wrong. Please try again.';
        }
        console.error('LOGIN ERROR:', error);
      }
    });
  }
}