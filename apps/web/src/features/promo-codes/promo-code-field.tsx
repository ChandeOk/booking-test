import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
} from '../../components/ui';

/**
 * Props of {@link PromoCodeField}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export interface PromoCodeFieldProps {
  readonly inputName: string;
  readonly promoCodeInput: string;
  readonly appliedPromoCode: string | null;
  readonly promoError: string | null;
  readonly disabled?: boolean;
  readonly onPromoCodeInputChange: (nextValue: string) => void;
  readonly onApply: () => void;
  readonly onClear: () => void;
}

/**
 * Promo code input with «Применить» / «Убрать» actions and inline validation or rejection message.
 *
 * @param props - Input name, current values, error message and callbacks.
 * @returns Field with the promo code input and action button.
 * @remarks Used on the public booking page, in the admin create-booking dialog and in the pricing calculator. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PromoCodeField({
  inputName,
  promoCodeInput,
  appliedPromoCode,
  promoError,
  disabled = false,
  onPromoCodeInputChange,
  onApply,
  onClear,
}: PromoCodeFieldProps) {
  const isApplied = appliedPromoCode !== null;
  const isApplyDisabled = disabled || promoCodeInput.trim() === '';

  return (
    <Field name={inputName}>
      <FieldLabel>Промокод</FieldLabel>
      <div className="flex flex-wrap items-start gap-sm">
        <Input
          name={inputName}
          value={promoCodeInput}
          placeholder="Например, DEMO10"
          autoComplete="off"
          className="min-w-40 flex-1 uppercase"
          disabled={disabled}
          aria-invalid={promoError !== null}
          onChange={(event) => onPromoCodeInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              if (!isApplyDisabled) {
                onApply();
              }
            }
          }}
        />
        {isApplied ? (
          <Button type="button" variant="secondary" disabled={disabled} onClick={onClear}>
            Убрать
          </Button>
        ) : (
          <Button type="button" variant="secondary" disabled={isApplyDisabled} onClick={onApply}>
            Применить
          </Button>
        )}
      </div>
      {appliedPromoCode === null ? null : (
        <FieldDescription>Применён промокод {appliedPromoCode}.</FieldDescription>
      )}
      {promoError === null ? null : <FieldError>{promoError}</FieldError>}
    </Field>
  );
}
