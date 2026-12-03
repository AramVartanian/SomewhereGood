import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { REF_PATTERN } from "./browser";

export const TOOL_READ = "read_page";
export const TOOL_CLICK = "click";
export const TOOL_FILL = "fill";
export const TOOL_SELECT = "select_option";
export const TOOL_REPORT_READY = "report_ready";
export const TOOL_REPORT_BOOKED = "report_booked";
export const TOOL_REPORT_BLOCKED = "report_blocked";

export const BLOCKED_REASONS = ["sold_out", "closed_day", "party_too_large", "page_problem", "refused"] as const;
export type BlockedReason = (typeof BLOCKED_REASONS)[number];

const MAX_FILL_CHARS = 200;
const MAX_SUMMARY_CHARS = 400;
const MAX_PARTY_SIZE = 20;

const REF_PROPERTY = { type: "string", description: "The ref of the element from the latest page outline, for example e12." } as const;

const SLOT_PROPERTIES = {
  partySize: { type: "integer", description: "Number of guests selected on the page." },
  date: { type: "string", description: "The selected date as yyyy-mm-dd." },
  time: { type: "string", description: "The selected time as HH:MM, 24 hour." },
  summary: { type: "string", description: "One plain sentence for the visitor about what is set. No names, links, emojis or em dashes." },
} as const;

const SLOT_SCHEMA = {
  type: "object",
  properties: SLOT_PROPERTIES,
  required: ["partySize", "date", "time", "summary"],
  additionalProperties: false,
} as const;

/*
 * Strict tool use only supports a subset of JSON Schema, so length and range
 * limits live in the zod schemas below instead of the tool definitions.
 */
export const BOOKING_TOOL_DEFINITIONS: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: TOOL_READ,
    description: "Read the current page again. Returns a fresh outline with new refs. Every page action already returns a fresh outline, so use this only when the page may have changed by itself.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: TOOL_CLICK,
    description: "Press a button, link, checkbox or radio by its ref. Returns the page outline after the click. Disabled controls cannot be pressed.",
    strict: true,
    input_schema: { type: "object", properties: { ref: REF_PROPERTY }, required: ["ref"], additionalProperties: false },
  },
  {
    name: TOOL_FILL,
    description: "Replace the content of a text field by its ref, for example a date field (yyyy-mm-dd) or a number of guests. Fields marked personal are refused.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { ref: REF_PROPERTY, value: { type: "string" } },
      required: ["ref", "value"],
      additionalProperties: false,
    },
  },
  {
    name: TOOL_SELECT,
    description: "Choose one option of a combobox by its ref. value is the option's label as listed in the outline, or the value shown in square brackets after it.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { ref: REF_PROPERTY, value: { type: "string" } },
      required: ["ref", "value"],
      additionalProperties: false,
    },
  },
  {
    name: TOOL_REPORT_READY,
    description: "Stop mode only. Call once, alone, when party size, date and time are selected and the page shows the details step (Step: details). Report what is actually selected on the page.",
    strict: true,
    input_schema: SLOT_SCHEMA,
  },
  {
    name: TOOL_REPORT_BOOKED,
    description: "Complete mode only. Call once, alone, when the page shows the confirmed step (Step: confirmed). Report what was booked.",
    strict: true,
    input_schema: SLOT_SCHEMA,
  },
  {
    name: TOOL_REPORT_BLOCKED,
    description:
      "Call once, alone, when the booking cannot go ahead: sold_out (no time within 60 minutes of the wanted time on that date), closed_day (the date cannot be chosen), party_too_large (the page says to call for this group size), page_problem (the page is broken or does not respond), refused (an action you needed was refused).",
    strict: true,
    cache_control: { type: "ephemeral" },
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string", enum: [...BLOCKED_REASONS] },
        summary: { type: "string", description: "One plain sentence for the visitor about why. No names, links, emojis or em dashes." },
      },
      required: ["reason", "summary"],
      additionalProperties: false,
    },
  },
];

const ref = z.string().trim().regex(REF_PATTERN, "ref must look like e12");

export const readInput = z.object({});
export const clickInput = z.object({ ref });
export const fillInput = z.object({ ref, value: z.string().max(MAX_FILL_CHARS) });
export const selectInput = z.object({ ref, value: z.string().min(1).max(MAX_FILL_CHARS) });

export const slotInput = z.object({
  partySize: z.number().int().min(1).max(MAX_PARTY_SIZE),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be yyyy-mm-dd"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time must be HH:MM"),
  summary: z.string().max(MAX_SUMMARY_CHARS),
});

export const blockedInput = z.object({
  reason: z.enum(BLOCKED_REASONS),
  summary: z.string().max(MAX_SUMMARY_CHARS),
});

export type SlotInput = z.infer<typeof slotInput>;
export type BlockedInput = z.infer<typeof blockedInput>;
