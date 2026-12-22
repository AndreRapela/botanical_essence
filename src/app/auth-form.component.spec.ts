import { TestBed } from '@angular/core/testing';

import { AuthFormComponent } from './auth-form.component';
import { DemoAccount } from './storefront.models';

describe('AuthFormComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [AuthFormComponent] }));

  function create(authMode: 'login' | 'register' | 'forgot' | 'reset' | 'verify' = 'login', language: 'en' | 'fr' = 'en') {
    const fixture = TestBed.createComponent(AuthFormComponent);
    const component = fixture.componentInstance;
    component.language = language;
    component.authMode = authMode;
    component.loginForm = { email: '', password: '' };
    component.registerForm = {
      name: '', email: '', password: '', confirmPassword: '', role: 'customer',
      storeName: '', city: '', region: '', country: 'Belgium', acceptTerms: false
    };
    component.resetForm = { password: '', confirmPassword: '' };
    fixture.detectChanges();
    return { fixture, component };
  }

  it('renders translated login, emits submit and password visibility without taking ownership of auth', () => {
    const { fixture, component } = create('login', 'fr');
    const element: HTMLElement = fixture.nativeElement;
    const submitted = vi.fn();
    const visibility = vi.fn();
    const remember = vi.fn();
    const switched = vi.fn();
    component.switchAuth.subscribe(switched);
    component.submitLogin.subscribe(submitted);
    component.showPasswordChange.subscribe(visibility);
    component.rememberMeChange.subscribe(remember);
    fixture.componentRef.setInput('demoAccounts', [{ role: 'customer', label: 'Demo user' }, { role: 'admin', label: 'Demo admin' }] satisfies DemoAccount[]);
    fixture.componentRef.setInput('authError', 'Connexion refusée.');
    fixture.detectChanges();

    expect(element.textContent).toContain('Connexion');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Connexion refusée.');
    expect(element.querySelectorAll('.demo-login button')).toHaveLength(2);
    const recovery = element.querySelector('.password-label .recovery-link') as HTMLButtonElement;
    expect(recovery.textContent).toContain('Mot de passe oublié');
    recovery.click();
    expect(switched).toHaveBeenCalledWith('forgot');
    expect(submitted).not.toHaveBeenCalled();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    (element.querySelector('.password-field button') as HTMLButtonElement).click();
    const rememberInput = element.querySelector('[name="rememberMe"]') as HTMLInputElement;
    rememberInput.click();

    expect(submitted).toHaveBeenCalledOnce();
    expect(visibility).toHaveBeenCalledWith(true);
    expect(remember).toHaveBeenCalledWith(false);
    fixture.destroy();
  });

  it('updates the eye icon and its accessible action when password visibility changes', () => {
    const { fixture, component } = create('register');
    const element: HTMLElement = fixture.nativeElement;
    const toggle = element.querySelector('.password-field button') as HTMLButtonElement;
    const password = element.querySelector('[name="registerPassword"]') as HTMLInputElement;
    expect(toggle.getAttribute('aria-label')).toBe('Show password');
    expect(toggle.querySelector('svg[aria-hidden="true"] circle')).not.toBeNull();
    expect(password.type).toBe('password');

    fixture.componentRef.setInput('showPassword', true);
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    expect(toggle.querySelector('svg path')).not.toBeNull();
    expect(toggle.querySelector('circle')).toBeNull();
    expect(password.type).toBe('text');
    const visibility = vi.fn();
    component.showPasswordChange.subscribe(visibility);
    toggle.click();
    expect(visibility).toHaveBeenCalledWith(false);
    fixture.destroy();
  });

  it.each(['register', 'reset'] as const)('shows only the minimum password length in French on %s', (mode) => {
    const { fixture } = create(mode, 'fr');
    fixture.componentRef.setInput('hasResetToken', mode === 'reset');
    fixture.detectChanges();
    const hint = fixture.nativeElement.querySelector('#' + mode + '-hint').textContent;
    expect(hint).toContain('au moins 8 caractères');
    expect(hint).not.toContain('128');
    fixture.destroy();
  });

  it('keeps seller registration fields conditional and emits submit and auth-mode changes', () => {
    const { fixture, component } = create('register');
    const element: HTMLElement = fixture.nativeElement;
    const submitted = vi.fn();
    const switched = vi.fn();
    component.submitRegister.subscribe(submitted);
    component.switchAuth.subscribe(switched);

    expect(element.querySelector('[name="storeName"]')).toBeNull();
    expect(element.querySelector('[name="registerPassword"]')?.getAttribute('minlength')).toBe('8');
    (element.querySelector('.auth-switch-copy button') as HTMLButtonElement).click();
    expect(switched).toHaveBeenCalledWith('forgot');
    (element.querySelectorAll('.role-picker button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.registerForm.role).toBe('seller');
    expect(element.querySelector('[name="storeName"]')).not.toBeNull();
    expect(element.querySelector('[name="sellerRegion"]')?.getAttribute('minlength')).toBe('2');

    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    (element.querySelector('.auth-tabs button:first-child') as HTMLButtonElement).click();
    expect(submitted).toHaveBeenCalledOnce();
    expect(switched).toHaveBeenCalledWith('login');
    fixture.destroy();
  });

  it('renders recovery and reset flows with independent submit events', () => {
    const recovery = create('forgot');
    const recoverySubmit = vi.fn();
    const recoveryMode = vi.fn();
    recovery.component.submitForgotPassword.subscribe(recoverySubmit);
    recovery.component.switchAuth.subscribe(recoveryMode);
    recovery.fixture.componentRef.setInput('authActionUrl', '/local-reset');
    recovery.fixture.detectChanges();
    expect((recovery.fixture.nativeElement as HTMLElement).textContent).toContain('30 minutes');
    (recovery.fixture.nativeElement.querySelector('.dev-action') as HTMLButtonElement).click();
    (recovery.fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    (recovery.fixture.nativeElement.querySelector('.auth-back.inline') as HTMLButtonElement).click();
    expect(recoverySubmit).toHaveBeenCalledOnce();
    expect(recoveryMode).toHaveBeenCalledWith('login');
    recovery.fixture.destroy();

    const reset = create('reset');
    const requestNew = vi.fn();
    reset.component.switchAuth.subscribe(requestNew);
    expect(reset.fixture.nativeElement.querySelector('input')).toBeNull();
    (reset.fixture.nativeElement.querySelector('.submit-button') as HTMLButtonElement).click();
    expect(requestNew).toHaveBeenCalledWith('forgot');
    reset.fixture.componentRef.setInput('hasResetToken', true);
    reset.fixture.detectChanges();
    const resetSubmit = vi.fn();
    reset.component.submitResetPassword.subscribe(resetSubmit);
    expect((reset.fixture.nativeElement as HTMLElement).querySelectorAll('input[type="password"]')).toHaveLength(2);
    expect(reset.fixture.nativeElement.querySelector('[name="resetPassword"]').minLength).toBe(8);
    (reset.fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(resetSubmit).toHaveBeenCalledOnce();
    reset.fixture.destroy();
  });

  it('shows the registered address and only asks for the code, with an option to change email', () => {
    const { fixture, component } = create('verify');
    const element: HTMLElement = fixture.nativeElement;
    const verified = vi.fn();
    const changed = vi.fn();
    component.submitVerifyEmail.subscribe(verified);
    component.verificationEmailChange.subscribe(changed);
    fixture.componentRef.setInput('verificationEmail', 'ana@example.test');
    fixture.componentRef.setInput('emailPrefilled', true);
    fixture.detectChanges();
    expect(element.textContent).toContain('ana@example.test');
    expect(element.querySelectorAll('input')).toHaveLength(1);
    expect(element.querySelector('input[type="password"]')).toBeNull();
    expect(element.querySelector('[name="verificationCode"]')?.getAttribute('pattern')).toBe('[0-9]{4}');
    expect(element.querySelector('[name="verificationCode"]')?.getAttribute('maxlength')).toBe('4');
    expect(element.querySelector('[name="verificationCode"]')?.getAttribute('minlength')).toBe('4');
    expect(element.querySelector('[name="verificationCode"]')?.getAttribute('placeholder')).toBe('0000');
    expect(element.querySelector('[name="verificationCode"]')?.getAttribute('autocomplete')).toBe('one-time-code');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(verified).toHaveBeenCalledOnce();

    (element.querySelector('.recovery-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(changed).toHaveBeenCalledWith('');
    expect(element.querySelector('[name="verificationEmail"]')).not.toBeNull();
    expect(element.querySelector('input[type="password"]')).toBeNull();
    fixture.destroy();
  });

  it('keeps confirmation available while counting down to a separate resend action', () => {
    vi.useFakeTimers();
    const { fixture, component } = create('verify', 'fr');
    try {
      const requested = vi.fn();
      const submitted = vi.fn();
      component.resendVerification.subscribe(requested);
      component.submitVerifyEmail.subscribe(submitted);
      fixture.componentRef.setInput('emailPrefilled', true);
      fixture.componentRef.setInput('resendAvailableAt', Date.now() + 30_000);
      fixture.detectChanges();
      const resend: HTMLButtonElement = fixture.nativeElement.querySelector('.resend-code');
      expect(resend.textContent).toContain('Renvoyer le code dans 30s');
      expect(fixture.nativeElement.querySelector('.submit-button').disabled).toBe(false);
      vi.advanceTimersByTime(29_000);
      fixture.detectChanges();
      expect(resend.textContent).toContain('1s');
      resend.click();
      expect(requested).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_000);
      fixture.detectChanges();
      resend.click();
      expect(requested).toHaveBeenCalledOnce();
      expect(submitted).not.toHaveBeenCalled();
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });

  it('accepts email and code on direct entry and keeps administrative links separate', () => {
    const { fixture } = create('verify', 'fr');
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[name="verificationEmail"]')).not.toBeNull();
    expect(element.querySelector('[name="verificationCode"]')).not.toBeNull();
    expect(element.querySelector('input[type="password"]')).toBeNull();
    fixture.componentRef.setInput('hasResetToken', true);
    fixture.detectChanges();
    expect(element.querySelector('[name="linkPassword"]')).not.toBeNull();
    expect(element.querySelector('.resend-code')).toBeNull();
    expect(element.querySelector('[name="verificationCode"]')).toBeNull();
    fixture.destroy();
  });
});
