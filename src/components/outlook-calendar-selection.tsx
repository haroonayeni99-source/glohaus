"use client";
import { ProviderCalendarSelection } from "./provider-calendar-selection";

export function OutlookCalendarSelection({ id }: { id: string }) {
  return <ProviderCalendarSelection id={id} provider="Outlook" />;
}
