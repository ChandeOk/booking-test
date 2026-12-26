/**
 * Timezone option shown in the business settings select.
 *
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#settings | Business settings}.
 */
export interface TimezoneOption {
  readonly value: string;
  readonly label: string;
}

const TIMEZONE_OPTIONS: readonly TimezoneOption[] = [
  { value: 'Europe/Kaliningrad', label: 'Калининград (UTC+2) — Europe/Kaliningrad' },
  { value: 'Europe/Moscow', label: 'Москва (UTC+3) — Europe/Moscow' },
  { value: 'Europe/Samara', label: 'Самара (UTC+4) — Europe/Samara' },
  { value: 'Asia/Yekaterinburg', label: 'Екатеринбург (UTC+5) — Asia/Yekaterinburg' },
  { value: 'Asia/Omsk', label: 'Омск (UTC+6) — Asia/Omsk' },
  { value: 'Asia/Novosibirsk', label: 'Новосибирск (UTC+7) — Asia/Novosibirsk' },
  { value: 'Asia/Krasnoyarsk', label: 'Красноярск (UTC+7) — Asia/Krasnoyarsk' },
  { value: 'Asia/Irkutsk', label: 'Иркутск (UTC+8) — Asia/Irkutsk' },
  { value: 'Asia/Yakutsk', label: 'Якутск (UTC+9) — Asia/Yakutsk' },
  { value: 'Asia/Vladivostok', label: 'Владивосток (UTC+10) — Asia/Vladivostok' },
  { value: 'Asia/Magadan', label: 'Магадан (UTC+11) — Asia/Magadan' },
  { value: 'Asia/Kamchatka', label: 'Петропавловск-Камчатский (UTC+12) — Asia/Kamchatka' },
];

/**
 * Returns timezone options for the settings select, keeping the current business timezone selectable.
 *
 * @param currentTimezone - Timezone stored on the business (IANA identifier).
 * @returns Russian city presets; a custom timezone unknown to the presets is appended.
 * @remarks See {@link http://localhost:3002/docs/features/businesses-and-halls#settings | Business settings}.
 */
export function getTimezoneOptions(currentTimezone: string): TimezoneOption[] {
  if (TIMEZONE_OPTIONS.some((timezoneOption) => timezoneOption.value === currentTimezone)) {
    return [...TIMEZONE_OPTIONS];
  }
  return [
    ...TIMEZONE_OPTIONS,
    { value: currentTimezone, label: `${currentTimezone} (текущая таймзона)` },
  ];
}
