import type { PromoCode } from '@booking/contracts';
import { Pencil, Plus, Power, PowerOff, Ticket } from 'lucide-react';
import { useState } from 'react';
import { CardListLoadingSkeleton } from '../../components/layouts/loading-skeletons';
import { Button, EmptyState, toast } from '../../components/ui';
import { useBusiness } from '../businesses/api';
import { CopyButton } from '../businesses/copy-button';
import { PromoCodeFormDialog, type PromoCodeFormSubmission } from './promo-code-form-dialog';
import { getPromoCodeErrorMessage } from './promo-error-messages';
import {
  formatPromoDiscountValue,
  formatPromoMinAmount,
  formatPromoUsage,
  formatPromoValidityPeriod,
} from './promo-format';
import {
  useCreatePromoCode,
  useDeactivatePromoCode,
  usePromoCodes,
  useUpdatePromoCode,
} from './queries';

/**
 * Props of {@link PromoCodesPage}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export interface PromoCodesPageProps {
  readonly businessId: string;
}

/**
 * Admin promo codes page: list with discount, validity, usage and activity, create/edit dialog, copy code and
 * activate/deactivate actions.
 *
 * @param props - Business id from the route.
 * @returns Promo codes section of the business admin area.
 * @remarks `DELETE /api/businesses/:businessId/promo-codes/:promoCodeId` soft-deactivates a code; reactivation goes through `PATCH { isActive: true }`. All dates are shown in the business timezone. See {@link http://localhost:3002/docs/features/promo-codes#frontend | Promo codes frontend}.
 */
