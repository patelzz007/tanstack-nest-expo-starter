import { Button } from "@repo/ui/components/button";
import { Calendar } from "@repo/ui/components/calendar";
import { Card, CardContent } from "@repo/ui/components/card";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/popover";
import { ScrollArea } from "@repo/ui/components/scroll-area";
import { useToday } from "@repo/ui/hooks/use-today";
import { cn } from "cn";
import { eachMonthOfInterval, eachYearOfInterval, endOfYear, format, isAfter, isBefore, startOfYear } from "date-fns";
import { CalendarIcon, ChevronDownIcon } from "lucide-react";
import {
  Suspense,
  useId,
  useState,
  type Dispatch,
  type HTMLAttributes,
  type ReactNode,
  type SetStateAction,
  type JSX,
  createContext,
  use,
} from "react";
import type { CaptionLabelProps, MonthGridProps } from "react-day-picker";
import { z } from "zod";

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
  const id = useId();
  const today = useToday();
  const [month, setMonth] = useState(today);
  const [date, setDate] = useState<Date | undefined>(today);
  const [isYearView, setIsYearView] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  const startYear = today.getFullYear() - 10;
  const endYear = today.getFullYear() + 10;
  const startDate = startOfYear(new Date(startYear, 0));
  const endDate = endOfYear(new Date(endYear, 11));

  const years = eachYearOfInterval({
    end: endOfYear(endDate),
    start: startOfYear(startDate),
  });

  return (
    <Popover>
      <PopoverTrigger id={id} render={<Button className="group/pick-date w-60 justify-between" variant="outline" />}>
        <span className={cn("truncate", !date && "text-muted-foreground")}>
          {date ? format(date, "LLL dd, y") : "Pick a date"}
        </span>
        <CalendarIcon
          aria-hidden="true"
          className="shrink-0 text-muted-foreground/80 transition-colors group-hover:text-foreground"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Card className="p-0">
          <CardContent className="p-0">
            <YearViewContext
              value={
                new ProvidedYearView({
                  month,
                  setMonth,
                  startDate,
                  endDate,
                  years,
                  isYearView,
                  setIsYearView,
                  selectedYear,
                  setSelectedYear,
                })
              }
            >
              <Calendar
                captionLayout="label"
                classNames={{
                  month_caption: "justify-start",
                  nav: "flex items-center w-full absolute inset-x-0 justify-end pointer-events-none [&>button]:pointer-events-auto",
                }}
                components={{ CaptionLabel: YearViewCaptionLabel, MonthGrid: YearViewMonthGrid }}
                defaultMonth={today}
                endMonth={endDate}
                mode="single"
                month={month}
                onMonthChange={setMonth}
                onSelect={setDate}
                selected={date}
                startMonth={startDate}
              />
            </YearViewContext>
          </CardContent>
        </Card>
      </PopoverContent>
    </Popover>
  );
}

interface YearView {
  month: Date;
  setMonth: Dispatch<SetStateAction<Date>>;
  startDate: Date;
  endDate: Date;
  years: Date[];
  isYearView: boolean;
  setIsYearView: Dispatch<SetStateAction<boolean>>;
  selectedYear: number | null;
  setSelectedYear: Dispatch<SetStateAction<number | null>>;
}

// react-day-picker's slots must keep one identity across renders, so they read the year view from context.
// A class, so a slot can check at run time that the calendar demo provided its view.
class ProvidedYearView {
  public constructor(public readonly view: YearView) {}
}

const YearViewContext = createContext<ProvidedYearView | null>(null);

function useYearView(): YearView {
  return z.instanceof(ProvidedYearView).parse(use(YearViewContext)).view;
}

function YearViewCaptionLabel(props: CaptionLabelProps): JSX.Element {
  const { isYearView, setIsYearView, setSelectedYear } = useYearView();

  return (
    <CaptionLabel
      isYearView={isYearView}
      setIsYearView={(val) => {
        setIsYearView(val);
        if (!val) setSelectedYear(null);
      }}
      {...props}
    />
  );
}

