import type { HttpErrorResponse } from '@angular/common/http';
import type { ChangeDetectorRef, DestroyRef } from '@angular/core';
import type { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import type { AuthService } from './core/auth.service';
import type { CommerceService } from './core/commerce.service';
import { isValidNewPassword, passwordRequirements } from './core/password-policy';
import type { StoreService } from './core/store.service';
import type { AccountProfile, AuthMode, DemoAccount, Page } from './storefront.models';

/** The auth/account workflows depend on this explicit shell contract, not on the component class. */
export interface AuthActionsContext {
  auth: Pick<AuthService, 'login' | 'demoLogin' | 'register' | 'forgotPassword' | 'resetPassword' | 'markSignedOut' | 'verifyEmail' | 'resendVerification' | 'resendAvailableAt' | 'logout' | 'replaceUser' | 'sessionVersion' | 'sessionChanged$'>;
  commerce: Pick<CommerceService, 'updateProfile'>;
  store: Pick<StoreService, 'toggleFavorite'>;
  cdr: Pick<ChangeDetectorRef, 'markForCheck'>;
  destroyRef: DestroyRef;
  router: Pick<Router, 'navigateByUrl'>;
  document: Pick<Document, 'getElementById'>;
  currentPage: Page;
  authLoading: boolean;
  resending: boolean;
  authError: string;
  authSuccess: string;
  authActionUrl: string;
  showPassword: boolean;
  linkPassword: string;
  verificationEmail: string;
  verificationCode: string;
  loginForm: { email: string; password: string };
  rememberMe: boolean;
  checkoutForm: { name: string; email: string };
  registerForm: { name: string; email: string; password: string; confirmPassword: string; role: 'customer' | 'seller'; storeName: string; city: string; region: string; country: string; acceptTerms: boolean };
  forgotEmail: string;
  resetToken: string;
  resetForm: { password: string; confirmPassword: string };
  profileLoading: boolean;
  profileError: string;
  profileSuccess: string;
  profileForm: { name: string; bio: string; city: string; region: string; country: string };
  accountProfile: AccountProfile | null;
  copy(english: string, french: string): string;
  tr(key: string): string;
  apiError(error: HttpErrorResponse, fallback: string): string;
  handleUnauthorized(error: HttpErrorResponse, expectedSessionVersion?: number): void;
  clearSensitiveSessionData(): void;
  loadOrders(): void;
  loadAdminSellers(): void;
  loadSellerDashboard(): void;
  loadAccountData(): void;
  closeProductDetails(): void;
  closeLayers(): void;
  navigatePage(page: Page, authMode?: AuthMode): void;
  showToast(message: string): void;
}

export function toggleFavorite(this: AuthActionsContext, id: number): void {
    const added = this.store.toggleFavorite(id);
    this.showToast(this.tr(added ? 'toast.favoriteAdded' : 'toast.favoriteRemoved'));
  }

export function scrollTo(this: AuthActionsContext, id: string): void {
    this.closeLayers();
    if (this.currentPage !== 'home') {
      void this.router.navigateByUrl('/').then(() => {
        setTimeout(() => this.document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      });
      return;
    }
    this.document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

export function switchAuth(this: AuthActionsContext, mode: AuthMode): void {
    this.linkPassword = '';
    this.navigatePage('account', mode);
  }

export function submitLogin(this: AuthActionsContext): void {
    this.authError = '';
    this.authSuccess = '';
    if (!this.loginForm.email || !this.loginForm.password) {
      this.authError = this.copy('Enter your email and password.', 'Saisissez votre e-mail et votre mot de passe.');
      return;
    }
    this.authLoading = true;
    this.auth.login({ ...this.loginForm, rememberMe: this.rememberMe }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: ({ user }) => {
        this.authLoading = false;
        this.loginForm.email = user.email;
        this.loginForm.password = '';
        this.checkoutForm.name = user.name;
        this.checkoutForm.email = user.email;
        this.authSuccess = this.copy(`Welcome back, ${user.name.split(' ')[0]}.`, `Heureux de vous revoir, ${user.name.split(' ')[0]}.`);
        void this.router.navigateByUrl('/account');
        this.loadOrders();
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        if (error.error?.code === 'email_confirmation_required') {
          this.loginForm.password = '';
          this.showPassword = false;
          void this.router.navigateByUrl('/verify-email');
          return;
        }
        this.authError = this.apiError(error, this.copy('We could not sign you in. Please try again.', 'Connexion impossible. Veuillez réessayer.'));
      }
    });
  }

export function loginAsDemo(this: AuthActionsContext, role: DemoAccount['role']): void {
    if (this.authLoading) return;
    this.authLoading = true;
    this.authError = '';
    this.authSuccess = '';
    this.auth.demoLogin(role).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: ({ user }) => {
        this.authLoading = false;
        this.loginForm.email = user.email;
        this.checkoutForm.name = user.name;
        this.checkoutForm.email = user.email;
        const destination = user.role === 'admin' ? '/admin' : user.role === 'seller' ? '/seller' : '/account';
        void this.router.navigateByUrl(destination);
        if (user.role === 'admin') this.loadAdminSellers();
        else if (user.role === 'seller') this.loadSellerDashboard();
        else this.loadAccountData();
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        this.authError = this.apiError(error, this.copy('Demo access is unavailable.', 'L’accès de démonstration est indisponible.'));
      }
    });
  }

