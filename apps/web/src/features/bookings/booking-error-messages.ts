import { ApiRequestError } from '../../lib/api-client';
import { getPromoCodeRejectionMessage } from '../promo-codes/promo-error-messages';

/**
 * Converts an API or network error into a Russian user-facing message for booking dialogs and the calendar.
 *
 * @param error - Error thrown by a booking mutation or query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/booking-rules#errors | Booking errors}.
 */
export function getBookingErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  const promoCodeMessage = getPromoCodeRejectionMessage(error);
  if (promoCodeMessage !== null) {
    return promoCodeMessage;
  }

  switch (error.code) {
    case 'BOOKING_SLOT_TAKEN':
      return 'Это время уже занято в выбранном зале. Сетка календаря обновлена — выберите другой интервал.';
    case 'BOOKING_NOT_FOUND':
      return 'Бронь не найдена — возможно, её уже изменили. Обновите календарь.';
    case 'INVALID_STATUS_TRANSITION':
      return 'Действие доступно только для подтверждённой брони.';
    case 'BOOKING_OUTSIDE_WORKING_HOURS':
      return 'Интервал выходит за рабочие часы зала — проверьте расписание.';
    case 'BOOKING_DURATION_OUT_OF_RANGE':
      return 'Длительность брони должна быть от 30 минут до 24 часов.';
    case 'PRICING_RULE_MISSING':
      return 'Для части интервала нет подходящего тарифа — проверьте правила тарифов зала.';
    case 'INVALID_TIME_RANGE':
      return 'Укажите корректный интервал: время окончания позже начала, шаг — целая минута.';
    case 'HALL_NOT_FOUND':
      return 'Зал не найден или недоступен.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'VALIDATION_FAILED':
      return 'Проверьте поля формы: имя и телефон клиента в формате +7 (900) 000-00-00.';
    case 'UNAUTHORIZED':
      return 'Сессия истекла — войдите заново.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    case 'TOO_MANY_REQUESTS':
      return 'Слишком много запросов. Подождите немного и попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить операцию с бронью. Попробуйте ещё раз.';
  }
}
