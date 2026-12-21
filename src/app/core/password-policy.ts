export const passwordRequirements = {
  en: 'Use 8 to 128 characters with at least one uppercase letter, one lowercase letter, one number and one symbol.',
  fr: 'Utilisez de 8 à 128 caractères avec au moins une majuscule, une minuscule, un chiffre et un symbole.'
};

export function isValidNewPassword(password: string): boolean {
  const length = Array.from(password).length;
  return length >= 8 && length <= 128
    && /\p{Lu}/u.test(password)
    && /\p{Ll}/u.test(password)
    && /\p{Nd}/u.test(password)
    && /[\p{P}\p{S}]/u.test(password);
}
