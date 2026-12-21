import type { HttpErrorResponse } from '@angular/common/http';
import type { ChangeDetectorRef, DestroyRef } from '@angular/core';
import type { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import type { AuthService } from './core/auth.service';
import type { CommerceService } from './core/commerce.service';
import type { StoreService } from './core/store.service';
import type { AccountProfile, AuthMode, DemoAccount, Page } from './storefront.models';

/** The auth/account workflows depend on this explicit shell contract, not on the component class. */
export interface AuthActionsContext {
  auth: Pick<AuthService, 'login' | 'demoLogin' | 'register' | 'forgotPassword' | 'resetPassword' | 'markSignedOut' | 'verifyEmail' | 'logout' | 'replaceUser' | 'sessionVersion' | 'sessionChanged$'>;
  commerce: Pick<CommerceService, 'updateProfile'>;
  store: Pick<StoreService, 'toggleFavorite'>;
  cdr: Pick<ChangeDetectorRef, 'markForCheck'>;
  destroyRef: DestroyRef;
  router: Pick<Router, 'navigateByUrl'>;
  document: Pick<Document, 'getElementById'>;
  currentPage: Page;
  authLoading: boolean;
  authError: string;
  authSuccess: string;
  authActionUrl: string;
  verificationPassword: string;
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
    this.verificationPassword = '';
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
    this.authError = '';
    this.authSuccess = '';
    const form = this.registerForm;
    if (!form.name || !form.email || !form.password || !form.confirmPassword) {
      this.authError = this.copy('Complete all required fields.', 'Complétez tous les champs obligatoires.');
      return;
    }
    if (Array.from(form.password).length < 8 || Array.from(form.password).length > 128) {
      this.authError = this.copy('Use at least 8 characters.', 'Utilisez au moins 8 caractères.');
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
    const registration: Record<string, unknown> = {
      name: form.name,
      email: form.email,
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
      next: (response) => {
        this.authLoading = false;
        this.loginForm.email = form.email;
        this.registerForm.password = '';
        this.registerForm.confirmPassword = '';
        this.authActionUrl = response.developmentVerificationUrl ?? '';
        this.verificationEmail = form.email;
        this.verificationCode = '';
        void this.router.navigateByUrl('/verify-email').then(() => {
          this.authSuccess = this.copy(
            'If this address can be registered, a confirmation code is on its way. Enter it below to confirm your account.',
            'Si cette adresse peut être inscrite, un code de confirmation va être envoyé. Saisissez-le ci-dessous.'
          );
        });
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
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
    const length = Array.from(this.resetForm.password).length;
    if (length < 8 || length > 128) {
      this.authError = this.copy('Use 8 to 128 characters.', 'Utilisez de 8 à 128 caractères.');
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

export function submitVerifyEmail(this: AuthActionsContext): void {
    this.authError = '';
    this.authSuccess = '';
    if (!this.verificationPassword || (!this.resetToken && (!this.verificationEmail || !/^\d{8}$/.test(this.verificationCode)))) {
      this.authError = this.copy('Enter your email, eight-digit code and registration password.', 'Saisissez votre e-mail, le code à huit chiffres et le mot de passe d’inscription.');
      return;
    }
    this.authLoading = true;
    this.auth.verifyEmail(this.verificationEmail, this.verificationCode, this.verificationPassword, this.resetToken || undefined).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.cdr.markForCheck())).subscribe({
      next: () => {
        this.authLoading = false;
        this.verificationPassword = '';
        this.verificationCode = '';
        this.verificationEmail = '';
        this.resetToken = '';
        void this.router.navigateByUrl('/login').then(() => {
          this.authSuccess = this.copy('Email confirmed. You can sign in now.', 'E-mail confirmé. Vous pouvez vous connecter.');
        });
      },
      error: (error: HttpErrorResponse) => {
        this.authLoading = false;
        this.verificationPassword = '';
        this.authError = error.status === 429
          ? this.copy('Too many attempts. Please try again later.', 'Trop de tentatives. Réessayez plus tard.')
          : this.apiError(error, this.copy('The code or password is invalid or expired.', 'Le code ou le mot de passe est invalide ou expiré.'));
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
