import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnDestroy, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { passwordRequirements } from './core/password-policy';
import { AuthMode, DemoAccount, Language } from './storefront.models';

export interface LoginFormState {
  email: string;
  password: string;
}

export interface RegisterFormState {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: 'customer' | 'seller';
  storeName: string;
  city: string;
  region: string;
  country: string;
  acceptTerms: boolean;
}

export interface ResetPasswordFormState {
  password: string;
  confirmPassword: string;
}

@Component({
  selector: 'app-auth-form',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet],
  templateUrl: './auth-form.component.html',
  styleUrl: './auth-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthFormComponent implements OnDestroy {
  @Input({ required: true }) language!: Language;
  @Input({ required: true }) authMode!: AuthMode;
  @Input({ required: true }) authLoading = false;
  @Input() authError = '';
  @Input() authSuccess = '';
  @Input() authActionUrl = '';
  @Input() demoAccounts: DemoAccount[] = [];
  @Input({ required: true }) showPassword = false;
  @Input({ required: true }) rememberMe = true;
  @Input({ required: true }) loginForm!: LoginFormState;
  @Input({ required: true }) registerForm!: RegisterFormState;
  @Input({ required: true }) forgotEmail = '';
  @Input() hasResetToken = false;
  @Input({ required: true }) resetForm!: ResetPasswordFormState;
  @Input() linkPassword = '';
  @Input() emailPrefilled = false;
  @Input() verificationEmail = '';
  @Input() verificationCode = '';
  @Input() resending = false;
  @Input() set resendAvailableAt(deadline: number) {
    clearTimeout(this.countdown);
    const update = () => {
      const remaining = deadline - Date.now();
      this.resendSeconds.set(Math.max(0, Math.ceil(remaining / 1000)));
      if (remaining > 0) this.countdown = setTimeout(update, Math.min(remaining, 1000));
    };
    update();
  }

  @Output() readonly navigateHome = new EventEmitter<void>();
  @Output() readonly switchAuth = new EventEmitter<AuthMode>();
  @Output() readonly submitLogin = new EventEmitter<void>();
  @Output() readonly loginAsDemo = new EventEmitter<DemoAccount['role']>();
  @Output() readonly submitRegister = new EventEmitter<void>();
  @Output() readonly submitForgotPassword = new EventEmitter<void>();
  @Output() readonly submitResetPassword = new EventEmitter<void>();
  @Output() readonly submitVerifyEmail = new EventEmitter<void>();
  @Output() readonly resendVerification = new EventEmitter<void>();
  @Output() readonly openAuthAction = new EventEmitter<void>();
  @Output() readonly showPasswordChange = new EventEmitter<boolean>();
  @Output() readonly rememberMeChange = new EventEmitter<boolean>();
  @Output() readonly forgotEmailChange = new EventEmitter<string>();
  @Output() readonly linkPasswordChange = new EventEmitter<string>();
  @Output() readonly verificationEmailChange = new EventEmitter<string>();
  @Output() readonly verificationCodeChange = new EventEmitter<string>();

  readonly passwordRequirements = passwordRequirements;
  readonly resendSeconds = signal(0);
  private countdown?: ReturnType<typeof setTimeout>;
  editingEmail = false;

  ngOnDestroy(): void {
    clearTimeout(this.countdown);
  }

  changeVerificationEmail(): void {
    this.editingEmail = true;
    this.verificationEmailChange.emit('');
    this.verificationCodeChange.emit('');
  }

  copy(en: string, fr: string): string {
    return this.language === 'fr' ? fr : en;
  }
}
