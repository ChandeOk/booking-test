import type { HallSchedule, HallScheduleDay } from '@booking/contracts';
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Input } from '../../components/ui';
import { formatMinuteOfDay, parseTimeOfDay, WEEKDAY_NAMES } from './schedule-time';

/**
 * Props of {@link ScheduleEditor}.
 *
 * @remarks See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export interface ScheduleEditorProps {
  readonly schedule: HallSchedule;
  readonly onChange: (nextSchedule: HallSchedule) => void;
  readonly onDraftValidityChange?: (isValid: boolean) => void;
  readonly disabled?: boolean;
  readonly idPrefix?: string;
}

function getDayIssue(
  scheduleDay: HallScheduleDay,
  timeDrafts: Readonly<Record<string, string>>,
): string | null {
  if (!scheduleDay.isWorking) {
    return null;
  }
  const opensDraft = timeDrafts[`${scheduleDay.dayOfWeek}-opens`];
  const closesDraft = timeDrafts[`${scheduleDay.dayOfWeek}-closes`];
  const hasInvalidText =
    (opensDraft !== undefined && parseTimeOfDay(opensDraft) === null) ||
    (closesDraft !== undefined && parseTimeOfDay(closesDraft) === null);
  if (hasInvalidText) {
    return 'Укажите время в формате ЧЧ:ММ, например 10:00 (допустимо 24:00).';
  }
  if (scheduleDay.opensAtMinute >= scheduleDay.closesAtMinute) {
    return 'Время закрытия должно быть позже времени открытия.';
  }
  return null;
}

/**
 * Seven-day schedule editor with working-day toggles, opening/closing time inputs and copy-to-all-days action.
 *
 * @param props - Current schedule, change callback, optional draft validity callback and disabled flag.
 * @returns Weekly schedule form rows Monday → Sunday.
 * @remarks One interval per day; times are minutes of day in the business timezone. Invalid time text stays in local drafts and blocks saving through `onDraftValidityChange`. See {@link http://localhost:3002/docs/features/schedule#frontend | Schedule frontend}.
 */
