export const passwordRequirements = {
  en: 'Use at least 8 characters, including an uppercase letter, a lowercase letter, a number and a symbol.',
  fr: 'Utilisez au moins 8 caractères, dont une majuscule, une minuscule, un chiffre et un symbole.'
};

export function isValidNewPassword(password: string): boolean {
  const length = Array.from(password).length;
  return length >= 8 && length <= 128
    && /\p{Lu}/u.test(password)
    && /\p{Ll}/u.test(password)
    && /\p{Nd}/u.test(password)
    && /[\p{P}\p{S}]/u.test(password);
}
