import { getUncoveredPricingIntervals, type PricingRule } from '@booking/contracts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { CardListLoadingSkeleton } from '../../../../../components/layouts/loading-skeletons';
import { Button, buttonClassName, EmptyState, toast } from '../../../../../components/ui';
import { useBusiness } from '../../../../../features/businesses/api';
import { getHallErrorMessage } from '../../../../../features/halls/hall-error-messages';
import { useHall } from '../../../../../features/halls/queries';
import { formatMinuteOfDay, WEEKDAY_NAMES } from '../../../../../features/halls/schedule-time';
import {
  describeUncoveredIntervals,
  formatDurationThreshold,
} from '../../../../../features/pricing/format';
import { PricingCalculator } from '../../../../../features/pricing/pricing-calculator';
import { getPricingErrorMessage } from '../../../../../features/pricing/pricing-error-messages';
import {
  PricingRuleDialog,
  type PricingRuleSubmission,
} from '../../../../../features/pricing/pricing-rule-dialog';
import {
  useCreatePricingRule,
  useDeletePricingRule,
  usePricingRules,
  useUpdatePricingRule,
} from '../../../../../features/pricing/queries';
import { formatKopecksAsRubles } from '../../../../../lib/money';

function HallPricingPage() {
  const { businessId, hallId } = Route.useParams();
  const businessQuery = useBusiness(businessId);
  const hallQuery = useHall(businessId, hallId);
  const pricingRulesQuery = usePricingRules(businessId, hallId);
  const createPricingRuleMutation = useCreatePricingRule(businessId, hallId);
  const updatePricingRuleMutation = useUpdatePricingRule(businessId, hallId);
  const deletePricingRuleMutation = useDeletePricingRule(businessId, hallId);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const rules = pricingRulesQuery.data ?? [];
  const uncoveredIntervals = getUncoveredPricingIntervals(rules);

  function openCreateDialog(): void {
    setEditingRule(null);
    setActionError(null);
    setIsDialogOpen(true);
  }

  function openEditDialog(pricingRule: PricingRule): void {
    setEditingRule(pricingRule);
    setActionError(null);
    setIsDialogOpen(true);
  }

  async function handleRuleSubmit(submission: PricingRuleSubmission): Promise<void> {
    if (editingRule === null) {
      await createPricingRuleMutation.mutateAsync(submission);
      toast('Правило создано');
    } else {
      await updatePricingRuleMutation.mutateAsync({
        ruleId: editingRule.id,
        rulePatch: submission,
      });
      toast('Правило сохранено');
    }
    setIsDialogOpen(false);
  }

  async function handleDeleteRule(pricingRule: PricingRule): Promise<void> {
    setActionError(null);
    try {
      await deletePricingRuleMutation.mutateAsync(pricingRule.id);
      toast('Правило удалено');
    } catch (error) {
      setActionError(getPricingErrorMessage(error));
    }
  }

  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-col gap-xs">
        <Link
          to="/admin/$businessId/halls"
          params={{ businessId }}
          className="inline-flex w-fit items-center gap-xs text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />К списку залов
        </Link>
        <h2 className="text-lg font-semibold text-foreground">
          {hallQuery.data === undefined ? 'Тарифы зала' : `Тарифы зала «${hallQuery.data.name}»`}
        </h2>
        <p className="text-sm text-muted-foreground">
          Правила выбираются по специфичности: конкретный день важнее «любого дня», затем больший
          порог длительности. Базовый тариф создаётся вместе с залом — его можно менять, но нельзя
          удалить.
        </p>
        {hallQuery.data !== undefined && !hallQuery.data.isActive ? (
          <p className="rounded-control bg-muted px-md py-sm text-sm text-muted-foreground">
            Зал неактивен: публичное бронирование его не показывает, но правила можно настроить
            заранее.
          </p>
        ) : null}
      </div>

      {hallQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getHallErrorMessage(hallQuery.error)}
          </p>
          <Link
            to="/admin/$businessId/halls"
            params={{ businessId }}
            className={buttonClassName({ variant: 'secondary', size: 'sm', className: 'mt-md' })}
          >
            К списку залов
          </Link>
        </div>
      ) : null}

      {hallQuery.isSuccess && pricingRulesQuery.isPending ? (
        <CardListLoadingSkeleton label="Загружаем правила тарифов…" />
      ) : null}

      {pricingRulesQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getPricingErrorMessage(pricingRulesQuery.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-md"
            onClick={() => {
              void pricingRulesQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {hallQuery.isSuccess && pricingRulesQuery.isSuccess ? (
        <div className="grid items-start gap-lg xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-md">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Правила тарифов ({rules.length})
                </h3>
                <p className="mt-xs text-sm text-muted-foreground">
                  Окно времени — в таймзоне бизнеса. Ставка указана за час; длительность брони
                  проверяется по общему интервалу.
                </p>
              </div>
              <Button onClick={openCreateDialog}>
                <Plus aria-hidden="true" className="size-4" />
                Добавить правило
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

            {uncoveredIntervals.length > 0 ? (
              <div
                role="alert"
                className="rounded-control border border-accent/40 bg-accent/10 px-md py-sm text-sm text-foreground"
              >
                <p className="font-semibold">Есть непокрытые интервалы</p>
                <p className="mt-xs">
                  Базовые правила (порог 0 мин) не покрывают:{' '}
                  {describeUncoveredIntervals(uncoveredIntervals)}.
                </p>
                <p className="mt-xs text-muted-foreground">
                  Бронирования в эти интервалы вернут ошибку «нет подходящего тарифа» — расширьте
                  окно базового правила или добавьте правило на день.
                </p>
              </div>
            ) : null}

            {rules.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Правил тарифов пока нет"
                description="Добавьте первое правило — например, базовый тариф для всех дней."
                action={
                  <Button onClick={openCreateDialog}>
                    <Plus aria-hidden="true" className="size-4" />
                    Добавить правило
                  </Button>
                }
              />
            ) : (
              <ul className="flex flex-col gap-sm">
                {rules.map((pricingRule) => {
                  const dayLabel =
                    pricingRule.dayOfWeek === null
                      ? 'Любой день'
                      : (WEEKDAY_NAMES[pricingRule.dayOfWeek] ?? `День ${pricingRule.dayOfWeek}`);
                  return (
                    <li
                      key={pricingRule.id}
                      className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-md shadow-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-sm">
                          <h4 className="text-base font-semibold text-foreground">{dayLabel}</h4>
                          {pricingRule.isFallback ? (
                            <span className="rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary">
                              Базовый тариф
                            </span>
                          ) : null}
                          <span className="rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground">
                            {formatMinuteOfDay(pricingRule.startsAtMinute)}–
                            {formatMinuteOfDay(pricingRule.endsAtMinute)}
                          </span>
                        </div>
                        <p className="mt-xs text-sm text-muted-foreground">
                          {formatDurationThreshold(pricingRule.durationFromMinutes)} ·{' '}
                          <span className="font-semibold text-foreground">
                            {formatKopecksAsRubles(pricingRule.pricePerHour)}
                          </span>{' '}
                          в час
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-sm">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={deletePricingRuleMutation.isPending}
                          onClick={() => openEditDialog(pricingRule)}
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                          Изменить
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={pricingRule.isFallback || deletePricingRuleMutation.isPending}
                          title={
                            pricingRule.isFallback ? 'Базовое правило нельзя удалить' : undefined
                          }
                          onClick={() => {
                            void handleDeleteRule(pricingRule);
                          }}
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                          Удалить
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {businessQuery.data === undefined ? null : (
            <PricingCalculator
              businessId={businessId}
              hallId={hallId}
              businessTimeZone={businessQuery.data.timezone}
            />
          )}
        </div>
      ) : null}

      <PricingRuleDialog
        key={editingRule?.id ?? 'create'}
        open={isDialogOpen}
        mode={editingRule === null ? 'create' : 'edit'}
        rule={editingRule ?? undefined}
        onOpenChange={setIsDialogOpen}
        onSubmit={handleRuleSubmit}
      />
    </section>
  );
}

/**
 * `/admin/$businessId/halls/$hallId/pricing` route: pricing rule list with create/edit/delete, uncovered
 * interval warning and the quote calculator preview.
 *
 * @remarks Rules are managed by `owner` and `admin`; the fallback base tariff rule can be edited but not deleted. See {@link http://localhost:3002/docs/features/pricing#frontend | Pricing frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/halls/$hallId/pricing')({
  component: HallPricingPage,
});