function YearViewMonthGrid(props: MonthGridProps): JSX.Element {
  const { month, setMonth, setIsYearView, setSelectedYear, ...view } = useYearView();

  return (
    <MonthGrid
      {...view}
      className={props.className}
      currentMonth={month.getMonth()}
      currentYear={month.getFullYear()}
      onMonthSelect={(selectedMonth: Date) => {
        setMonth(selectedMonth);
        setIsYearView(false);
        setSelectedYear(null);
      }}
      setSelectedYear={setSelectedYear}
    >
      {props.children}
    </MonthGrid>
  );
}

// Attached to the current year or month button, so it is centred as soon as its list appears.
function scrollToCenter(button: HTMLButtonElement | null): void {
  button?.scrollIntoView({ block: "center" });
}

function MonthGrid({
  className,
  children,
  isYearView,
  years,
  currentYear,
  currentMonth,
  onMonthSelect,
  selectedYear,
  setSelectedYear,
  startDate,
  endDate,
}: {
  className?: string;
  children: ReactNode;
  isYearView: boolean;
  startDate: Date;
  endDate: Date;
  years: Date[];
  currentYear: number;
  currentMonth: number;
  onMonthSelect: (date: Date) => void;
  selectedYear: number | null;
  setSelectedYear: Dispatch<SetStateAction<number | null>>;
}) {
  return (
    <div className="relative">
      <table className={className}>{children}</table>
      {isYearView && (
        <div className="absolute inset-0 z-20 -m-2 bg-background">
          <div className="h-full">
            <ScrollArea className="h-full">
              <div className="px-3 pt-1 pb-3">
                {selectedYear === null ? (
                  <div className="grid grid-cols-4 gap-2">
                    {years.map((year) => {
                      const y = year.getFullYear();
                      const isCurrent = y === currentYear;
                      return (
                        <Button
                          key={y}
                          variant={isCurrent ? "default" : "outline"}
                          size="sm"
                          className="h-8"
                          ref={isCurrent ? scrollToCenter : undefined}
                          data-active={isCurrent}
                          onClick={() => setSelectedYear(y)}
                        >
                          {y}
                        </Button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" className="px-2" onClick={() => setSelectedYear(null)}>
                        <ChevronDownIcon className="mr-1 size-4 rotate-90" />
                        {selectedYear}
                      </Button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {eachMonthOfInterval({
                        start: startOfYear(new Date(selectedYear, 0)),
                        end: endOfYear(new Date(selectedYear, 0)),
                      }).map((month) => {
                        const isCurrent = month.getMonth() === currentMonth && selectedYear === currentYear;

                        const isDisabled = isBefore(month, startOfYear(startDate)) || isAfter(month, endOfYear(endDate));

                        return (
                          <Button
                            key={month.getTime()}
                            variant={isCurrent ? "default" : "outline"}
                            size="sm"
                            className="h-8"
                            ref={isCurrent ? scrollToCenter : undefined}
                            data-active={isCurrent}
                            disabled={isDisabled}
                            onClick={() => onMonthSelect(month)}
                          >
                            {format(month, "MMM")}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>
      )}
    </div>
  );
}

function CaptionLabel({
  children,
  isYearView,
  setIsYearView,
}: {
  isYearView: boolean;
  setIsYearView: Dispatch<SetStateAction<boolean>>;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <Button
      className="-ms-2 flex items-center gap-2 text-sm font-medium hover:bg-transparent data-[state=open]:text-muted-foreground/80 [&[data-state=open]>svg]:rotate-180"
      data-state={isYearView ? "open" : "closed"}
      onClick={() => setIsYearView(!isYearView)}
      size="sm"
      variant="ghost"
    >
      {children}
      <ChevronDownIcon aria-hidden="true" className="shrink-0 text-muted-foreground/80 transition-transform duration-200" />
    </Button>
  );
}