export function saveProfile(this: AuthActionsContext): void {
    if (this.profileLoading) return;
    this.profileLoading = true;
    const sessionVersion = this.auth.sessionVersion;
    this.profileError = '';
    this.profileSuccess = '';
    this.commerce.updateProfile(this.profileForm).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: ({ profile, user }) => {
        if (sessionVersion !== this.auth.sessionVersion) return;
        this.profileLoading = false;
        this.accountProfile = profile;
        this.auth.replaceUser(user);
        this.checkoutForm.name = user.name;
        this.profileSuccess = this.copy('Profile saved.', 'Profil enregistré.');
      },
      error: (error: HttpErrorResponse) => {
        if (sessionVersion !== this.auth.sessionVersion) return;
        this.profileLoading = false;
        this.handleUnauthorized(error, sessionVersion);
        this.profileError = this.apiError(error, this.copy('We could not save your profile.', 'Impossible d’enregistrer votre profil.'));
      }
    });
  }

export function submitRegister(this: AuthActionsContext): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccess = '';
    const form = this.registerForm;
    if (!form.name || !form.email || !form.password || !form.confirmPassword) {
      this.authError = this.copy('Complete all required fields.', 'Complétez tous les champs obligatoires.');
      return;
    }
    if (!isValidNewPassword(form.password)) {
      this.authError = this.copy(passwordRequirements.en, passwordRequirements.fr);
      return;
    }
    if (form.password !== form.confirmPassword) {
      this.authError = this.copy('The passwords do not match.', 'Les mots de passe ne correspondent pas.');
      return;
    }
    if (!form.acceptTerms) {
      this.authError = this.copy('Accept the terms to create your account.', 'Acceptez les conditions pour créer votre compte.');
      return;
    }
    if (form.role === 'seller' && (!form.storeName || !form.city || !form.region || !form.country)) {
      this.authError = this.copy('Complete the store name, city, region and country.', 'Complétez le nom de la boutique, la ville, la région et le pays.');
      return;
    }
    this.authLoading = true;
    const registration = {
      name: form.name,
      email: form.email.trim(),
      password: form.password,
      role: form.role,
      acceptTerms: form.acceptTerms
    };
    if (form.role === 'seller') {
      Object.assign(registration, {
        storeName: form.storeName,
        city: form.city,
        region: form.region,
        country: form.country
      });
    }
    this.auth.register(registration).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.authLoading = false;
        this.registerForm.password = '';
        this.registerForm.confirmPassword = '';
        this.showPassword = false;
        void this.router.navigateByUrl('/verify-email');
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        if (error.status === 409 && error.error?.code === 'account_exists') {
          this.registerForm.password = this.registerForm.confirmPassword = '';
          this.showPassword = false;
          const details = error.error.details;
          void this.router.navigateByUrl('/login', {
            replaceUrl: true,
            info: { existingEmail: registration.email, canVerify: details?.canVerify === true, deliveryFailed: details?.deliveryFailed === true }
          });
          return;
        }
        this.authError = error.error?.code === 'verification_email_delivery_failed'
          ? this.copy(
              'Your account is saved but still pending because the confirmation email could not be sent. Retry with the same email and password to request another message.',
              'Votre compte est enregistré mais reste en attente, car l’e-mail de confirmation n’a pas pu être envoyé. Réessayez avec la même adresse e-mail et le même mot de passe.'
            )
          : error.status === 429
            ? this.copy('Too many attempts. Please wait before trying again.', 'Trop de tentatives. Veuillez patienter avant de réessayer.')
            : error.error?.code === 'csrf_invalid'
              ? this.copy('Your session expired. Refresh the page and try again.', 'Votre session a expiré. Actualisez la page et réessayez.')
              : this.apiError(error, this.copy('We could not create your account. Please try again.', 'Création du compte impossible. Veuillez réessayer.'));
      }
    });
  }

