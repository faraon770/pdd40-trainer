export const COMMERCIAL = Object.freeze({
  currency: 'KZT',
  supportEmail: '',
  plans: [
    { id: 'free', name: 'Бесплатный', price: 0, periodDays: 0, features: ['Пробные вопросы', 'Базовый экзамен', 'Основная статистика'] },
    { id: 'premium-7', name: 'Premium на 7 дней', price: 990, periodDays: 7, features: ['Полная база', 'Все режимы', 'Расширенная аналитика'] },
    { id: 'premium-30', name: 'Premium на 30 дней', price: 1990, periodDays: 30, features: ['Полная база', 'Все режимы', 'Персональный план'] },
    { id: 'premium-90', name: 'Premium на 90 дней', price: 3990, periodDays: 90, features: ['Полная база', 'Все режимы', 'Приоритетная подготовка'] },
  ],
  backend: { entitlementEndpoint: '', paymentProvider: '', configured: false },
})

export function canUsePremium(entitlement) {
  return Boolean(entitlement?.active && entitlement.expiresAt && Date.parse(entitlement.expiresAt) > Date.now())
}