export function PromoCodesPage({ businessId }: PromoCodesPageProps) {
  const businessQuery = useBusiness(businessId);
  const promoCodesQuery = usePromoCodes(businessId);
  const createPromoCodeMutation = useCreatePromoCode(businessId);
  const updatePromoCodeMutation = useUpdatePromoCode(businessId);
  const deactivatePromoCodeMutation = useDeactivatePromoCode(businessId);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPromoCode, setEditingPromoCode] = useState<PromoCode | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const businessTimeZone = businessQuery.data?.timezone ?? 'Europe/Moscow';

  function openCreateDialog(): void {
    setEditingPromoCode(null);
    setActionError(null);
    setIsDialogOpen(true);
  }

  function openEditDialog(promoCode: PromoCode): void {
    setEditingPromoCode(promoCode);
    setActionError(null);
    setIsDialogOpen(true);
  }

  async function handlePromoCodeSubmit(submission: PromoCodeFormSubmission): Promise<void> {
    if (editingPromoCode === null) {
      const createdPromoCode = await createPromoCodeMutation.mutateAsync(submission);
      toast('Промокод создан', {
        description: `${createdPromoCode.code} · ${formatPromoDiscountValue(createdPromoCode)}`,
      });
    } else {
      await updatePromoCodeMutation.mutateAsync({
        promoCodeId: editingPromoCode.id,
        promoCodePatch: submission,
      });
      toast('Промокод обновлён', { description: submission.code });
    }
    setIsDialogOpen(false);
  }

  async function handleToggleActive(promoCode: PromoCode): Promise<void> {
    setActionError(null);
    try {
      if (promoCode.isActive) {
        await deactivatePromoCodeMutation.mutateAsync(promoCode.id);
        toast('Промокод деактивирован', {
          description: 'Код больше не применяется к новым броням; история и брони сохранены.',
        });
      } else {
        await updatePromoCodeMutation.mutateAsync({
          promoCodeId: promoCode.id,
          promoCodePatch: { isActive: true },
        });
        toast('Промокод активирован', { description: promoCode.code });
      }
    } catch (error) {
      setActionError(getPromoCodeErrorMessage(error));
    }
  }

  const promoCodes = promoCodesQuery.data ?? [];
  const isMutating = deactivatePromoCodeMutation.isPending || updatePromoCodeMutation.isPending;

  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Промокоды</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            Процентные и фиксированные скидки с лимитом использований, сроком действия и минимальной
            суммой брони. Промокод можно указать при бронировании в админке и на публичной странице.
          </p>
        </div>
        <Button onClick={openCreateDialog}>
          <Plus aria-hidden="true" className="size-4" />
          Создать промокод
        </Button>
      </div>

      {actionError === null ? null : (
        <p
          role="alert"
          className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {promoCodesQuery.isPending ? <CardListLoadingSkeleton label="Загружаем промокоды…" /> : null}

      {promoCodesQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getPromoCodeErrorMessage(promoCodesQuery.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-md"
            onClick={() => {
              void promoCodesQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {promoCodesQuery.isSuccess && promoCodes.length === 0 ? (
        <EmptyState
          icon={Ticket}
          title="Промокодов пока нет"
          description="Создайте первый промокод — например, DEMO10 со скидкой 10 %."
          action={
            <Button onClick={openCreateDialog}>
              <Plus aria-hidden="true" className="size-4" />
              Создать промокод
            </Button>
          }
        />
      ) : null}

      {promoCodes.length > 0 ? (
        <ul className="flex flex-col gap-sm">
          {promoCodes.map((promoCode) => (
            <li
              key={promoCode.id}
              className={
                promoCode.isActive
                  ? 'flex flex-col gap-md rounded-card border border-border bg-card p-md shadow-sm'
                  : 'flex flex-col gap-md rounded-card border border-dashed border-border bg-card p-md shadow-sm'
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-sm">
                <div className="flex flex-wrap items-center gap-sm">
                  <h3 className="font-mono text-base font-semibold tracking-wide text-foreground">
                    {promoCode.code}
                  </h3>
                  <span
                    className={
                      promoCode.isActive
                        ? 'rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary'
                        : 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground'
                    }
                  >
                    {promoCode.isActive ? 'Активен' : 'Неактивен'}
                  </span>
                  <CopyButton
                    value={promoCode.code}
                    label="Скопировать код"
                    copiedLabel="Код скопирован"
                    toastTitle="Код промокода скопирован"
                  />
                </div>
              </div>

              <dl className="grid gap-sm text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Скидка</dt>
                  <dd className="font-semibold text-foreground">
                    {formatPromoDiscountValue(promoCode)}
                    {promoCode.discountType === 'percent' ? ' от базы' : ' (не больше базы)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Срок действия</dt>
                  <dd className="font-medium text-foreground">
                    {formatPromoValidityPeriod(promoCode, businessTimeZone)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Использование</dt>
                  <dd className="font-medium text-foreground">{formatPromoUsage(promoCode)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Минимальная сумма</dt>
                  <dd className="font-medium text-foreground">{formatPromoMinAmount(promoCode)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-sm">
                <Button variant="ghost" size="sm" onClick={() => openEditDialog(promoCode)}>
                  <Pencil aria-hidden="true" className="size-4" />
                  Изменить
                </Button>
                <Button
                  variant={promoCode.isActive ? 'ghost' : 'secondary'}
                  size="sm"
                  disabled={isMutating}
                  onClick={() => {
                    void handleToggleActive(promoCode);
                  }}
                >
                  {promoCode.isActive ? (
                    <PowerOff aria-hidden="true" className="size-4" />
                  ) : (
                    <Power aria-hidden="true" className="size-4" />
                  )}
                  {promoCode.isActive ? 'Деактивировать' : 'Активировать'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <PromoCodeFormDialog
        key={editingPromoCode?.id ?? 'create'}
        open={isDialogOpen}
        mode={editingPromoCode === null ? 'create' : 'edit'}
        businessTimeZone={businessTimeZone}
        promoCode={editingPromoCode ?? undefined}
        onOpenChange={setIsDialogOpen}
        onSubmit={handlePromoCodeSubmit}
      />
    </section>
  );
}
