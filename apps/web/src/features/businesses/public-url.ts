/**
 * Builds the public booking URL of a business for the current web origin.
 *
 * @param slug - Saved business slug.
 * @returns Absolute public booking URL such as `http://localhost:3001/book/demo-studio`.
 * @remarks The public booking page itself arrives in stage 7; the link is already shown in settings and onboarding. See {@link http://localhost:3002/docs/features/businesses-and-halls#slug | Business slug}.
 */
export function buildPublicBookingUrl(slug: string): string {
  return `${window.location.origin}/book/${slug}`;
}

/**
 * Extracts the business id from an admin pathname such as `/admin/<uuid>/halls`.
 *
 * @param pathname - Current router location pathname.
 * @returns Business id segment or `undefined` when the pathname is outside of a business area.
 * @remarks Used by the admin layout to highlight the active business in the switcher. See {@link http://localhost:3002/docs/features/businesses-and-halls#frontend | Businesses and halls frontend}.
 */
export function extractBusinessIdFromPathname(pathname: string): string | undefined {
  const pathMatch = /^\/admin\/([^/]+)/.exec(pathname);
  return pathMatch?.[1];
}
