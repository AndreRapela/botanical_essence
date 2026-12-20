import { formatPrice, initialLanguage } from './storefront.actions';
import type { PriceFormattingContext } from './storefront.actions';

describe('storefront presentation actions', () => {
  beforeEach(() => window.localStorage.clear());

  it('loads only supported language and currency preferences and falls back safely', () => {
    window.localStorage.setItem('botanical-language', 'fr');
    window.localStorage.setItem('botanical-currency', 'USD');
    expect(initialLanguage()).toBe('fr');

    window.localStorage.setItem('botanical-language', 'unsupported');
    window.localStorage.setItem('botanical-currency', 'GBP');
    expect(initialLanguage()).toBe('en');
  });

  it('formats prices in euros and preserves the currency of historical orders', () => {
    const context = {
      currentCurrency: 'EUR',
      locale: 'en-IE',
      copy: (english: string) => english
    } satisfies PriceFormattingContext;

    expect(formatPrice.call(context, 10)).toBe(
      (10).toLocaleString(context.locale, { style: 'currency', currency: 'EUR' })
    );
    expect(formatPrice.call(context, 10, 'USD')).toContain('$');
  });
});
