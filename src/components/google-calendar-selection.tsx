"use client";
import { ProviderCalendarSelection } from "./provider-calendar-selection";

export function GoogleCalendarSelection({ id }: { id: string }) {
  return <ProviderCalendarSelection id={id} provider="Google" />;
}
