/**
 * Google's terms (https://aistudio.google.com/docs/terms, 23 March 2026) allow only
 * its paid service for visitors in the European Economic Area, Switzerland and
 * the United Kingdom. This site uses the free one, so these are left out.
 */
const PAID_ONLY = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS LI NO CH GB AX GF GP MF MQ RE YT";
/** Not on Google's list of available regions, December 2026: https://aistudio.google.com/docs/available-regions */
const UNAVAILABLE = "AF BY CN CU HK IR KP MM MO PF RU SX";

const closed = new Set(`${PAID_ONLY} ${UNAVAILABLE}`.split(" "));

/** `country` is a two-letter code from the host. Without one, as on your own computer, the tools stay open. */
export const isOpenIn = (country: string | null) => !closed.has((country ?? "").toUpperCase());
