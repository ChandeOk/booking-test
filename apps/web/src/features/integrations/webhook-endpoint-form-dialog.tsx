import {
  createWebhookEndpointSchema,
  type WebhookEndpoint,
  type WebhookEventType,
  webhookEventTypeSchema,
} from '@booking/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  CheckboxIndicator,
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
} from '../../components/ui';
import { getIntegrationErrorMessage } from './integration-error-messages';
import { WEBHOOK_EVENT_LABELS } from './integration-format';

/**
 * Values submitted by {@link WebhookEndpointFormDialog}.
 *
 * @remarks `isActive` is sent on both create and edit (`createWebhookEndpointSchema` accepts it optionally). See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#api | Outgoing webhook API}.
 */
export interface WebhookEndpointFormSubmission {
  readonly url: string;
  readonly events: WebhookEventType[];
  readonly isActive: boolean;
}

/**
 * Props of {@link WebhookEndpointFormDialog}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export interface WebhookEndpointFormDialogProps {
  readonly open: boolean;
  readonly mode: 'create' | 'edit';
  readonly endpoint?: WebhookEndpoint;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSubmit: (submission: WebhookEndpointFormSubmission) => Promise<void>;
}

const EVENT_OPTIONS = webhookEventTypeSchema.options;
const DEFAULT_ENDPOINT_URL = 'http://mock-external:3003/webhooks/booking';

/**
 * Controlled dialog with the create/edit form of a webhook endpoint.
 *
 * @param props - Open state, mode, edited endpoint, close callback and async submit callback.
 * @returns Dialog with URL, subscribed event checkboxes and the activity flag.
 * @remarks Local validation checks the URL (`createWebhookEndpointSchema.shape.url`) and that at least one event is
 * selected; API errors are shown via `getIntegrationErrorMessage`. The signing secret is not part of this form: it is
 * shown once after creation and on secret rotation. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export function WebhookEndpointFormDialog({
  open,
  mode,
  endpoint,
  onOpenChange,
  onSubmit,
}: WebhookEndpointFormDialogProps) {
  const [urlText, setUrlText] = useState(DEFAULT_ENDPOINT_URL);
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventType[]>([...EVENT_OPTIONS]);
  const [isActive, setIsActive] = useState(true);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setUrlText(endpoint?.url ?? DEFAULT_ENDPOINT_URL);
    setSelectedEvents(endpoint === undefined ? [...EVENT_OPTIONS] : [...endpoint.events]);
    setIsActive(endpoint?.isActive ?? true);
    setUrlError(null);
    setEventsError(null);
    setFormError(null);
  }, [open, endpoint]);

  const isCreateMode = mode === 'create';

  function toggleEvent(eventType: WebhookEventType): void {
    setEventsError(null);
    setSelectedEvents((currentEvents) =>
      currentEvents.includes(eventType)
        ? currentEvents.filter((currentEvent) => currentEvent !== eventType)
        : [...currentEvents, eventType],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedUrl = urlText.trim();
    const parsedUrl = createWebhookEndpointSchema.shape.url.safeParse(trimmedUrl);
    const orderedEvents = EVENT_OPTIONS.filter((eventOption) =>
      selectedEvents.includes(eventOption),
    );
    let hasErrors = false;
    if (!parsedUrl.success) {
      setUrlError('Укажите корректный адрес, начинающийся с http:// или https://.');
      hasErrors = true;
    } else {
      setUrlError(null);
    }
    if (orderedEvents.length === 0) {
      setEventsError('Выберите хотя бы одно событие.');
      hasErrors = true;
    } else {
      setEventsError(null);
    }
    if (hasErrors) {
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({ url: trimmedUrl, events: orderedEvents, isActive });
    } catch (error) {
      setFormError(getIntegrationErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  let submitButtonLabel = 'Сохранить';
  if (isSubmitting) {
    submitButtonLabel = 'Сохранение…';
  } else if (isCreateMode) {
    submitButtonLabel = 'Создать вебхук';
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{isCreateMode ? 'Новый вебхук' : 'Изменить вебхук'}</DialogTitle>
        <DialogDescription>
          Платформа отправит подписанные POST-запросы на адрес при наступлении выбранных событий.
          Секрет подписи показывается один раз при создании и ротации.
        </DialogDescription>

        <form className="mt-lg flex flex-col gap-md" noValidate onSubmit={handleSubmit}>
          <Field name="webhookEndpointUrl">
            <FieldLabel>Адрес приёма событий</FieldLabel>
            <Input
              name="webhookEndpointUrl"
              type="url"
              value={urlText}
              placeholder={DEFAULT_ENDPOINT_URL}
              disabled={isSubmitting}
              aria-invalid={urlError !== null}
              onChange={(event) => {
                setUrlText(event.target.value);
                if (urlError !== null) {
                  setUrlError(null);
                }
              }}
            />
            <FieldDescription>
              Для демонстрации с имитацией внешней системы: {DEFAULT_ENDPOINT_URL} (внутри сети
              Docker Compose).
            </FieldDescription>
            {urlError === null ? null : <FieldError>{urlError}</FieldError>}
          </Field>

          <fieldset className="flex flex-col gap-sm rounded-control border border-border p-md">
            <legend className="px-xs text-sm font-medium text-foreground">События</legend>
            {EVENT_OPTIONS.map((eventOption) => (
              <label
                key={eventOption}
                htmlFor={`webhookEvent-${eventOption}`}
                className="flex cursor-pointer items-start gap-sm text-sm text-foreground"
              >
                <Checkbox
                  id={`webhookEvent-${eventOption}`}
                  name="webhookEndpointEvents"
                  value={eventOption}
                  className="mt-0.5"
                  checked={selectedEvents.includes(eventOption)}
                  disabled={isSubmitting}
                  onCheckedChange={() => toggleEvent(eventOption)}
                >
                  <CheckboxIndicator />
                </Checkbox>
                <span>
                  <span className="font-medium">{WEBHOOK_EVENT_LABELS[eventOption]}</span>{' '}
                  <code className="rounded bg-muted px-1 text-xs">{eventOption}</code>
                </span>
              </label>
            ))}
            <FieldDescription>
              Отправляются только события из выбранного списка; изменения списка влияют на события
              после сохранения.
            </FieldDescription>
            {eventsError === null ? null : <FieldError>{eventsError}</FieldError>}
          </fieldset>

          <div className="flex flex-col gap-xs">
            <label
              htmlFor="webhookEndpointIsActive"
              className="flex cursor-pointer items-center gap-sm text-sm font-medium text-foreground"
            >
              <Checkbox
                id="webhookEndpointIsActive"
                name="webhookEndpointIsActive"
                checked={isActive}
                disabled={isSubmitting}
                onCheckedChange={(isChecked) => setIsActive(isChecked === true)}
              >
                <CheckboxIndicator />
              </Checkbox>
              Вебхук активен
            </label>
            <p className="text-xs text-muted-foreground">
              Неактивный вебхук не получает новые события; журнал доставок сохраняется.
            </p>
          </div>

          {formError === null ? null : (
            <p
              role="alert"
              className="rounded-control border border-destructive/30 bg-card px-md py-sm text-sm text-destructive"
            >
              {formError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-sm">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {submitButtonLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
