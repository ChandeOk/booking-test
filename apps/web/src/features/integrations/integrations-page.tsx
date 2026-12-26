import type {
  ApiKey,
  WebhookDelivery,
  WebhookDeliveryStatus,
  WebhookEndpoint,
  WebhookEventType,
} from '@booking/contracts';
import { webhookDeliveryStatusSchema, webhookEventTypeSchema } from '@booking/contracts';
import { ExternalLink, Pencil, Plus, Power, PowerOff, RefreshCw, RotateCcw } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  Button,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  toast,
} from '../../components/ui';
import { useBusiness } from '../businesses/api';
import { getIntegrationErrorMessage } from './integration-error-messages';
import {
  formatIntegrationDateTime,
  formatIntegrationJson,
  WEBHOOK_DELIVERY_STATUS_LABELS,
  WEBHOOK_EVENT_LABELS,
} from './integration-format';
import {
  useApiKeys,
  useCreateApiKey,
  useCreateWebhookEndpoint,
  useDeactivateWebhookEndpoint,
  useRetryWebhookDelivery,
  useRevokeApiKey,
  useRotateWebhookEndpointSecret,
  useUpdateWebhookEndpoint,
  useWebhookDeliveries,
  useWebhookEndpoints,
} from './queries';
import { type RevealedSecret, SecretRevealDialog } from './secret-reveal-dialog';
import {
  WebhookEndpointFormDialog,
  type WebhookEndpointFormSubmission,
} from './webhook-endpoint-form-dialog';

/**
 * Props of {@link IntegrationsPage}.
 *
 * @remarks See {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend}.
 */
export interface IntegrationsPageProps {
  readonly businessId: string;
}

type DeliveryStatusFilter = 'all' | WebhookDeliveryStatus;
type DeliveryEventTypeFilter = 'all' | WebhookEventType;

interface RevealedSecretState {
  readonly title: string;
  readonly description: string;
  readonly secrets: readonly RevealedSecret[];
}

const STATUS_FILTER_OPTIONS: { readonly value: DeliveryStatusFilter; readonly label: string }[] = [
  { value: 'all', label: 'Все статусы' },
  ...webhookDeliveryStatusSchema.options.map((statusOption) => ({
    value: statusOption,
    label: WEBHOOK_DELIVERY_STATUS_LABELS[statusOption],
  })),
];

const EVENT_FILTER_OPTIONS: { readonly value: DeliveryEventTypeFilter; readonly label: string }[] =
  [
    { value: 'all', label: 'Все события' },
    ...webhookEventTypeSchema.options.map((eventOption) => ({
      value: eventOption,
      label: `${WEBHOOK_EVENT_LABELS[eventOption]} (${eventOption})`,
    })),
  ];

const MOCK_EXTERNAL_URL = 'http://localhost:3003';
const MOCK_WEBHOOK_URL = 'http://mock-external:3003/webhooks/booking';

function formatDeliveryAttempts(delivery: WebhookDelivery, businessTimeZone: string): string {
  if (delivery.status === 'pending') {
    return `след. ${formatIntegrationDateTime(delivery.nextAttemptAt, businessTimeZone)}`;
  }
  if (delivery.deliveredAt === null) {
    return '—';
  }
  return `доставлено ${formatIntegrationDateTime(delivery.deliveredAt, businessTimeZone)}`;
}

function getDeliveryStatusClassName(status: WebhookDeliveryStatus): string {
  if (status === 'delivered') {
    return 'rounded-full bg-primary/10 px-sm py-0.5 text-xs font-medium text-primary';
  }
  if (status === 'pending') {
    return 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground';
  }
  return 'rounded-full bg-destructive/10 px-sm py-0.5 text-xs font-medium text-destructive';
}

/**
 * Admin integrations page: «Webhooks» tab (endpoint CRUD, secret rotation, delivery log with filters, payload dialog and
 * manual redelivery of dead-letter deliveries) and «API-ключи» tab (create with one-time secret, revoke).
 *
 * @param props - Business id from the route.
 * @returns Integrations section of the business admin area with a mock-external hint.
 * @remarks Secrets are shown once via `SecretRevealDialog` after endpoint creation, secret rotation and API key
 * creation. Dates are displayed in the business timezone. See
 * {@link http://localhost:3002/docs/integrations/outgoing-webhooks#frontend | Integrations frontend} and
 * {@link http://localhost:3002/docs/integrations/incoming-api#api | Incoming API management}.
 */