export function submitForgotPassword(this: AuthActionsContext): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccess = '';
    this.authActionUrl = '';
    this.forgotEmail = this.forgotEmail.trim();
    if (!this.forgotEmail) {
      this.authError = this.copy('Enter your email address.', 'Saisissez votre adresse e-mail.');
      return;
    }
    this.authLoading = true;
    this.auth.forgotPassword(this.forgotEmail).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: (response) => {
        this.authLoading = false;
        this.authActionUrl = response.developmentResetUrl ?? '';
        this.authSuccess = this.copy(
          'If this email matches a confirmed account, we’ll send a reset link. Check your inbox and spam folder.',
          'Si cette adresse correspond à un compte confirmé, nous enverrons un lien de réinitialisation. Vérifiez votre boîte de réception et vos courriers indésirables.'
        );
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        this.authError = error.status === 429
          ? this.copy('Too many requests. Please try again later.', 'Trop de demandes. Réessayez plus tard.')
          : error.status === 422
            ? this.copy('Enter a valid email address.', 'Saisissez une adresse e-mail valide.')
            : this.copy('We could not request a reset link. Please try again.', 'Impossible de demander le lien. Réessayez.');
      }
    });
  }

export function submitResetPassword(this: AuthActionsContext): void {
    if (this.authLoading || !this.resetToken) return;
    this.authError = '';
    this.authSuccess = '';
    if (!isValidNewPassword(this.resetForm.password)) {
      this.authError = this.copy(passwordRequirements.en, passwordRequirements.fr);
      return;
    }
    if (this.resetForm.password !== this.resetForm.confirmPassword) {
      this.authError = this.copy('The passwords do not match.', 'Les mots de passe ne correspondent pas.');
      return;
    }
    this.authLoading = true;
    this.auth.resetPassword(this.resetToken, this.resetForm.password).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.authLoading = false;
        this.auth.markSignedOut();
        this.clearSensitiveSessionData();
        void this.router.navigateByUrl('/login', { replaceUrl: true, info: 'password-reset' });
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        if (error.status === 422 && !error.error?.details?.password) {
          this.resetToken = '';
          this.resetForm = { password: '', confirmPassword: '' };
          return;
        }
        this.authError = error.status === 429
          ? this.copy('Too many attempts. Please try again later.', 'Trop de tentatives. Réessayez plus tard.')
          : this.copy('We could not reset the password. Please try again.', 'Impossible de modifier le mot de passe. Réessayez.');
      }
    });
  }

