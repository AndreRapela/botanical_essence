import { FormControl, Validators } from '@angular/forms';
import type { RegisterFormState } from './auth-form.component';
import { isValidNewPassword, passwordRequirements } from './core/password-policy';

type Copy = (english: string, french: string) => string;

export function emailError(value: string, copy: Copy): string {
  const email = value.trim();
  return email.length <= 180 && email.slice(email.lastIndexOf('@') + 1).includes('.') && !Validators.email(new FormControl(email))
    ? ''
    : copy('Enter a valid email address.', 'Saisissez une adresse e-mail valide.');
}

export function registrationError(form: RegisterFormState, copy: Copy): string {
  if (!form.name.trim() || !form.email.trim() || !form.password || !form.confirmPassword) {
    return copy('Complete all required fields.', 'Complétez tous les champs obligatoires.');
  }
  const validText = (value: string, max: number) => {
    const length = Array.from(value.trim()).length;
    return length >= 2 && length <= max;
  };
  if (!validText(form.name, 120)) {
    return copy('Enter your full name (2–120 characters).', 'Saisissez votre nom complet (2 à 120 caractères).');
  }
  const email = emailError(form.email, copy);
  if (email) return email;
  if (!isValidNewPassword(form.password)) return copy(passwordRequirements.en, passwordRequirements.fr);
  if (form.password !== form.confirmPassword) {
    return copy('The passwords do not match.', 'Les mots de passe ne correspondent pas.');
  }
  if (!form.acceptTerms) {
    return copy('Accept the terms to create your account.', 'Acceptez les conditions pour créer votre compte.');
  }
  if (form.role === 'seller') {
    if (!validText(form.storeName, 120)) {
      return copy('Enter your store name (2–120 characters).', 'Saisissez le nom de votre boutique (2 à 120 caractères).');
    }
    if (![form.city, form.region, form.country].every(value => validText(value, 100))) {
      return copy('Enter a city, region and country with at least 2 characters each.', 'Saisissez la ville, la région et le pays avec au moins 2 caractères par champ.');
    }
  }
  return '';
}
