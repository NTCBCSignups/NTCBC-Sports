"use client";

import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  joinDateTime,
  minuteOptions,
  parseDateValue,
  parseTimeValue,
  splitDateTime,
  toDateValue,
  toTimeValue,
  type Period,
  type TimeParts,
} from "@/lib/date-time-input";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  /** Put on the trigger so a `<Label htmlFor>` points at it. */
  id?: string;
  /** "YYYY-MM-DD", or "" when unset. */
  value: string;
  onChange: (value: string) => void;
  /** Accessible name, e.g. "Date" or "Sign-ups open date". */
  label: string;
  placeholder?: string;
  invalid?: boolean;
  className?: string;
}

/** A date field: a button showing the date that opens a shadcn calendar. */
export function DatePicker({
  id,
  value,
  onChange,
  label,
  placeholder = "Pick a date",
  invalid,
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = parseDateValue(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={selected ? `${label}: ${formatDate(value, "long", true)}` : label}
          aria-invalid={invalid || undefined}
          className={cn(
            "w-full justify-start gap-2 text-left text-base font-normal md:text-sm",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon className="text-muted-foreground" />
          <span className="truncate">
            {selected ? formatDate(value, "short", true) : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            // Clicking the selected day again passes undefined; keep the value.
            if (date) onChange(toDateValue(date));
            setOpen(false);
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
}

interface TimePickerProps {
  /** Put on the hour control so a `<Label htmlFor>` points at it. */
  id?: string;
  /** "HH:mm" (24-hour; seconds are accepted and dropped), or "" when unset. */
  value: string;
  onChange: (value: string) => void;
  /** Accessible name prefix, e.g. "Start time". */
  label: string;
  invalid?: boolean;
  className?: string;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const PERIODS: Period[] = ["AM", "PM"];

/**
 * A time field made of three shadcn selects: hour, minute and AM/PM. Minutes
 * go in steps of five; a value that is off the grid (such as 11:59) stays
 * selectable. Choosing any part of an empty field fills in the rest as
 * :00 PM, since most sessions are in the afternoon or evening.
 */
export function TimePicker({ id, value, onChange, label, invalid, className }: TimePickerProps) {
  const parts = parseTimeValue(value);
  const update = (change: Partial<TimeParts>) =>
    onChange(toTimeValue({ hour: 12, minute: 0, period: "PM", ...parts, ...change }));
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div role="group" aria-label={label} className={cn("flex items-center gap-1.5", className)}>
      <Select
        value={parts ? String(parts.hour) : ""}
        onValueChange={(hour) => update({ hour: Number(hour) })}
      >
        <SelectTrigger
          id={id}
          aria-label={`${label}, hour`}
          aria-invalid={invalid || undefined}
          className="min-w-0 flex-1"
        >
          <SelectValue placeholder="Hour" />
        </SelectTrigger>
        <SelectContent>
          {HOURS.map((hour) => (
            <SelectItem key={hour} value={String(hour)}>
              {hour}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span aria-hidden className="text-muted-foreground">
        :
      </span>
      <Select
        value={parts ? String(parts.minute) : ""}
        onValueChange={(minute) => update({ minute: Number(minute) })}
      >
        <SelectTrigger
          aria-label={`${label}, minute`}
          aria-invalid={invalid || undefined}
          className="min-w-0 flex-1"
        >
          <SelectValue placeholder="Min" />
        </SelectTrigger>
        <SelectContent>
          {minuteOptions(parts?.minute).map((minute) => (
            <SelectItem key={minute} value={String(minute)}>
              {pad(minute)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={parts?.period ?? ""}
        onValueChange={(period) => update({ period: period as Period })}
      >
        <SelectTrigger
          aria-label={`${label}, AM or PM`}
          aria-invalid={invalid || undefined}
          className="min-w-0 flex-1"
        >
          <SelectValue placeholder="AM/PM" />
        </SelectTrigger>
        <SelectContent>
          {PERIODS.map((period) => (
            <SelectItem key={period} value={period}>
              {period}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

interface DateTimePickerProps {
  id?: string;
  /** "YYYY-MM-DDTHH:mm", or "" when unset. Half-filled values keep the "T". */
  value: string;
  onChange: (value: string) => void;
  /** Accessible name prefix, e.g. "Sign-ups open". */
  label: string;
  invalid?: boolean;
}

/** A date picker over a time picker, stored as one local date-time string. */
export function DateTimePicker({ id, value, onChange, label, invalid }: DateTimePickerProps) {
  const { date, time } = splitDateTime(value);
  return (
    <div className="space-y-2">
      <DatePicker
        id={id}
        value={date}
        onChange={(next) => onChange(joinDateTime(next, time))}
        label={`${label} date`}
        invalid={invalid}
      />
      <TimePicker
        value={time}
        onChange={(next) => onChange(joinDateTime(date, next))}
        label={`${label} time`}
        invalid={invalid}
      />
    </div>
  );
}
