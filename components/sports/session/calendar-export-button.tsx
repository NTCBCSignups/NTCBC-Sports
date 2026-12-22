"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { CALENDAR_PREFS_PREFIX } from "@/lib/sport-storage";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CalendarDays, Copy, Download, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { trackCalendarDownload } from "@/lib/actions/calendar";

type ExportMode = "subscribe" | "download";
const EXPORT_MODES: { value: ExportMode; label: string }[] = [
  { value: "subscribe", label: "Subscribe" },
  { value: "download", label: "Download" },
];
const preferences = z.object({
  mode: z.enum(["subscribe", "download"]),
  selected: z.array(z.string()).nullable(),
  includeHistory: z.boolean(),
  includeDeclined: z.boolean(),
});

interface TabOption {
  value: string;
  label: string;
}

interface CalendarExportButtonProps {
  sport: string;
  userId: string;
  tabs: TabOption[];
}

export default function CalendarExportButton({ sport, userId, tabs }: CalendarExportButtonProps) {
  const [mode, setMode] = useState<ExportMode>("subscribe");
  const [selectedTabs, setSelectedTabs] = useState<Set<string>>(
    () => new Set(tabs.map((t) => t.value)),
  );
  const [includeHistory, setIncludeHistory] = useState(false);
  const [includeDeclined, setIncludeDeclined] = useState(false);
  const [open, setOpen] = useState(false);
  const key = CALENDAR_PREFS_PREFIX + JSON.stringify([sport, userId]);

  const allSelected = selectedTabs.size === tabs.length;
  function changeOpen(next: boolean) {
    if (next) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const prefs = preferences.parse(JSON.parse(raw));
          setMode(prefs.mode);
          setIncludeHistory(prefs.includeHistory);
          setIncludeDeclined(prefs.includeDeclined);
          setSelectedTabs(
            new Set(
              tabs
                .map((t) => t.value)
                .filter((value) => !prefs.selected || prefs.selected.includes(value)),
            ),
          );
        }
      } catch (error) {
        console.warn("Could not restore calendar preferences", error);
      }
    }
    setOpen(next);
  }
  useEffect(() => {
    if (!open) return;
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          mode,
          selected: allSelected ? null : [...selectedTabs],
          includeHistory,
          includeDeclined,
        }),
      );
    } catch (error) {
      console.warn("Could not save calendar preferences", error);
    }
  }, [open, key, mode, allSelected, selectedTabs, includeHistory, includeDeclined]);

  function toggleAll(checked: boolean) {
    setSelectedTabs(checked ? new Set(tabs.map((t) => t.value)) : new Set());
  }

  function toggleTab(value: string, checked: boolean) {
    setSelectedTabs((prev) => {
      const next = new Set(prev);
      if (checked) next.add(value);
      else next.delete(value);
      return next;
    });
  }

  function buildUrl(): string {
    const base = `${window.location.origin}/api/calendar/${sport}`;
    const params = new URLSearchParams();
    params.set("userId", userId);
    params.set("mode", mode);
    if (mode === "subscribe") {
      params.set("subscribedAt", String(Date.now()));
    }
    if (!allSelected) {
      for (const tab of selectedTabs) {
        params.append("tab", tab);
      }
    }
    if (includeHistory) params.set("history", "true");
    if (includeDeclined) params.set("includeDeclined", "true");
    return `${base}?${params.toString()}`;
  }

  function handleSubscribe() {
    const httpUrl = buildUrl();
    const webcalUrl = httpUrl.replace(/^https?:\/\//, "webcal://");
    navigator.clipboard.writeText(webcalUrl).then(() => {
      toast.success("Subscription URL copied to clipboard", {
        description: "Paste this URL in your calendar app to subscribe.",
      });
      setOpen(false);
    });
  }

  function handleDownload() {
    const url = buildUrl();
    const a = document.createElement("a");
    a.href = url;
    a.download = `ntcbc-${sport}-sessions.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setOpen(false);
    void trackCalendarDownload(sport);
  }

  const hasSelection = selectedTabs.size > 0;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Calendar Export">
          <CalendarDays className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Calendar Export</DialogTitle>
          <DialogDescription className="sr-only">
            Export sessions to your calendar app
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Mode tabs */}
          <ToggleGroup
            type="single"
            spacing={2}
            aria-label="Export mode"
            value={mode}
            onValueChange={(value) => {
              // Radix sends "" when the active item is pressed again; keep a mode selected.
              const next = EXPORT_MODES.find((option) => option.value === value);
              if (next) setMode(next.value);
            }}
          >
            {EXPORT_MODES.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="h-auto rounded-full bg-muted px-4 py-1.5 text-foreground hover:bg-accent hover:text-accent-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          {/* Mode description */}
          <p className="text-sm text-muted-foreground">
            {mode === "subscribe"
              ? "Your calendar app will create a new calendar that automatically sync for new/updated sessions. Cancelled sessions appear as strikethrough."
              : "Download a snapshot of current sessions as an .ics file. You own the calendar events in a calendar of your choosing but this is a one-time export that won't update automatically."}
          </p>

          {/* Session type selection */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Session types</Label>
            <div className="flex items-center gap-2">
              <Checkbox
                id="cal-all"
                checked={allSelected}
                onCheckedChange={(checked) => toggleAll(checked === true)}
              />
              <Label htmlFor="cal-all" className="font-normal">
                All Sessions
              </Label>
            </div>
            {tabs.map((tab) => (
              <div key={tab.value} className="flex items-center gap-2 ml-4">
                <Checkbox
                  id={`cal-${tab.value}`}
                  checked={selectedTabs.has(tab.value)}
                  onCheckedChange={(checked) => toggleTab(tab.value, checked === true)}
                />
                <Label htmlFor={`cal-${tab.value}`} className="font-normal">
                  {tab.label}
                </Label>
              </div>
            ))}
          </div>

          {/* Include history checkbox */}
          <div className="flex items-center gap-2">
            <Checkbox
              id="cal-history"
              checked={includeHistory}
              onCheckedChange={(checked) => setIncludeHistory(checked === true)}
            />
            <Label htmlFor="cal-history" className="text-sm font-normal">
              Include past sessions
            </Label>
          </div>

          {/* Include declined checkbox */}
          <div className="flex items-center gap-2">
            <Checkbox
              id="cal-declined"
              checked={includeDeclined}
              onCheckedChange={(checked) => setIncludeDeclined(checked === true)}
            />
            <Label htmlFor="cal-declined" className="text-sm font-normal">
              Include sessions you{"'"}re not able to join
            </Label>
          </div>

          {/* Warning (subscribe only) */}
          {mode === "subscribe" && (
            <div className="flex items-start gap-2 rounded-md border border-status-warning-border bg-status-warning p-3">
              <AlertTriangle className="h-4 w-4 text-status-warning-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-status-warning-foreground">
                This link is personal to your account. Do not share it with others.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          {mode === "subscribe" ? (
            <Button onClick={handleSubscribe} disabled={!hasSelection}>
              <Copy className="h-4 w-4" />
              Copy Subscription URL
            </Button>
          ) : (
            <Button onClick={handleDownload} disabled={!hasSelection}>
              <Download className="h-4 w-4" />
              Download .ics
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
