import { TestBed } from '@angular/core/testing';

import { CheckoutDetailsFormComponent } from './checkout-details-form.component';

describe('CheckoutDetailsFormComponent', () => {
  function create(overrides: Partial<CheckoutDetailsFormComponent> = {}) {
    TestBed.configureTestingModule({ imports: [CheckoutDetailsFormComponent] });
    const fixture = TestBed.createComponent(CheckoutDetailsFormComponent);
    fixture.componentRef.setInput('fullName', overrides.fullName ?? 'Ana Silva');
    fixture.componentRef.setInput('email', overrides.email ?? 'ana@example.com');
    fixture.componentRef.setInput('authenticated', overrides.authenticated ?? true);
    fixture.componentRef.setInput('language', overrides.language ?? 'en');
    fixture.componentRef.setInput('currency', overrides.currency ?? 'EUR');
    fixture.componentRef.setInput('selectedMethod', overrides.selectedMethod ?? 'bancontact');
    fixture.detectChanges();
    return fixture;
  }

  it('keeps the existing contact field names, validation constraints, and account email lock', () => {
    const fixture = create();
    const element: HTMLElement = fixture.nativeElement;
    const name = element.querySelector<HTMLInputElement>('[name="checkoutName"]');
    const email = element.querySelector<HTMLInputElement>('[name="checkoutEmail"]');

    expect(name?.value).toBe('Ana Silva');
    expect(name?.required).toBe(true);
    expect(name?.minLength).toBe(2);
    expect(name?.maxLength).toBe(120);
    expect(name?.labels?.length).toBe(1);
    expect(email?.value).toBe('ana@example.com');
    expect(email?.type).toBe('email');
    expect(email?.readOnly).toBe(true);
    expect(email?.labels?.length).toBe(1);
    fixture.destroy();
  });

  it('emits changed contact values and leaves parent state ownership to the host', () => {
    const fixture = create({ authenticated: false });
    const changed = vi.fn();
    fixture.componentInstance.contactChange.subscribe(changed);
    const name = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[name="checkoutName"]')!;
    name.value = 'Maria';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(changed).toHaveBeenCalledWith({ field: 'name', value: 'Maria' });
    expect(fixture.componentInstance.fullName).toBe('Ana Silva');
    fixture.destroy();
  });

  it('shows payment in euros', () => {
    const fixture = create();
    const note = (fixture.nativeElement as HTMLElement).querySelector('.payment-local-note');
    expect(note?.textContent).toContain('Stripe charges this order in EUR');
    fixture.destroy();
  });

  it('localizes payment information and forwards only the selected supported method', () => {
    const fixture = create({ language: 'fr', currency: 'EUR', selectedMethod: 'bancontact' });
    const element: HTMLElement = fixture.nativeElement;
    const selected = vi.fn();
    fixture.componentInstance.selectedMethodChange.subscribe(selected);
    const radios = [...element.querySelectorAll<HTMLInputElement>('input[name="securePayment"]')];

    expect(element.querySelector('.contact-fieldset legend')?.textContent).toContain('Contact');
    expect(element.querySelector('.payment-fieldset legend')?.textContent).toContain('Mode de paiement');
    expect(element.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Confirmer le mode de paiement');
    expect(radios.every((radio) => !radio.disabled)).toBe(true);
    radios[1].click();
    expect(selected).toHaveBeenCalledOnce();
    expect(selected).toHaveBeenCalledWith('card');
    expect(element.querySelector('.payment-safety')?.textContent).toContain('sans stockage des données brutes de carte');
    fixture.destroy();
  });
});
