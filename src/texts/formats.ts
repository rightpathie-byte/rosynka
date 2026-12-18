// Word tables for dates (docs/04-flows.md §0 "Формати"), used by src/core/format.ts.
import type { Lang } from "../../shared/types";

export const MONTH_SHORT: Record<Lang, readonly string[]> = {
  uk: ["січ", "лют", "бер", "квіт", "трав", "черв", "лип", "серп", "вер", "жовт", "лист", "груд"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** After a day number: «22 грудня» / «December 22». */
export const MONTH_FULL: Record<Lang, readonly string[]> = {
  uk: ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

