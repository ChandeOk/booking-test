import { normalizePhoneInput } from '@booking/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  Button,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  OtpInput,
  OtpInputGroup,
  OtpInputSlot,
} from '../components/ui';
import { getAuthErrorMessage } from '../features/auth/auth-error-messages';
import { formatRussianPhoneInput } from '../features/auth/phone-format';
import { isSafeRedirectPath, resolvePostLoginPath } from '../features/auth/redirect';
import { useRequestOtp, useSession, useVerifyOtp } from '../features/auth/session';

interface LoginSearch {
  redirect?: string;
}

/**
 * Validates the `/login` search params: keeps only safe internal `redirect` paths.
 *
 * @param search - Raw search params of the route.
 * @returns Normalized `{ redirect? }` object.
 * @remarks See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export function validateLoginSearch(search: Record<string, unknown>): LoginSearch {
  if (typeof search.redirect !== 'string' || !isSafeRedirectPath(search.redirect)) {
    return {};
  }
  return { redirect: search.redirect };
}

type LoginStep = 'phone' | 'code';

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const sessionQuery = useSession();
  const requestOtpMutation = useRequestOtp();
  const verifyOtpMutation = useVerifyOtp();

  const [loginStep, setLoginStep] = useState<LoginStep>('phone');
  const [phoneText, setPhoneText] = useState('+7');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [resendSecondsLeft, setResendSecondsLeft] = useState(0);

  useEffect(() => {
    if (sessionQuery.data) {
      navigate({
        href: resolvePostLoginPath(search.redirect, sessionQuery.data),
        replace: true,
      });
    }
  }, [sessionQuery.data, search.redirect, navigate]);

  useEffect(() => {
    if (resendSecondsLeft <= 0) {
      return;
    }
    const timerId = window.setTimeout(() => {
      setResendSecondsLeft((secondsLeft) => Math.max(0, secondsLeft - 1));
    }, 1000);
    return () => window.clearTimeout(timerId);
  }, [resendSecondsLeft]);

  async function requestOtpCode(phone: string): Promise<void> {
    const otpResponse = await requestOtpMutation.mutateAsync(phone);
    setResendSecondsLeft(otpResponse.resendAfterSeconds);
  }

  async function handlePhoneSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPhoneError(null);
    const normalized = normalizePhoneInput(phoneText);
    if (normalized === null) {
      setPhoneError('Введите номер в формате +7 (900) 000-00-00.');
      return;
    }
    try {
      await requestOtpCode(normalized);
      setNormalizedPhone(normalized);
      setCode('');
      setCodeError(null);
      setLoginStep('code');
    } catch (error) {
      setPhoneError(getAuthErrorMessage(error));
    }
  }

  async function handleResend(): Promise<void> {
    if (normalizedPhone === null || resendSecondsLeft > 0) {
      return;
    }
    setCodeError(null);
    try {
      await requestOtpCode(normalizedPhone);
    } catch (error) {
      setCodeError(getAuthErrorMessage(error));
    }
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (normalizedPhone === null) {
      setLoginStep('phone');
      return;
    }
    if (code.length !== 4) {
      setCodeError('Введите все 4 цифры кода. В прототипе тестовый код — 0000.');
      return;
    }
    setCodeError(null);
    try {
      const authSession = await verifyOtpMutation.mutateAsync({ phone: normalizedPhone, code });
      navigate({
        href: resolvePostLoginPath(search.redirect, authSession),
        replace: true,
      });
    } catch (error) {
      setCodeError(getAuthErrorMessage(error));
    }
  }

  function handleChangePhoneStep(): void {
    setLoginStep('phone');
    setCode('');
    setCodeError(null);
  }

  const isPhoneStep = loginStep === 'phone';

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-lg">
      <header className="flex flex-col gap-sm text-center">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">Личный кабинет</p>
        <h1 className="text-3xl font-bold text-foreground">Вход по номеру телефона</h1>
        <p className="text-sm text-muted-foreground">
          Единый вход для администраторов бизнеса и клиентов. Пароль не нужен — подтвердите номер
          кодом из СМС.
        </p>
      </header>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        {isPhoneStep ? (
          <form onSubmit={handlePhoneSubmit} noValidate className="flex flex-col gap-md">
            <Field name="phone">
              <FieldLabel>Номер телефона</FieldLabel>
              <Input
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+7 (900) 000-00-00"
                value={phoneText}
                onChange={(event) => {
                  setPhoneText(formatRussianPhoneInput(event.target.value));
                  if (phoneError !== null) {
                    setPhoneError(null);
                  }
                }}
                autoFocus
              />
              <FieldDescription>
                Российский номер: +7 (900) 000-00-00. Тестовый код подтверждения — 0000.
              </FieldDescription>
              {phoneError === null ? null : (
                <p role="alert" className="text-sm text-destructive">
                  {phoneError}
                </p>
              )}
            </Field>
            <Button type="submit" className="w-full" disabled={requestOtpMutation.isPending}>
              {requestOtpMutation.isPending ? 'Отправляем код…' : 'Получить код'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleCodeSubmit} noValidate className="flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <p className="text-sm font-medium text-foreground">Код подтверждения</p>
              <p className="text-sm text-muted-foreground">
                Мы отправили код на номер{' '}
                <span className="font-semibold text-foreground">{normalizedPhone}</span>. В
                прототипе тестовый код — <span className="font-semibold text-foreground">0000</span>
                .
              </p>
            </div>

            <OtpInput
              value={code}
              onValueChange={(nextCode) => {
                setCode(nextCode);
                if (codeError !== null) {
                  setCodeError(null);
                }
              }}
              maxLength={4}
              pattern="digits"
              name="code"
              aria-label="Код подтверждения из 4 цифр"
              autoFocus
            >
              <OtpInputGroup>
                <OtpInputSlot index={0} />
                <OtpInputSlot index={1} />
                <OtpInputSlot index={2} />
                <OtpInputSlot index={3} />
              </OtpInputGroup>
            </OtpInput>

            {codeError === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {codeError}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={verifyOtpMutation.isPending}>
              {verifyOtpMutation.isPending ? 'Проверяем код…' : 'Войти'}
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-sm">
              <Button type="button" variant="ghost" size="sm" onClick={handleChangePhoneStep}>
                Изменить номер
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleResend}
                disabled={resendSecondsLeft > 0 || requestOtpMutation.isPending}
              >
                {resendSecondsLeft > 0
                  ? `Отправить снова через ${resendSecondsLeft} с`
                  : 'Отправить код ещё раз'}
              </Button>
            </div>
          </form>
        )}
      </section>

      <p className="flex items-center justify-center gap-xs text-xs text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-4" />
        Сессия хранится в httpOnly-cookie и действует 30 дней
      </p>
    </div>
  );
}

/**
 * `/login` route: two-step phone OTP sign-in (phone → code `0000` → session).
 *
 * @remarks After sign-in navigates to a safe `redirect`, otherwise to `/admin` (with memberships) or `/onboarding`. See {@link http://localhost:3002/docs/features/auth#frontend | Auth frontend}.
 */
export const Route = createFileRoute('/login')({
  validateSearch: validateLoginSearch,
  component: LoginPage,
});
