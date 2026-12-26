import type { Hall } from '@booking/contracts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarClock, Layers, Pencil, Plus, Power, PowerOff, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { CardListLoadingSkeleton } from '../../../../components/layouts/loading-skeletons';
import { Button, buttonClassName, EmptyState, toast } from '../../../../components/ui';
import { getHallErrorMessage } from '../../../../features/halls/hall-error-messages';
import {
  HallFormDialog,
  type HallFormSubmission,
} from '../../../../features/halls/hall-form-dialog';
import {
  useCreateHall,
  useDeactivateHall,
  useHalls,
  useUpdateHall,
} from '../../../../features/halls/queries';

function HallsPage() {
  const { businessId } = Route.useParams();
  const hallsQuery = useHalls(businessId);
  const createHallMutation = useCreateHall(businessId);
  const updateHallMutation = useUpdateHall(businessId);
  const deactivateHallMutation = useDeactivateHall(businessId);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingHall, setEditingHall] = useState<Hall | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function openCreateDialog(): void {
    setEditingHall(null);
    setActionError(null);
    setIsDialogOpen(true);
  }

  function openEditDialog(hall: Hall): void {
    setEditingHall(hall);
    setActionError(null);
    setIsDialogOpen(true);
  }

  async function handleHallSubmit(submission: HallFormSubmission): Promise<void> {
    if (editingHall === null) {
      await createHallMutation.mutateAsync({
        name: submission.name,
        description: submission.description,
        capacity: submission.capacity,
        baseHourlyRate: submission.baseHourlyRate,
      });
      toast('Зал создан', {
        description: 'Расписание 10:00–22:00 на все дни и базовый тариф уже настроены.',
      });
    } else {
      await updateHallMutation.mutateAsync({
        hallId: editingHall.id,
        hallPatch: {
          name: submission.name,
          description: submission.description,
          capacity: submission.capacity,
        },
      });
      toast('Зал обновлён');
    }
    setIsDialogOpen(false);
  }

  async function handleToggleActive(hall: Hall): Promise<void> {
    setActionError(null);
    try {
      if (hall.isActive) {
        await deactivateHallMutation.mutateAsync(hall.id);
        toast('Зал деактивирован', {
          description: 'Зал скрыт из публичного бронирования, история сохранилась.',
        });
      } else {
        await updateHallMutation.mutateAsync({ hallId: hall.id, hallPatch: { isActive: true } });
        toast('Зал снова активен');
      }
    } catch (error) {
      setActionError(getHallErrorMessage(error));
    }
  }

  const halls = hallsQuery.data ?? [];
  const isMutating = deactivateHallMutation.isPending || updateHallMutation.isPending;

  return (
    <section className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Залы</h2>
          <p className="mt-xs text-sm text-muted-foreground">
            Новый зал получает расписание 10:00–22:00 на все дни и базовый тариф. Деактивированный
            зал остаётся в истории и его можно вернуть.
          </p>
        </div>
        <Button onClick={openCreateDialog}>
          <Plus aria-hidden="true" className="size-4" />
          Создать зал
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

      {hallsQuery.isPending ? <CardListLoadingSkeleton label="Загружаем залы…" /> : null}

      {hallsQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getHallErrorMessage(hallsQuery.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-md"
            onClick={() => {
              void hallsQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {hallsQuery.isSuccess && halls.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="Залов пока нет"
          description="Создайте первый зал — расписание 10:00–22:00 на все дни и базовый тариф подставятся автоматически."
          action={
            <Button onClick={openCreateDialog}>
              <Plus aria-hidden="true" className="size-4" />
              Создать зал
            </Button>
          }
        />
      ) : null}

      {halls.length > 0 ? (
        <ul className="flex flex-col gap-sm">
          {halls.map((hall) => (
            <li
              key={hall.id}
              className={
                hall.isActive
                  ? 'flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-md shadow-sm'
                  : 'flex flex-wrap items-center justify-between gap-md rounded-card border border-dashed border-border bg-card p-md shadow-sm'
              }
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-sm">
                  <h3 className="text-base font-semibold text-foreground">{hall.name}</h3>
                  <span
                    className={
                      hall.isActive
                        ? 'rounded-full bg-primary/5 px-sm py-0.5 text-xs font-medium text-primary'
                        : 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground'
                    }
                  >
                    {hall.isActive ? 'Активен' : 'Неактивен'}
                  </span>
                </div>
                {hall.description === null ? null : (
                  <p className="mt-xs text-sm text-muted-foreground">{hall.description}</p>
                )}
                <p className="mt-xs text-xs text-muted-foreground">
                  {hall.capacity === null
                    ? 'Вместимость не указана'
                    : `Вместимость: ${hall.capacity} чел.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-sm">
                <Link
                  to="/admin/$businessId/halls/$hallId/schedule"
                  params={{ businessId, hallId: hall.id }}
                  className={buttonClassName({ variant: 'secondary', size: 'sm' })}
                >
                  <CalendarClock aria-hidden="true" className="size-4" />
                  Расписание
                </Link>
                <Link
                  to="/admin/$businessId/halls/$hallId/pricing"
                  params={{ businessId, hallId: hall.id }}
                  className={buttonClassName({ variant: 'ghost', size: 'sm' })}
                >
                  <ReceiptText aria-hidden="true" className="size-4" />
                  Тарифы
                </Link>
                <Button variant="ghost" size="sm" onClick={() => openEditDialog(hall)}>
                  <Pencil aria-hidden="true" className="size-4" />
                  Изменить
                </Button>
                <Button
                  variant={hall.isActive ? 'ghost' : 'secondary'}
                  size="sm"
                  disabled={isMutating}
                  onClick={() => {
                    void handleToggleActive(hall);
                  }}
                >
                  {hall.isActive ? (
                    <PowerOff aria-hidden="true" className="size-4" />
                  ) : (
                    <Power aria-hidden="true" className="size-4" />
                  )}
                  {hall.isActive ? 'Деактивировать' : 'Активировать'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <HallFormDialog
        key={editingHall?.id ?? 'create'}
        open={isDialogOpen}
        mode={editingHall === null ? 'create' : 'edit'}
        hall={editingHall ?? undefined}
        onOpenChange={setIsDialogOpen}
        onSubmit={handleHallSubmit}
      />
    </section>
  );
}

/**
 * `/admin/$businessId/halls` route: hall list of the business with create/edit dialog, deactivation and links
 * to the schedule and pricing sections.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/halls/')({
  component: HallsPage,
});
