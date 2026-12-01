import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * Placeholder route for `/events/[slug]` until Milestone 2 event plugins
 * (e.g. `/events/logo-contest`) are mounted under this shared authenticated layout.
 */
export default function EventPluginPlaceholderPage(): never {
  notFound();
}
