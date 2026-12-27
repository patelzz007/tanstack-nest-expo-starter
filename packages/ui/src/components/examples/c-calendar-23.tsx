"use client";

import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { Suspense, useState, type JSX } from "react";
import { type DateRange } from "react-day-picker";
import { enUS, zhCN } from "react-day-picker/locale";

type Language = "en" | "zh";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "zh", label: "Chinese" },
  { value: "en", label: "English" },
];

const localizedStrings: Record<Language, { title: string; description: string }> = {
  en: {
    title: "Schedule a meeting",
    description: "Choose your preferred dates",
  },
  zh: {
    title: "安排会议",
    description: "选择您偏好的日期",
  },
};

// It reads the clock while rendering: under Suspense, a prerendered page
// (Next.js Cache Components) leaves it out of the static shell.
export function Pattern(): JSX.Element {
  return (
    <Suspense>
      <CalendarDemo />
    </Suspense>
  );
}

function CalendarDemo() {
  const [locale, setLocale] = useState<Language>("en");

  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(2026, 1, 9),
    to: new Date(2026, 1, 17),
  });

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>{localizedStrings[locale].title}</CardTitle>
        <CardAction>
          <Select items={LANGUAGES} value={locale} onValueChange={(value) => setLocale(value === "zh" ? "zh" : "en")}>
            <SelectTrigger className="w-[60px]" aria-label="Select language">
              <SelectValue placeholder="Language" />
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {LANGUAGES.map((language) => (
                <SelectItem key={language.value} value={language.value}>
                  {language.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>

      <CardContent className="border-t pt-3">
        <Calendar
          mode="range"
          selected={dateRange}
          onSelect={setDateRange}
          defaultMonth={dateRange?.from}
          locale={locale === "zh" ? zhCN : enUS}
          numerals="latn"
          className="w-full bg-transparent p-0"
          buttonVariant="ghost"
        />
      </CardContent>
    </Card>
  );
}
