import { ApiRequestError } from '../../lib/api-client';
import { getPromoCodeRejectionMessage } from '../promo-codes/promo-error-messages';

/**
 * Converts an API or network error into a Russian user-facing message for pricing forms and the calculator.
 *
 * @param error - Error thrown by a pricing mutation or quote query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/pricing#errors | Pricing errors}.
 */
export function getPricingErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  const promoCodeMessage = getPromoCodeRejectionMessage(error);
  if (promoCodeMessage !== null) {
    return promoCodeMessage;
  }

  switch (error.code) {
    case 'PRICING_RULE_CONFLICT':
      return 'Правило пересекается с другим правилом той же специфичности (день недели и порог длительности совпадают). Измените окно времени или порог.';
    case 'PRICING_RULE_INVALID':
      return 'Проверьте правило: время закрытия должно быть позже открытия, а ставка и порог — неотрицательными.';
    case 'PRICING_RULE_NOT_FOUND':
      return 'Правило не найдено — возможно, оно уже удалено. Обновите список правил.';
    case 'PRICING_RULE_MISSING':
      return 'Для части интервала нет подходящего тарифа — добавьте правило или расширьте базовый тариф.';
    case 'BOOKING_OUTSIDE_WORKING_HOURS':
      return 'Интервал выходит за рабочие часы зала — проверьте расписание зала.';
    case 'BOOKING_DURATION_OUT_OF_RANGE':
      return 'Длительность брони должна быть от 30 минут до 24 часов.';
    case 'INVALID_TIME_RANGE':
      return 'Укажите корректный интервал: время окончания позже начала, интервал кратен минуте.';
    case 'HALL_NOT_FOUND':
      return 'Зал не найден или недоступен.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'VALIDATION_FAILED':
      return 'Проверьте правильность заполнения полей.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить операцию с тарифом. Попробуйте ещё раз.';
  }
}
