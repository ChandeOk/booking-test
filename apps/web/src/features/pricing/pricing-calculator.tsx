import { useEffect, useState } from 'react';
import {
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '../../components/ui';
import {
  buildUtcIntervalFromLocalInput,
  formatLocalIntervalInTimeZone,
  getTodayDateInTimeZone,
  isValidLocalDate,
} from '../../lib/business-time';
import { formatKopecksAsRubles } from '../../lib/money';
import { parseTimeOfDay, WEEKDAY_NAMES } from '../halls/schedule-time';
import { PromoCodeField } from '../promo-codes/promo-code-field';
import {
  getPromoCodeRejectionMessage,
  isPromoCodeError,
} from '../promo-codes/promo-error-messages';
import { useAppliedPromoCode } from '../promo-codes/use-applied-promo-code';
import { getPricingErrorMessage } from './pricing-error-messages';
import { usePricingQuote } from './queries';

/**
 * Props of {@link PricingCalculator}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export interface PricingCalculatorProps {
  readonly businessId: string;
  readonly hallId: string;
  readonly businessTimeZone: string;
}

const DURATION_OPTIONS = [
  { value: '30', label: '30 минут' },
  { value: '60', label: '1 час' },
  { value: '90', label: '1,5 часа' },
  { value: '120', label: '2 часа' },
  { value: '180', label: '3 часа' },
  { value: '240', label: '4 часа' },
  { value: '360', label: '6 часов' },
  { value: '480', label: '8 часов' },
  { value: '720', label: '12 часов' },
  { value: '1440', label: '24 часа' },
];

/**
 * Admin quote preview: date, start time and duration in the business timezone → total and segment breakdown.
 *
 * @param props - Business id, hall id and business IANA timezone.
 * @returns Calculator card backed by `POST /api/businesses/:businessId/pricing/quote`.
 * @remarks Shows server quote errors in Russian (`BOOKING_OUTSIDE_WORKING_HOURS`, `PRICING_RULE_MISSING`, …). An optional promo code is passed to the quote and the result shows the base amount, the discount (`Скидка −X ₽`) and the total (`Итого Y ₽`); an inapplicable code is dropped with an explanatory message. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend} and {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PricingCalculator({
  businessId,
  hallId,
  businessTimeZone,
}: PricingCalculatorProps) {
  const [localDate, setLocalDate] = useState(() => getTodayDateInTimeZone(businessTimeZone));
  const [startsAtText, setStartsAtText] = useState('10:00');
  const [durationOption, setDurationOption] = useState('60');
  const {
    promoCodeInput,
    setPromoCodeInput,
    appliedPromoCode,
    promoError,
    applyPromoCode,
    clearPromoCode,
    rejectPromoCode,
  } = useAppliedPromoCode();

  const startsAtMinute = parseTimeOfDay(startsAtText);
  const durationMinutes = Number(durationOption);
  const quoteInterval =
    startsAtMinute === null
      ? null
      : buildUtcIntervalFromLocalInput(
          localDate,
          startsAtMinute,
          durationMinutes,
          businessTimeZone,
        );
  const quoteQuery = usePricingQuote(
    businessId,
    hallId,
    quoteInterval,
    appliedPromoCode ?? undefined,
  );

  useEffect(() => {
    if (appliedPromoCode === null || !quoteQuery.isError || !isPromoCodeError(quoteQuery.error)) {
      return;
    }
    rejectPromoCode(
      getPromoCodeRejectionMessage(quoteQuery.error) ?? 'Промокод не применён к этому интервалу.',
    );
  }, [appliedPromoCode, quoteQuery.isError, quoteQuery.error, rejectPromoCode]);

  return (
    <aside className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
      <div>
        <h3 className="text-lg font-semibold text-foreground">Калькулятор стоимости</h3>
        <p className="mt-xs text-sm text-muted-foreground">
          Предпросмотр цены по текущим правилам. Дата и время — в таймзоне бизнеса (
          {businessTimeZone}).
        </p>
      </div>

      <Field name="quoteDate">
        <FieldLabel>Дата</FieldLabel>
        <Input
          name="quoteDate"
          type="date"
          value={localDate}
          aria-invalid={!isValidLocalDate(localDate, businessTimeZone)}
          onChange={(event) => setLocalDate(event.target.value)}
        />
      </Field>

      <div className="grid gap-md sm:grid-cols-2">
        <Field name="quoteStartTime">
          <FieldLabel>Начало, ЧЧ:ММ</FieldLabel>
          <Input
            name="quoteStartTime"
            inputMode="numeric"
            placeholder="10:00"
            value={startsAtText}
            aria-invalid={startsAtMinute === null}
            onChange={(event) => setStartsAtText(event.target.value)}
          />
        </Field>

        <Field name="quoteDuration">
          <FieldLabel>Длительность</FieldLabel>
          <Select
            items={DURATION_OPTIONS}
            value={durationOption}
            onValueChange={(nextDuration) => {
              if (typeof nextDuration === 'string') {
                setDurationOption(nextDuration);
              }
            }}
          >
            <SelectTrigger aria-label="Длительность">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DURATION_OPTIONS.map((durationSelectOption) => (
                <SelectItem key={durationSelectOption.value} value={durationSelectOption.value}>
                  {durationSelectOption.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <PromoCodeField
        inputName="calculatorPromoCode"
        promoCodeInput={promoCodeInput}
        appliedPromoCode={appliedPromoCode}
        promoError={promoError}
        onPromoCodeInputChange={setPromoCodeInput}
        onApply={applyPromoCode}
        onClear={clearPromoCode}
      />

      {quoteInterval === null ? (
        <FieldDescription>
          Укажите дату и время начала в формате ЧЧ:ММ (например, 10:00), чтобы рассчитать стоимость.
        </FieldDescription>
      ) : null}

      {quoteQuery.isFetching ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-xs">
          <span className="sr-only">Считаем стоимость…</span>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : null}

      {quoteQuery.isError ? (
        <p
          role="alert"
          className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
        >
          {getPricingErrorMessage(quoteQuery.error)}
        </p>
      ) : null}

      {quoteQuery.isSuccess && quoteQuery.data !== undefined ? (
        <div className="flex flex-col gap-sm">
          <div className="rounded-control border border-border bg-background px-md py-3">
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">
              {quoteQuery.data.discountAmount > 0 ? 'Итого' : 'Стоимость'}
            </p>
            <p className="mt-xs text-2xl font-bold text-foreground">
              {formatKopecksAsRubles(quoteQuery.data.totalAmount)}
            </p>
            {quoteQuery.data.discountAmount > 0 ? (
              <div className="mt-xs flex flex-col gap-xs text-xs">
                <p className="flex items-center justify-between gap-md text-muted-foreground">
                  <span>База</span>
                  <span>{formatKopecksAsRubles(quoteQuery.data.baseAmount)}</span>
                </p>
                <p className="flex items-center justify-between gap-md font-medium text-primary">
                  <span>
                    {appliedPromoCode === null
                      ? 'Скидка'
                      : `Скидка по промокоду ${appliedPromoCode}`}
                  </span>
                  <span>−{formatKopecksAsRubles(quoteQuery.data.discountAmount)}</span>
                </p>
              </div>
            ) : null}
            <p className="mt-xs text-xs text-muted-foreground">
              {quoteQuery.data.totalMinutes} мин · предпросмотр по текущим правилам
            </p>
          </div>

          <div>
            <p className="text-sm font-medium text-foreground">Разбивка по сегментам</p>
            <ul className="mt-xs flex flex-col gap-xs">
              {quoteQuery.data.segments.map((quoteSegment) => (
                <li
                  key={`${quoteSegment.from}-${quoteSegment.pricingRuleId}`}
                  className="flex flex-wrap items-center justify-between gap-x-md gap-y-xs rounded-control border border-border bg-background px-md py-2 text-sm"
                >
                  <span className="font-medium text-foreground">
                    {formatLocalIntervalInTimeZone(
                      quoteSegment.from,
                      quoteSegment.to,
                      businessTimeZone,
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {WEEKDAY_NAMES[quoteSegment.dayOfWeek] ?? `День ${quoteSegment.dayOfWeek}`} ·{' '}
                    {quoteSegment.minutes} мин · {formatKopecksAsRubles(quoteSegment.pricePerHour)}
                    /час
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatKopecksAsRubles(quoteSegment.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
