import { ApiRequestError } from '../../lib/api-client';

/**
 * Converts an API or network error into a Russian user-facing message for the integrations page and dialogs.
 *
 * @param error - Error thrown by an integration mutation or query (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#errors | Integration errors}.
 */
export function getIntegrationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  switch (error.code) {
    case 'WEBHOOK_ENDPOINT_NOT_FOUND':
      return 'Webhook endpoint не найден — возможно, его уже изменили. Обновите список.';
    case 'WEBHOOK_DELIVERY_NOT_FOUND':
      return 'Доставка не найдена — возможно, журнал уже обновился. Обновите список.';
    case 'API_KEY_NOT_FOUND':
      return 'API-ключ не найден — возможно, список уже обновился.';
    case 'CONFLICT':
      return 'Повторить можно только доставку со статусом «Ошибка» (dead letter).';
    case 'VALIDATION_FAILED':
      return 'Проверьте поля формы: URL должен начинаться с http:// или https://, выберите хотя бы одно событие, название ключа — от 1 до 80 символов.';
    case 'FORBIDDEN':
      return 'Недостаточно прав для управления интеграциями.';
    case 'UNAUTHORIZED':
      return 'Сессия истекла — войдите заново.';
    case 'BUSINESS_NOT_FOUND':
      return 'Бизнес не найден или недоступен.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить операцию интеграции. Попробуйте ещё раз.';
  }
}