export function IntegrationsPage({ businessId }: IntegrationsPageProps) {
  const businessQuery = useBusiness(businessId);
  const businessTimeZone = businessQuery.data?.timezone ?? 'Europe/Moscow';

  const webhookEndpointsQuery = useWebhookEndpoints(businessId);
  const apiKeysQuery = useApiKeys(businessId);
  const createWebhookEndpointMutation = useCreateWebhookEndpoint(businessId);
  const updateWebhookEndpointMutation = useUpdateWebhookEndpoint(businessId);
  const rotateWebhookEndpointSecretMutation = useRotateWebhookEndpointSecret(businessId);
  const deactivateWebhookEndpointMutation = useDeactivateWebhookEndpoint(businessId);
  const retryWebhookDeliveryMutation = useRetryWebhookDelivery(businessId);
  const createApiKeyMutation = useCreateApiKey(businessId);
  const revokeApiKeyMutation = useRevokeApiKey(businessId);

  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState<DeliveryStatusFilter>('all');
  const [deliveryEventTypeFilter, setDeliveryEventTypeFilter] =
    useState<DeliveryEventTypeFilter>('all');
  const webhookDeliveriesQuery = useWebhookDeliveries(businessId, {
    status: deliveryStatusFilter === 'all' ? undefined : deliveryStatusFilter,
    eventType: deliveryEventTypeFilter === 'all' ? undefined : deliveryEventTypeFilter,
  });

  const [isEndpointDialogOpen, setIsEndpointDialogOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState<WebhookEndpoint | null>(null);
  const [revealedSecretState, setRevealedSecretState] = useState<RevealedSecretState | null>(null);
  const [webhookActionError, setWebhookActionError] = useState<string | null>(null);
  const [viewingDelivery, setViewingDelivery] = useState<WebhookDelivery | null>(null);
  const [apiKeyName, setApiKeyName] = useState('');
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);

  const endpoints = webhookEndpointsQuery.data ?? [];
  const deliveries = webhookDeliveriesQuery.data ?? [];
  const apiKeys = apiKeysQuery.data ?? [];
  const endpointUrlById = new Map(endpoints.map((endpoint) => [endpoint.id, endpoint.url]));
  const isEndpointMutating =
    createWebhookEndpointMutation.isPending ||
    updateWebhookEndpointMutation.isPending ||
    rotateWebhookEndpointSecretMutation.isPending ||
    deactivateWebhookEndpointMutation.isPending;

  function openCreateEndpointDialog(): void {
    setEditingEndpoint(null);
    setWebhookActionError(null);
    setIsEndpointDialogOpen(true);
  }

  function openEditEndpointDialog(endpoint: WebhookEndpoint): void {
    setEditingEndpoint(endpoint);
    setWebhookActionError(null);
    setIsEndpointDialogOpen(true);
  }

  async function handleEndpointSubmit(submission: WebhookEndpointFormSubmission): Promise<void> {
    if (editingEndpoint === null) {
      const createdEndpoint = await createWebhookEndpointMutation.mutateAsync(submission);
      setIsEndpointDialogOpen(false);
      setRevealedSecretState({
        title: 'Webhook endpoint создан',
        description:
          'Скопируйте секрет подписи — он показывается один раз. Им подписываются заголовок X-Webhook-Timestamp и тело запроса (HMAC-SHA256).',
        secrets: [{ label: 'Секрет подписи', value: createdEndpoint.secret }],
      });
      toast('Webhook endpoint создан', { description: createdEndpoint.url });
      return;
    }
    await updateWebhookEndpointMutation.mutateAsync({
      endpointId: editingEndpoint.id,
      endpointPatch: submission,
    });
    setIsEndpointDialogOpen(false);
    toast('Webhook endpoint обновлён', { description: submission.url });
  }

  async function handleRotateSecret(endpoint: WebhookEndpoint): Promise<void> {
    setWebhookActionError(null);
    try {
      const rotatedEndpoint = await rotateWebhookEndpointSecretMutation.mutateAsync(endpoint.id);
      setRevealedSecretState({
        title: 'Секрет подписи обновлён',
        description:
          'Старый секрет больше не действует. Скопируйте новый секрет — он показывается один раз.',
        secrets: [{ label: 'Новый секрет подписи', value: rotatedEndpoint.secret }],
      });
      toast('Секрет подписи обновлён', { description: endpoint.url });
    } catch (error) {
      setWebhookActionError(getIntegrationErrorMessage(error));
    }
  }

  async function handleToggleEndpointActive(endpoint: WebhookEndpoint): Promise<void> {
    setWebhookActionError(null);
    try {
      if (endpoint.isActive) {
        await deactivateWebhookEndpointMutation.mutateAsync(endpoint.id);
        toast('Webhook endpoint деактивирован', {
          description: 'Новые события не отправляются; журнал доставок сохранён.',
        });
      } else {
        await updateWebhookEndpointMutation.mutateAsync({
          endpointId: endpoint.id,
          endpointPatch: { isActive: true },
        });
        toast('Webhook endpoint активирован', { description: endpoint.url });
      }
    } catch (error) {
      setWebhookActionError(getIntegrationErrorMessage(error));
    }
  }

  async function handleRetryDelivery(delivery: WebhookDelivery): Promise<void> {
    setWebhookActionError(null);
    try {
      await retryWebhookDeliveryMutation.mutateAsync(delivery.id);
      toast('Доставка поставлена в очередь', {
        description: 'Лимит попыток сброшен, воркер повторит отправку в течение нескольких секунд.',
      });
    } catch (error) {
      setWebhookActionError(getIntegrationErrorMessage(error));
    }
  }

  async function handleCreateApiKey(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedName = apiKeyName.trim();
    if (trimmedName === '' || trimmedName.length > 80) {
      setApiKeyError('Укажите название ключа длиной от 1 до 80 символов.');
      return;
    }
    setApiKeyError(null);
    try {
      const createdKey = await createApiKeyMutation.mutateAsync({ name: trimmedName });
      setApiKeyName('');
      setRevealedSecretState({
        title: 'API-ключ создан',
        description:
          'Скопируйте ключ и передайте внешней системе в заголовке X-Api-Key. Полностью ключ показывается один раз; в списке останется только префикс.',
        secrets: [{ label: 'X-Api-Key', value: createdKey.secret }],
      });
      toast('API-ключ создан', { description: createdKey.apiKey.name });
    } catch (error) {
      setApiKeyError(getIntegrationErrorMessage(error));
    }
  }

  async function handleRevokeApiKey(apiKey: ApiKey): Promise<void> {
    setApiKeyError(null);
    try {
      await revokeApiKeyMutation.mutateAsync(apiKey.id);
      toast('API-ключ отозван', { description: `${apiKey.name} · ${apiKey.keyPrefix}…` });
    } catch (error) {
      setApiKeyError(getIntegrationErrorMessage(error));
    }
  }

  let endpointsContent: ReactNode;
  if (webhookEndpointsQuery.isPending) {
    endpointsContent = (
      <p className="text-sm text-muted-foreground">Загружаем webhook endpoints…</p>
    );
  } else if (webhookEndpointsQuery.isError) {
    endpointsContent = (
      <div className="rounded-card border border-border bg-card p-lg shadow-sm">
        <p role="alert" className="text-sm text-destructive">
          {getIntegrationErrorMessage(webhookEndpointsQuery.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-md"
          onClick={() => {
            void webhookEndpointsQuery.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  } else if (endpoints.length === 0) {
    endpointsContent = (
      <div className="flex flex-col items-start gap-md rounded-card border border-dashed border-border bg-card p-lg shadow-sm">
        <p className="text-sm text-muted-foreground">
          Webhook endpoints пока не настроены. Создайте endpoint с URL{' '}
          <code className="rounded bg-muted px-1 text-xs">{MOCK_WEBHOOK_URL}</code> — и события
          бронирований начнут приходить в mock-external.
        </p>
        <Button onClick={openCreateEndpointDialog}>
          <Plus aria-hidden="true" className="size-4" />
          Добавить endpoint
        </Button>
      </div>
    );
  } else {
    endpointsContent = (
      <ul className="flex flex-col gap-sm">
        {endpoints.map((endpoint) => (
          <li
            key={endpoint.id}
            className={
              endpoint.isActive
                ? 'flex flex-col gap-md rounded-card border border-border bg-card p-md shadow-sm'
                : 'flex flex-col gap-md rounded-card border border-dashed border-border bg-card p-md shadow-sm'
            }
          >
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-sm">
                  <code className="break-all rounded bg-muted px-sm py-1 font-mono text-sm text-foreground">
                    {endpoint.url}
                  </code>
                  <span
                    className={
                      endpoint.isActive
                        ? 'rounded-full bg-primary/10 px-sm py-0.5 text-xs font-medium text-primary'
                        : 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground'
                    }
                  >
                    {endpoint.isActive ? 'Активен' : 'Неактивен'}
                  </span>
                </div>
                <div className="mt-sm flex flex-wrap items-center gap-xs">
                  {endpoint.events.map((eventType) => (
                    <span
                      key={eventType}
                      className="rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-foreground"
                    >
                      {WEBHOOK_EVENT_LABELS[eventType]}{' '}
                      <code className="font-mono text-[11px]">{eventType}</code>
                    </span>
                  ))}
                </div>
                <p className="mt-xs text-xs text-muted-foreground">
                  Создан {formatIntegrationDateTime(endpoint.createdAt, businessTimeZone)} · изменён{' '}
                  {formatIntegrationDateTime(endpoint.updatedAt, businessTimeZone)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-sm">
              <Button
                variant="secondary"
                size="sm"
                disabled={isEndpointMutating}
                onClick={() => {
                  void handleRotateSecret(endpoint);
                }}
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                Ротировать секрет
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openEditEndpointDialog(endpoint)}>
                <Pencil aria-hidden="true" className="size-4" />
                Изменить
              </Button>
              <Button
                variant={endpoint.isActive ? 'ghost' : 'secondary'}
                size="sm"
                disabled={isEndpointMutating}
                onClick={() => {
                  void handleToggleEndpointActive(endpoint);
                }}
              >
                {endpoint.isActive ? (
                  <PowerOff aria-hidden="true" className="size-4" />
                ) : (
                  <Power aria-hidden="true" className="size-4" />
                )}
                {endpoint.isActive ? 'Деактивировать' : 'Активировать'}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  let deliveriesContent: ReactNode;
  if (webhookDeliveriesQuery.isPending) {
    deliveriesContent = <p className="text-sm text-muted-foreground">Загружаем журнал доставок…</p>;
  } else if (webhookDeliveriesQuery.isError) {
    deliveriesContent = (
      <div className="rounded-card border border-border bg-card p-lg shadow-sm">
        <p role="alert" className="text-sm text-destructive">
          {getIntegrationErrorMessage(webhookDeliveriesQuery.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-md"
          onClick={() => {
            void webhookDeliveriesQuery.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  } else if (deliveries.length === 0) {
    deliveriesContent = (
      <div className="rounded-card border border-dashed border-border bg-card p-lg shadow-sm">
        <p className="text-sm text-muted-foreground">
          Доставок пока нет. Создайте, перенесите или отмените бронь — события появятся здесь и
          будут отправлены активным endpoint&apos;ам.
        </p>
      </div>
    );
  } else {
    deliveriesContent = (
      <div className="overflow-x-auto rounded-card border border-border bg-card shadow-sm">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground uppercase">
            <tr>
              <th className="px-md py-sm font-semibold">Событие</th>
              <th className="px-md py-sm font-semibold">Endpoint</th>
              <th className="px-md py-sm font-semibold">Статус</th>
              <th className="px-md py-sm font-semibold">Попытки</th>
              <th className="px-md py-sm font-semibold">Когда</th>
              <th className="px-md py-sm font-semibold">Ответ / ошибка</th>
              <th className="px-md py-sm font-semibold">Действия</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.map((delivery) => (
              <tr key={delivery.id} className="border-b border-border/70 last:border-b-0">
                <td className="px-md py-sm align-top">
                  <span className="font-medium text-foreground">
                    {WEBHOOK_EVENT_LABELS[delivery.eventType]}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    <code>{delivery.eventType}</code>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    created {formatIntegrationDateTime(delivery.createdAt, businessTimeZone)}
                  </span>
                </td>
                <td className="max-w-64 px-md py-sm align-top">
                  <code className="block break-all text-xs">
                    {endpointUrlById.get(delivery.endpointId) ?? delivery.endpointId}
                  </code>
                </td>
                <td className="px-md py-sm align-top">
                  <span className={getDeliveryStatusClassName(delivery.status)}>
                    {WEBHOOK_DELIVERY_STATUS_LABELS[delivery.status]}
                  </span>
                </td>
                <td className="px-md py-sm align-top">
                  <span className="font-medium text-foreground">{delivery.attempts}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDeliveryAttempts(delivery, businessTimeZone)}
                  </span>
                </td>
                <td className="px-md py-sm align-top text-xs text-muted-foreground">
                  {formatIntegrationDateTime(delivery.createdAt, businessTimeZone)}
                </td>
                <td className="max-w-56 px-md py-sm align-top text-xs">
                  {delivery.lastResponseStatus === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <span className="font-medium text-foreground">
                      HTTP {delivery.lastResponseStatus}
                    </span>
                  )}
                  {delivery.lastError === null ? null : (
                    <span className="mt-xs block break-words text-destructive">
                      {delivery.lastError}
                    </span>
                  )}
                </td>
                <td className="px-md py-sm align-top">
                  <div className="flex flex-wrap gap-sm">
                    <Button variant="ghost" size="sm" onClick={() => setViewingDelivery(delivery)}>
                      Payload
                    </Button>
                    {delivery.status === 'failed' ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={retryWebhookDeliveryMutation.isPending}
                        onClick={() => {
                          void handleRetryDelivery(delivery);
                        }}
                      >
                        <RotateCcw aria-hidden="true" className="size-4" />
                        Повторить
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  let apiKeysContent: ReactNode;
  if (apiKeysQuery.isPending) {
    apiKeysContent = <p className="text-sm text-muted-foreground">Загружаем API-ключи…</p>;
  } else if (apiKeysQuery.isError) {
    apiKeysContent = (
      <div className="rounded-card border border-border bg-card p-lg shadow-sm">
        <p role="alert" className="text-sm text-destructive">
          {getIntegrationErrorMessage(apiKeysQuery.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-md"
          onClick={() => {
            void apiKeysQuery.refetch();
          }}
        >
          Повторить
        </Button>
      </div>
    );
  } else if (apiKeys.length === 0) {
    apiKeysContent = (
      <div className="rounded-card border border-dashed border-border bg-card p-lg shadow-sm">
        <p className="text-sm text-muted-foreground">
          API-ключей пока нет. Создайте ключ и передайте его внешней системе в заголовке{' '}
          <code className="rounded bg-muted px-1 text-xs">X-Api-Key</code>.
        </p>
      </div>
    );
  } else {
    apiKeysContent = (
      <ul className="flex flex-col gap-sm">
        {apiKeys.map((apiKey) => (
          <li
            key={apiKey.id}
            className="flex flex-wrap items-center justify-between gap-md rounded-card border border-border bg-card p-md shadow-sm"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-sm">
                <h3 className="text-base font-semibold text-foreground">{apiKey.name}</h3>
                <span
                  className={
                    apiKey.revokedAt === null
                      ? 'rounded-full bg-primary/10 px-sm py-0.5 text-xs font-medium text-primary'
                      : 'rounded-full bg-muted px-sm py-0.5 text-xs font-medium text-muted-foreground'
                  }
                >
                  {apiKey.revokedAt === null ? 'Активен' : 'Отозван'}
                </span>
              </div>
              <p className="mt-xs flex flex-wrap items-center gap-sm text-xs text-muted-foreground">
                <code className="rounded bg-muted px-1 font-mono">{apiKey.keyPrefix}…</code>
                <span>создан {formatIntegrationDateTime(apiKey.createdAt, businessTimeZone)}</span>
                <span>
                  последнее использование:{' '}
                  {apiKey.lastUsedAt === null
                    ? 'ещё не использовался'
                    : formatIntegrationDateTime(apiKey.lastUsedAt, businessTimeZone)}
                </span>
                {apiKey.revokedAt === null ? null : (
                  <span>
                    отозван {formatIntegrationDateTime(apiKey.revokedAt, businessTimeZone)}
                  </span>
                )}
              </p>
            </div>
            {apiKey.revokedAt === null ? (
              <Button
                variant="destructive"
                size="sm"
                disabled={revokeApiKeyMutation.isPending}
                onClick={() => {
                  void handleRevokeApiKey(apiKey);
                }}
              >
                Отозвать
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="flex flex-col gap-md">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Интеграции</h2>
        <p className="mt-xs text-sm text-muted-foreground">
          Исходящие webhooks бронирований с подписью HMAC-SHA256, ретраями и журналом доставок;
          входящий API со сменой статуса и отменой брони по API-ключу и Idempotency-Key.
        </p>
      </div>

      <div className="rounded-card border border-border bg-muted/50 p-md text-sm text-muted-foreground">
        <p>
          Для демонстрации двустороннего обмена поднимите <code>apps/mock-external</code>:{' '}
          <a
            href={MOCK_EXTERNAL_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-xs font-medium text-primary hover:underline"
          >
            {MOCK_EXTERNAL_URL}
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
          . URL webhook-endpoint внутри сети Compose —{' '}
          <code className="rounded bg-card px-1 text-xs">{MOCK_WEBHOOK_URL}</code>; секрет подписи и
          API-ключ скопируйте отсюда в настройки mock-external (или используйте демо-значения seed).
        </p>
        <p className="mt-xs">
          Пошаговый сценарий:{' '}
          <a
            href="http://localhost:3002/docs/integrations/mock-external"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary hover:underline"
          >
            документация «Mock внешняя система»
          </a>
          .
        </p>
      </div>

      <Tabs defaultValue="webhooks">
        <TabsList aria-label="Разделы интеграций">
          <TabsTab value="webhooks">Webhooks</TabsTab>
          <TabsTab value="api-keys">API-ключи</TabsTab>
        </TabsList>

        <TabsPanel value="webhooks" className="flex flex-col gap-lg">
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-start justify-between gap-md">
              <div>
                <h3 className="text-base font-semibold text-foreground">Webhook endpoints</h3>
                <p className="mt-xs text-sm text-muted-foreground">
                  Подписанные POST-запросы на URL при создании, переносе и отмене брони. Секрет
                  показывается один раз при создании и ротации.
                </p>
              </div>
              <Button onClick={openCreateEndpointDialog}>
                <Plus aria-hidden="true" className="size-4" />
                Добавить endpoint
              </Button>
            </div>

            {webhookActionError === null ? null : (
              <p
                role="alert"
                className="rounded-control bg-destructive/10 px-md py-sm text-sm text-destructive"
              >
                {webhookActionError}
              </p>
            )}

            {endpointsContent}
          </div>

          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-end justify-between gap-md">
              <div>
                <h3 className="text-base font-semibold text-foreground">Журнал доставок</h3>
                <p className="mt-xs text-sm text-muted-foreground">
                  Ретраи: 5 с → 30 с → 2 мин → 10 мин → 30 мин, максимум 6 попыток; после этого
                  доставка получает статус «Ошибка (dead letter)» и доступна для ручного повтора.
                </p>
              </div>
              <div className="flex flex-wrap items-end gap-sm">
                <Field name="deliveryStatusFilter" className="w-44">
                  <FieldLabel>Статус</FieldLabel>
                  <Select
                    items={STATUS_FILTER_OPTIONS}
                    value={deliveryStatusFilter}
                    onValueChange={(nextStatus) => {
                      if (typeof nextStatus === 'string') {
                        setDeliveryStatusFilter(nextStatus as DeliveryStatusFilter);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Фильтр доставок по статусу">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_FILTER_OPTIONS.map((statusOption) => (
                        <SelectItem key={statusOption.value} value={statusOption.value}>
                          {statusOption.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field name="deliveryEventTypeFilter" className="w-64">
                  <FieldLabel>Событие</FieldLabel>
                  <Select
                    items={EVENT_FILTER_OPTIONS}
                    value={deliveryEventTypeFilter}
                    onValueChange={(nextEventType) => {
                      if (typeof nextEventType === 'string') {
                        setDeliveryEventTypeFilter(nextEventType as DeliveryEventTypeFilter);
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Фильтр доставок по событию">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EVENT_FILTER_OPTIONS.map((eventOption) => (
                        <SelectItem key={eventOption.value} value={eventOption.value}>
                          {eventOption.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void webhookDeliveriesQuery.refetch();
                  }}
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  Обновить
                </Button>
              </div>
            </div>

            {deliveriesContent}
          </div>
        </TabsPanel>

        <TabsPanel value="api-keys" className="flex flex-col gap-lg">
          <div className="flex flex-col gap-md">
            <div>
              <h3 className="text-base font-semibold text-foreground">API-ключи</h3>
              <p className="mt-xs text-sm text-muted-foreground">
                Ключи аутентифицируют входящие запросы внешних систем по заголовку{' '}
                <code className="rounded bg-muted px-1 text-xs">X-Api-Key</code>. В базе хранится
                только SHA-256 хеш и префикс; полностью ключ показывается один раз при создании.
              </p>
            </div>

            <form
              className="flex flex-wrap items-end gap-sm rounded-card border border-border bg-card p-md shadow-sm"
              noValidate
              onSubmit={handleCreateApiKey}
            >
              <Field name="apiKeyName" className="min-w-64 flex-1">
                <FieldLabel>Название ключа</FieldLabel>
                <Input
                  name="apiKeyName"
                  value={apiKeyName}
                  placeholder="Например, CRM интеграция"
                  disabled={createApiKeyMutation.isPending}
                  aria-invalid={apiKeyError !== null}
                  onChange={(event) => {
                    setApiKeyName(event.target.value);
                    if (apiKeyError !== null) {
                      setApiKeyError(null);
                    }
                  }}
                />
                <FieldDescription>
                  Название видно в списке и помогает понять, какой сервис использует ключ.
                </FieldDescription>
                {apiKeyError === null ? null : <FieldError>{apiKeyError}</FieldError>}
              </Field>
              <Button type="submit" disabled={createApiKeyMutation.isPending}>
                <Plus aria-hidden="true" className="size-4" />
                {createApiKeyMutation.isPending ? 'Создаём…' : 'Создать API-ключ'}
              </Button>
            </form>
          </div>

          {apiKeysContent}
        </TabsPanel>
      </Tabs>

      <WebhookEndpointFormDialog
        key={editingEndpoint?.id ?? 'create'}
        open={isEndpointDialogOpen}
        mode={editingEndpoint === null ? 'create' : 'edit'}
        endpoint={editingEndpoint ?? undefined}
        onOpenChange={setIsEndpointDialogOpen}
        onSubmit={handleEndpointSubmit}
      />

      {revealedSecretState === null ? null : (
        <SecretRevealDialog
          title={revealedSecretState.title}
          description={revealedSecretState.description}
          secrets={revealedSecretState.secrets}
          onClose={() => setRevealedSecretState(null)}
        />
      )}

      {viewingDelivery === null ? null : (
        <Dialog
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setViewingDelivery(null);
            }
          }}
        >
          <DialogBackdrop />
          <DialogContent>
            <DialogTitle>Доставка webhook</DialogTitle>
            <DialogDescription>
              {WEBHOOK_EVENT_LABELS[viewingDelivery.eventType]} ({viewingDelivery.eventType}) ·{' '}
              {WEBHOOK_DELIVERY_STATUS_LABELS[viewingDelivery.status]}
            </DialogDescription>
            <div className="mt-md flex flex-col gap-md">
              <dl className="grid gap-sm text-sm sm:grid-cols-2">
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Event ID</dt>
                  <dd className="break-all font-mono text-xs text-foreground">
                    {viewingDelivery.eventId}
                  </dd>
                </div>
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Endpoint</dt>
                  <dd className="break-all font-mono text-xs text-foreground">
                    {endpointUrlById.get(viewingDelivery.endpointId) ?? viewingDelivery.endpointId}
                  </dd>
                </div>
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Попытки и следующая</dt>
                  <dd className="text-foreground">
                    {viewingDelivery.attempts} ·{' '}
                    {formatIntegrationDateTime(viewingDelivery.nextAttemptAt, businessTimeZone)}
                  </dd>
                </div>
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Последний ответ</dt>
                  <dd className="text-foreground">
                    {viewingDelivery.lastResponseStatus === null
                      ? '—'
                      : `HTTP ${viewingDelivery.lastResponseStatus}`}
                    {viewingDelivery.lastError === null ? null : (
                      <span className="mt-xs block text-xs text-destructive">
                        {viewingDelivery.lastError}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Создана</dt>
                  <dd className="text-foreground">
                    {formatIntegrationDateTime(viewingDelivery.createdAt, businessTimeZone)}
                  </dd>
                </div>
                <div className="rounded-control border border-border bg-background px-md py-2">
                  <dt className="text-xs text-muted-foreground">Доставлена</dt>
                  <dd className="text-foreground">
                    {formatIntegrationDateTime(viewingDelivery.deliveredAt, businessTimeZone)}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="text-sm font-medium text-foreground">Payload (конверт события)</p>
                <pre className="mt-xs max-h-80 overflow-auto rounded-control border border-border bg-muted p-md font-mono text-xs whitespace-pre-wrap text-foreground">
                  {formatIntegrationJson(viewingDelivery.payload)}
                </pre>
              </div>
              <div className="flex justify-end">
                <Button type="button" onClick={() => setViewingDelivery(null)}>
                  Закрыть
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
