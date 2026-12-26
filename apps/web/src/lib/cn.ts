/**
 * Joins truthy class name fragments into a single `class` attribute value.
 *
 * @param classNames - Class name fragments; falsy values are skipped.
 * @returns Space-separated class names.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function cn(...classNames: Array<string | false | null | undefined>): string {
  return classNames.filter(Boolean).join(' ');
}

/**
 * Class name value accepted by UI SDK parts: a string or a function of the part state.
 *
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export type StateClassName<TState> =
  string | ((state: TState) => string | undefined) | false | null | undefined;

/**
 * Merges base Tailwind classes with a UI SDK `className` prop without losing state-driven functions.
 *
 * @param baseClassName - Classes applied to the part in every state.
 * @param className - `className` prop received from the caller.
 * @returns A class string or a state-to-class function accepted by UI SDK parts.
 * @remarks See {@link http://localhost:3002/docs/contributing#tailwind-and-ui-sdk | Tailwind and UI SDK conventions}.
 */
export function mergeClassName<TState>(
  baseClassName: string,
  className: StateClassName<TState>,
): string | ((state: TState) => string | undefined) {
  if (typeof className === 'function') {
    return (state: TState) => cn(baseClassName, className(state));
  }
  return cn(baseClassName, className);
}
