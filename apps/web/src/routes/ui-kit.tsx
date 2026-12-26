import { createFileRoute } from '@tanstack/react-router';
import { Info } from 'lucide-react';
import { useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  CheckboxIndicator,
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  OtpInput,
  OtpInputGroup,
  OtpInputSlot,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from '../components/ui';

const hallOptions = [
  { value: 'hall-a', label: 'Зал «А» — 40 мест' },
  { value: 'hall-b', label: 'Зал «Б» — 25 мест' },
  { value: 'hall-c', label: 'Зал «В» — 15 мест' },
];

function UiKitPage() {
  const [confirmedActionCount, setConfirmedActionCount] = useState(0);
  const [demoOtpCode, setDemoOtpCode] = useState('');

  return (
    <div className="flex flex-col gap-xl">
      <header className="flex flex-col gap-sm">
        <p className="text-sm font-semibold tracking-wide text-primary uppercase">Дизайн-система</p>
        <h1 className="text-3xl font-bold text-foreground">Витрина компонентов</h1>
        <p className="max-w-2xl text-base text-muted-foreground">
          Базовые компоненты на поведениях UI SDK и Tailwind-токенах из
          <code className="mx-1 rounded-control bg-muted px-1.5 py-0.5 text-sm text-foreground">
            design-system/hall-booking/MASTER.md
          </code>
          . Страницы собираются только из этих компонентов.
        </p>
      </header>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Кнопки</h2>
        <div className="mt-md flex flex-wrap items-center gap-md">
          <Button>Основное действие</Button>
          <Button variant="secondary">Вторичное</Button>
          <Button variant="ghost">Призрачное</Button>
          <Button variant="destructive">Удалить</Button>
          <Button size="sm">Компактная</Button>
          <Button disabled>Недоступна</Button>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Поля ввода</h2>
        <div className="mt-md grid max-w-md gap-md">
          <Field name="hallName">
            <FieldLabel>Название зала</FieldLabel>
            <Input placeholder="Например, Зал «А»" />
            <FieldDescription>Отображается в календаре и на публичной странице.</FieldDescription>
          </Field>
          <Field name="hallDescription">
            <FieldLabel>Описание</FieldLabel>
            <Textarea rows={3} placeholder="Что есть в зале: сцена, проектор, звук…" />
            <FieldDescription>Многострочное поле на UI SDK Textarea.</FieldDescription>
          </Field>
          <Field name="hallNameError">
            <FieldLabel>Поле с ошибкой</FieldLabel>
            <Input placeholder="Например, Зал «А»" aria-invalid />
            <FieldError>Название зала должно быть не длиннее 80 символов.</FieldError>
          </Field>
          <div className="flex items-center gap-sm">
            <Checkbox defaultChecked id="ui-kit-checkbox">
              <CheckboxIndicator />
            </Checkbox>
            <label htmlFor="ui-kit-checkbox" className="text-sm text-foreground">
              Флажок на UI SDK Checkbox
            </label>
          </div>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">
          Скелетоны, пустые состояния и оповещения
        </h2>
        <div className="mt-md grid gap-lg md:grid-cols-2">
          <div role="status" aria-busy="true" className="flex flex-col gap-sm">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <EmptyState
            className="bg-background"
            icon={Info}
            title="Пустое состояние"
            description="Подсказывает пользователю, что делать дальше."
            action={
              <Button variant="secondary" size="sm">
                Действие
              </Button>
            }
          />
        </div>
        <div className="mt-md flex flex-col gap-sm">
          <Alert variant="error">Ошибка: действие не выполнено.</Alert>
          <Alert variant="warning">Предупреждение: не все интервалы покрыты тарифами.</Alert>
          <Alert variant="info">Справочная информация.</Alert>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Код подтверждения (OTP)</h2>
        <p className="mt-sm text-sm text-muted-foreground">
          Ввод 4-значного кода на UI SDK OTP Input: слоты, вставка и автозаполнение кода. Введено:{' '}
          <span className="font-semibold text-foreground">{demoOtpCode || '—'}</span>
        </p>
        <div className="mt-md">
          <OtpInput
            value={demoOtpCode}
            onValueChange={(nextCode) => setDemoOtpCode(nextCode)}
            maxLength={4}
            pattern="digits"
            aria-label="Демонстрационный код из 4 цифр"
          >
            <OtpInputGroup>
              <OtpInputSlot index={0} />
              <OtpInputSlot index={1} />
              <OtpInputSlot index={2} />
              <OtpInputSlot index={3} />
            </OtpInputGroup>
          </OtpInput>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Диалог, поповер и подсказка</h2>
        <div className="mt-md flex flex-wrap items-center gap-md">
          <Dialog>
            <DialogTrigger>Открыть диалог</DialogTrigger>
            <DialogBackdrop />
            <DialogContent>
              <div className="flex flex-col gap-md">
                <div>
                  <DialogTitle>Отменить бронирование?</DialogTitle>
                  <DialogDescription>
                    Слот сразу станет свободным для других клиентов.
                  </DialogDescription>
                </div>
                <div className="flex justify-end gap-sm">
                  <DialogClose>Назад</DialogClose>
                  <DialogClose value="confirm">Отменить бронь</DialogClose>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Popover>
            <PopoverTrigger>Подробнее о тарифе</PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Будни после 18:00</PopoverTitle>
              <PopoverDescription>
                Правило действует для бронирований от 2 часов в зале «А».
              </PopoverDescription>
              <PopoverClose className="mt-md">Понятно</PopoverClose>
            </PopoverContent>
          </Popover>

          <Tooltip>
            <TooltipTrigger>Наведите на подсказку</TooltipTrigger>
            <TooltipContent>Стоимость рассчитывается автоматически</TooltipContent>
          </Tooltip>
        </div>
      </section>

      <section className="grid gap-lg md:grid-cols-2">
        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <h2 className="text-lg font-semibold text-foreground">Выпадающий список</h2>
          <div className="mt-md max-w-sm">
            <Select>
              <SelectLabel>Зал</SelectLabel>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {hallOptions.map((hallOption) => (
                  <SelectItem key={hallOption.value} value={hallOption.value}>
                    {hallOption.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="mt-lg max-w-sm">
            <Combobox>
              <ComboboxLabel>Поиск зала</ComboboxLabel>
              <ComboboxInput placeholder="Начните вводить название…" />
              <ComboboxContent>
                <ComboboxEmpty>Залы не найдены</ComboboxEmpty>
                <ComboboxList>
                  {hallOptions.map((hallOption) => (
                    <ComboboxItem key={hallOption.value} value={hallOption.value}>
                      {hallOption.label}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </div>

        <div className="rounded-card border border-border bg-card p-lg shadow-sm">
          <h2 className="text-lg font-semibold text-foreground">Уведомления</h2>
          <div className="mt-md flex flex-wrap gap-md">
            <Button
              onClick={() => {
                toast('Бронь подтверждена', {
                  description: 'Зал «А», будни 10:00–12:00',
                });
              }}
            >
              Показать уведомление
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Вкладки</h2>
        <div className="mt-md">
          <Tabs defaultValue="calendar">
            <TabsList aria-label="Разделы админки">
              <TabsTab value="calendar">Календарь</TabsTab>
              <TabsTab value="pricing">Тарифы</TabsTab>
              <TabsTab value="integrations">Интеграции</TabsTab>
            </TabsList>
            <TabsPanel value="calendar">Единый календарь всех залов и брони.</TabsPanel>
            <TabsPanel value="pricing">Тарифные правила и расчёт стоимости зала.</TabsPanel>
            <TabsPanel value="integrations">
              Вебхуки, ключи доступа и имитация внешней системы.
            </TabsPanel>
          </Tabs>
        </div>
      </section>

      <section className="rounded-card border border-border bg-card p-lg shadow-sm">
        <h2 className="text-lg font-semibold text-foreground">Кнопка с подтверждением</h2>
        <p className="mt-sm text-sm text-muted-foreground">
          UI SDK Button держит фокус и блокирует повторные нажатия, пока действие не завершится.
        </p>
        <div className="mt-md">
          <Button
            variant="secondary"
            onClick={async () => {
              await new Promise((resolve) => setTimeout(resolve, 600));
              setConfirmedActionCount((currentCount) => currentCount + 1);
            }}
          >
            Выполнить действие
          </Button>
          <span className="ml-md text-sm text-muted-foreground">
            Выполнено раз: {confirmedActionCount}
          </span>
        </div>
      </section>
    </div>
  );
}

/**
 * UI kit route that previews the shared `components/ui` building blocks.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export const Route = createFileRoute('/ui-kit')({
  component: UiKitPage,
});