export function ScheduleEditor({
  schedule,
  onChange,
  onDraftValidityChange,
  disabled = false,
  idPrefix = 'schedule',
}: ScheduleEditorProps) {
  const [timeDrafts, setTimeDrafts] = useState<Record<string, string>>({});
  const hasInvalidDrafts = Object.keys(timeDrafts).length > 0;

  useEffect(() => {
    onDraftValidityChange?.(!hasInvalidDrafts);
  }, [hasInvalidDrafts, onDraftValidityChange]);

  const orderedDays = [...schedule.days].sort(
    (leftDay, rightDay) => leftDay.dayOfWeek - rightDay.dayOfWeek,
  );

  function updateScheduleDay(dayOfWeek: number, scheduleDayPatch: Partial<HallScheduleDay>): void {
    onChange({
      days: schedule.days.map((scheduleDay) =>
        scheduleDay.dayOfWeek === dayOfWeek ? { ...scheduleDay, ...scheduleDayPatch } : scheduleDay,
      ),
    });
  }

  function handleTimeChange(
    scheduleDay: HallScheduleDay,
    field: 'opens' | 'closes',
    rawTime: string,
  ): void {
    const draftKey = `${scheduleDay.dayOfWeek}-${field}`;
    const minuteOfDay = parseTimeOfDay(rawTime);
    setTimeDrafts((previousDrafts) => {
      const nextDrafts = { ...previousDrafts };
      if (minuteOfDay === null) {
        nextDrafts[draftKey] = rawTime;
      } else {
        delete nextDrafts[draftKey];
      }
      return nextDrafts;
    });
    if (minuteOfDay === null) {
      return;
    }
    if (field === 'opens') {
      updateScheduleDay(scheduleDay.dayOfWeek, { opensAtMinute: minuteOfDay });
    } else {
      updateScheduleDay(scheduleDay.dayOfWeek, { closesAtMinute: minuteOfDay });
    }
  }

  function copyDayToAllDays(sourceDay: HallScheduleDay): void {
    setTimeDrafts({});
    onChange({
      days: schedule.days.map((scheduleDay) => ({
        dayOfWeek: scheduleDay.dayOfWeek,
        isWorking: sourceDay.isWorking,
        opensAtMinute: sourceDay.opensAtMinute,
        closesAtMinute: sourceDay.closesAtMinute,
      })),
    });
  }

  return (
    <div className="flex flex-col gap-sm">
      {orderedDays.map((scheduleDay) => {
        const weekdayName = WEEKDAY_NAMES[scheduleDay.dayOfWeek] ?? `День ${scheduleDay.dayOfWeek}`;
        const dayIssue = getDayIssue(scheduleDay, timeDrafts);
        const opensText =
          timeDrafts[`${scheduleDay.dayOfWeek}-opens`] ??
          formatMinuteOfDay(scheduleDay.opensAtMinute);
        const closesText =
          timeDrafts[`${scheduleDay.dayOfWeek}-closes`] ??
          formatMinuteOfDay(scheduleDay.closesAtMinute);
        const areTimeInputsDisabled = disabled || !scheduleDay.isWorking;

        return (
          <div
            key={scheduleDay.dayOfWeek}
            className="flex flex-col gap-xs rounded-control border border-border bg-background p-md"
          >
            <div className="flex flex-wrap items-center gap-md">
              <label
                htmlFor={`${idPrefix}-working-${scheduleDay.dayOfWeek}`}
                className="flex min-w-36 flex-1 cursor-pointer items-center gap-sm text-sm font-medium text-foreground"
              >
                <input
                  id={`${idPrefix}-working-${scheduleDay.dayOfWeek}`}
                  type="checkbox"
                  className="size-4 accent-primary disabled:cursor-not-allowed"
                  checked={scheduleDay.isWorking}
                  disabled={disabled}
                  onChange={(event) => {
                    updateScheduleDay(scheduleDay.dayOfWeek, {
                      isWorking: event.target.checked,
                    });
                  }}
                />
                {weekdayName}
              </label>

              <div className="flex flex-wrap items-center gap-sm">
                <span className="flex items-center gap-xs text-sm text-muted-foreground">
                  с
                  <Input
                    aria-label={`Время открытия: ${weekdayName}`}
                    aria-invalid={dayIssue !== null && scheduleDay.isWorking}
                    className={
                      dayIssue !== null && scheduleDay.isWorking
                        ? 'w-24 border-destructive text-center'
                        : 'w-24 text-center'
                    }
                    value={opensText}
                    disabled={areTimeInputsDisabled}
                    inputMode="numeric"
                    placeholder="10:00"
                    onChange={(event) => {
                      handleTimeChange(scheduleDay, 'opens', event.target.value);
                    }}
                  />
                </span>
                <span className="flex items-center gap-xs text-sm text-muted-foreground">
                  до
                  <Input
                    aria-label={`Время закрытия: ${weekdayName}`}
                    aria-invalid={dayIssue !== null && scheduleDay.isWorking}
                    className={
                      dayIssue !== null && scheduleDay.isWorking
                        ? 'w-24 border-destructive text-center'
                        : 'w-24 text-center'
                    }
                    value={closesText}
                    disabled={areTimeInputsDisabled}
                    inputMode="numeric"
                    placeholder="22:00"
                    onChange={(event) => {
                      handleTimeChange(scheduleDay, 'closes', event.target.value);
                    }}
                  />
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Скопировать расписание на все дни: ${weekdayName}`}
                  onClick={() => {
                    copyDayToAllDays(scheduleDay);
                  }}
                >
                  <Copy aria-hidden="true" className="size-4" />
                  Ко всем дням
                </Button>
              </div>
            </div>

            {dayIssue === null ? null : (
              <p role="alert" className="text-sm text-destructive">
                {dayIssue}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
