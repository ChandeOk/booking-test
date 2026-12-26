import { ApiRequestError } from '../../lib/api-client';

function readRetryAfterSeconds(errorDetails: unknown): number | null {
  if (typeof errorDetails !== 'object' || errorDetails === null) {
    return null;
  }
  const retryAfterSeconds = (errorDetails as { retryAfterSeconds?: unknown }).retryAfterSeconds;
  return typeof retryAfterSeconds === 'number' ? retryAfterSeconds : null;
}

/**
 * Converts an API or network error into a Russian user-facing message for the login form.
 *
 * @param error - Error thrown by an auth mutation (`ApiRequestError` or unknown).
 * @returns Human-readable message for the current error code.
 * @remarks See {@link http://localhost:3002/docs/features/auth#errors | Auth errors}.
 */
export function getAuthErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Не удалось выполнить запрос. Проверьте подключение и попробуйте ещё раз.';
  }

  switch (error.code) {
    case 'OTP_INVALID_CODE':
      return 'Неверный код. Проверьте цифры и попробуйте ещё раз.';
    case 'OTP_EXPIRED':
      return 'Срок действия кода истёк. Запросите новый код.';
    case 'OTP_TOO_MANY_ATTEMPTS':
      return 'Слишком много попыток ввода. Запросите новый код позже.';
    case 'OTP_RESEND_COOLDOWN': {
      const retryAfterSeconds = readRetryAfterSeconds(error.details);
      if (retryAfterSeconds === null) {
        return 'Код уже запрошен. Повторите попытку чуть позже.';
      }
      return `Код уже запрошен. Повторите попытку через ${retryAfterSeconds} с.`;
    }
    case 'TOO_MANY_REQUESTS': {
      const retryAfterSeconds = readRetryAfterSeconds(error.details);
      if (retryAfterSeconds === null) {
        return 'Слишком много запросов. Повторите попытку чуть позже.';
      }
      return `Слишком много запросов. Повторите попытку через ${retryAfterSeconds} с.`;
    }
    case 'VALIDATION_FAILED':
      return 'Проверьте правильность введённого номера телефона.';
    case 'NETWORK_ERROR':
      return 'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.';
    default:
      return 'Не удалось выполнить вход. Попробуйте ещё раз.';
  }
}