export function resendVerification(this: AuthActionsContext): void {
    if (this.authLoading || !this.verificationEmail || this.auth.resendAvailableAt() > Date.now()) return;
    this.authError = this.authSuccess = '';
    this.authLoading = this.resending = true;
    this.auth.resendVerification(this.verificationEmail).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.authLoading = this.resending = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: () => {
        this.authSuccess = this.copy(
          'If your signup is still pending, check your inbox and spam folder for a new code.',
          'Si votre inscription est en attente, recherchez le nouveau code dans votre boîte de réception et vos indésirables.'
        );
      },
      error: (error: HttpErrorResponse) => {
        if (error.error?.code === 'verification_cooldown') return;
        this.authError = error.status === 403
          ? this.copy('Sign in to request another code.', 'Connectez-vous pour demander un autre code.')
          : error.status === 429
            ? this.copy('Too many requests. Try again later.', 'Trop de demandes. Réessayez plus tard.')
            : this.copy('We could not send a new code. Try again.', 'Impossible d’envoyer un nouveau code. Réessayez.');
      }
    });
  }

export function submitVerifyEmail(this: AuthActionsContext): void {
    if (this.authLoading) return;
    this.authError = '';
    this.authSuccess = '';
    const email = this.verificationEmail.trim();
    if (this.resetToken && !this.linkPassword) {
      this.authError = this.copy('Enter your current password.', 'Saisissez votre mot de passe actuel.');
      return;
    }
    if (!this.resetToken && !email) {
      this.authError = this.copy('Enter your email address.', 'Saisissez votre adresse e-mail.');
      return;
    }
    if (!this.resetToken && !/^\d{4}$/.test(this.verificationCode)) {
      this.authError = this.copy('Enter the four-digit confirmation code.', 'Saisissez le code de confirmation à quatre chiffres.');
      return;
    }
    const input = this.resetToken
      ? { token: this.resetToken, password: this.linkPassword }
      : { email, code: this.verificationCode };
    this.authLoading = true;
    this.auth.verifyEmail(input).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.authLoading = false;
        this.linkPassword = '';
        this.verificationCode = '';
        this.verificationEmail = '';
        this.resetToken = '';
        void this.router.navigateByUrl('/login', { replaceUrl: true, info: 'email-verified' });
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        this.linkPassword = '';
        this.verificationCode = '';
        if (error.status === 429) {
          this.authError = this.copy('Too many attempts. Please try again later.', 'Trop de tentatives. Réessayez plus tard.');
        } else if (error.status === 422) {
          this.authError = this.resetToken
            ? this.copy('This link or password is invalid.', 'Ce lien ou ce mot de passe est invalide.')
            : this.copy('Check your email address and code. The code may have expired.', 'Vérifiez votre adresse e-mail et le code. Le code a peut-être expiré.');
        } else {
          this.authError = this.copy('We could not confirm your email. Try again.', 'Impossible de confirmer votre e-mail. Réessayez.');
        }
      }
    });
  }

export function openAuthAction(this: AuthActionsContext): void {
    if (!this.authActionUrl) return;
    const target = new URL(this.authActionUrl, window.location.origin);
    if (target.origin === window.location.origin) {
      void this.router.navigateByUrl(`${target.pathname}${target.search}${target.hash}`);
    }
  }

export function logout(this: AuthActionsContext): void {
    this.authLoading = true;
    this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.authLoading = false;
        this.clearSensitiveSessionData();
        this.closeProductDetails();
        void this.router.navigateByUrl('/login').then(() => {
          this.authSuccess = this.copy('You have signed out safely.', 'Vous êtes maintenant déconnecté.');
        });
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        this.authError = this.apiError(error, this.copy('Sign out failed.', 'La déconnexion a échoué.'));
      }
    });
  }
