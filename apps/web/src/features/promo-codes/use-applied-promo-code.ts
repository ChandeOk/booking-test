import { promoCodeValueSchema } from '@booking/contracts';
import { useCallback, useState } from 'react';

/**
 * State and actions returned by {@link useAppliedPromoCode}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export interface AppliedPromoCodeState {
  readonly promoCodeInput: string;
  readonly setPromoCodeInput: (nextValue: string) => void;
  readonly appliedPromoCode: string | null;
  readonly promoError: string | null;
  readonly applyPromoCode: () => void;
  readonly clearPromoCode: () => void;
  readonly resetPromoCode: () => void;
  readonly rejectPromoCode: (message: string) => void;
}

const INVALID_CODE_MESSAGE = 'Код — от 3 до 32 латинских букв, цифр, «_» или «-».';

/**
 * Manages the promo code typed into a booking form, the pricing calculator or the public page and the code
 * currently applied to the quote request.
 *
 * @returns Input value, applied code, error message and stable `apply`/`clear`/`reset`/`reject` actions.
 * @remarks `applyPromoCode` validates the input with `promoCodeValueSchema` (trim + upper-case) and switches the quote
 * request to the code; the server remains the source of truth for eligibility. When the quote query fails with a
 * `PROMO_CODE_*` error for the applied code (for example after the interval changed and the minimum amount is no longer
 * met), the caller invokes `rejectPromoCode` so the code is dropped and the base quote is requested again. See
 * {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function useAppliedPromoCode(): AppliedPromoCodeState {
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);

  const applyPromoCode = useCallback((): void => {
    const parsedPromoCode = promoCodeValueSchema.safeParse(promoCodeInput);
    if (!parsedPromoCode.success) {
      setPromoError(INVALID_CODE_MESSAGE);
      return;
    }
    setPromoCodeInput(parsedPromoCode.data);
    setAppliedPromoCode(parsedPromoCode.data);
    setPromoError(null);
  }, [promoCodeInput]);

  const clearPromoCode = useCallback((): void => {
    setAppliedPromoCode(null);
    setPromoCodeInput('');
    setPromoError(null);
  }, []);

  const resetPromoCode = useCallback((): void => {
    setAppliedPromoCode(null);
    setPromoCodeInput('');
    setPromoError(null);
  }, []);

  const rejectPromoCode = useCallback((message: string): void => {
    setAppliedPromoCode(null);
    setPromoError(message);
  }, []);

  const updatePromoCodeInput = useCallback((nextValue: string): void => {
    setPromoCodeInput(nextValue);
    setPromoError(null);
  }, []);

  return {
    promoCodeInput,
    setPromoCodeInput: updatePromoCodeInput,
    appliedPromoCode,
    promoError,
    applyPromoCode,
    clearPromoCode,
    resetPromoCode,
    rejectPromoCode,
  };
}
