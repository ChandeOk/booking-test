import { type HallSchedule, hallScheduleSchema } from '@booking/contracts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FormLoadingSkeleton } from '../../../../../components/layouts/loading-skeletons';
import { Button, buttonClassName, toast } from '../../../../../components/ui';
import { useBusiness } from '../../../../../features/businesses/api';
import { getHallErrorMessage } from '../../../../../features/halls/hall-error-messages';
import { useHall, useHallSchedule, useSaveSchedule } from '../../../../../features/halls/queries';
import { ScheduleEditor } from '../../../../../features/halls/schedule-editor';

function HallSchedulePage() {
  const { businessId, hallId } = Route.useParams();
  const businessQuery = useBusiness(businessId);
  const hallQuery = useHall(businessId, hallId);
  const scheduleQuery = useHallSchedule(businessId, hallId);
  const saveScheduleMutation = useSaveSchedule(businessId);

  const [scheduleDraft, setScheduleDraft] = useState<HallSchedule | null>(null);
  const [isTimeTextValid, setIsTimeTextValid] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);

  const scheduleData = scheduleQuery.data;
  useEffect(() => {
    if (scheduleData !== undefined) {
      setScheduleDraft(scheduleData);
    }
  }, [scheduleData]);

  const schedule = scheduleDraft ?? scheduleData ?? null;
  const isScheduleValid =
    schedule !== null && hallScheduleSchema.safeParse(schedule).success && isTimeTextValid;
  const canSave = isScheduleValid && !saveScheduleMutation.isPending;

  async function handleSave(): Promise<void> {
    if (schedule === null) {
      return;
    }
    setSaveError(null);
    try {
      await saveScheduleMutation.mutateAsync({ hallId, schedule });
      toast('Расписание сохранено', { description: 'Изменения сразу учитываются в бронировании.' });
    } catch (error) {
      setSaveError(getHallErrorMessage(error));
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
          {hallQuery.data === undefined
            ? 'Расписание зала'
            : `Расписание зала «${hallQuery.data.name}»`}
        </h2>
        <p className="text-sm text-muted-foreground">
          Время указано в таймзоне бизнеса
          {businessQuery.data === undefined ? '' : ` (${businessQuery.data.timezone})`}. Один
          интервал на день; у нерабочего дня время не учитывается.
        </p>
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

      {hallQuery.isSuccess && scheduleQuery.isPending ? (
        <FormLoadingSkeleton label="Загружаем расписание…" />
      ) : null}

      {scheduleQuery.isError ? (
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <p role="alert" className="text-sm text-destructive">
            {getHallErrorMessage(scheduleQuery.error)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-md"
            onClick={() => {
              void scheduleQuery.refetch();
            }}
          >
            Повторить
          </Button>
        </div>
      ) : null}

      {hallQuery.isSuccess && schedule !== null ? (
        <div className="flex flex-col gap-md rounded-card border border-border bg-card p-lg shadow-sm">
          <ScheduleEditor
            schedule={schedule}
            onChange={(nextSchedule) => {
              setScheduleDraft(nextSchedule);
              if (saveError !== null) {
                setSaveError(null);
              }
            }}
            onDraftValidityChange={setIsTimeTextValid}
            disabled={saveScheduleMutation.isPending}
            idPrefix="hall-schedule"
          />

          {isScheduleValid ? null : (
            <p role="alert" className="text-sm text-destructive">
              Исправьте ошибки в расписании, чтобы сохранить изменения.
            </p>
          )}

          {saveError === null ? null : (
            <p
              role="alert"
              className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
            >
              {saveError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-sm">
            <p className="text-sm text-muted-foreground">
              По умолчанию новый зал работает ежедневно с 10:00 до 22:00.
            </p>
            <Button
              disabled={!canSave}
              onClick={() => {
                void handleSave();
              }}
            >
              {saveScheduleMutation.isPending ? 'Сохраняем…' : 'Сохранить расписание'}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/**
 * `/admin/$businessId/halls/$hallId/schedule` route: seven-day schedule editor of a hall.
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export const Route = createFileRoute('/admin/$businessId/halls/$hallId/schedule')({
  component: HallSchedulePage,
});
