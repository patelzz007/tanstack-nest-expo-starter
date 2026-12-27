"use client";

import { Button } from "@repo/ui/components/button";
import { cn } from "cn";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

type CarouselApi = UseEmblaCarouselType[1];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;
type CarouselOptions = UseCarouselParameters[0];
type CarouselPlugin = UseCarouselParameters[1];

/** The carousel's built-in strings; replace some with `labels`. */
type CarouselLabels = {
  carouselRoleDescription: string;
  slideRoleDescription: string;
  previousSlide: string;
  nextSlide: string;
};

const DEFAULT_CAROUSEL_LABELS: CarouselLabels = {
  carouselRoleDescription: "carousel",
  slideRoleDescription: "slide",
  previousSlide: "Previous slide",
  nextSlide: "Next slide",
};

type CarouselProps = {
  labels?: Partial<CarouselLabels>;
  opts?: CarouselOptions;
  plugins?: CarouselPlugin;
  orientation?: "horizontal" | "vertical";
  setApi?: (api: CarouselApi) => void;
};

type CarouselContextProps = {
  carouselRef: ReturnType<typeof useEmblaCarousel>[0];
  api: ReturnType<typeof useEmblaCarousel>[1];
  scrollPrev: () => void;
  scrollNext: () => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
} & Omit<CarouselProps, "labels"> & { labels: CarouselLabels };

const CarouselContext = React.createContext<CarouselContextProps | null>(null);

function useCarousel(): CarouselContextProps {
  const context = React.useContext(CarouselContext);

  if (!context) {
    throw new Error("useCarousel must be used within a <Carousel />");
  }

  return context;
}

/** Nothing can scroll before the carousel has mounted. */
function getServerSnapshot(): boolean {
  return false;
}

function Carousel({
  orientation = "horizontal",
  opts,
  setApi,
  plugins,
  className,
  children,
  labels: labelOverrides,
  onKeyDownCapture,
  ...props
}: React.ComponentProps<"div"> & CarouselProps): React.JSX.Element {
  const labels = React.useMemo((): CarouselLabels => ({ ...DEFAULT_CAROUSEL_LABELS, ...labelOverrides }), [labelOverrides]);
  const [carouselRef, api] = useEmblaCarousel(
    {
      ...opts,
      axis: orientation === "horizontal" ? "x" : "y",
    },
    plugins,
  );
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      api?.on("reInit", onStoreChange);
      api?.on("select", onStoreChange);
      return () => {
        api?.off("reInit", onStoreChange);
        api?.off("select", onStoreChange);
      };
    },
    [api],
  );
  const canScrollPrev = React.useSyncExternalStore(subscribe, () => api?.canScrollPrev() ?? false, getServerSnapshot);
  const canScrollNext = React.useSyncExternalStore(subscribe, () => api?.canScrollNext() ?? false, getServerSnapshot);

  const scrollPrev = React.useCallback(() => {
    api?.scrollPrev();
  }, [api]);

  const scrollNext = React.useCallback(() => {
    api?.scrollNext();
  }, [api]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDownCapture?.(event);
      const vertical = orientation === "vertical";

      if (event.key === (vertical ? "ArrowUp" : "ArrowLeft")) {
        event.preventDefault();
        scrollPrev();
      } else if (event.key === (vertical ? "ArrowDown" : "ArrowRight")) {
        event.preventDefault();
        scrollNext();
      }
    },
    [orientation, onKeyDownCapture, scrollPrev, scrollNext],
  );

  React.useEffect(() => {
    if (!api || !setApi) return;
    setApi(api);
  }, [api, setApi]);

  return (
    <CarouselContext.Provider
      value={{
        carouselRef,
        api: api,
        opts,
        orientation,
        labels,
        scrollPrev,
        scrollNext,
        canScrollPrev,
        canScrollNext,
      }}
    >
      <div
        onKeyDownCapture={handleKeyDown}
        className={cn("relative", className)}
        role="region"
        aria-roledescription={labels.carouselRoleDescription}
        data-slot="carousel"
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

function CarouselContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element {
  const { carouselRef, orientation } = useCarousel();

  return (
    <div ref={carouselRef} className="overflow-hidden" data-slot="carousel-content">
      <div className={cn("flex", orientation === "horizontal" ? "-ms-4" : "-mt-4 flex-col", className)} {...props} />
    </div>
  );
}

function CarouselItem({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element {
  const { orientation, labels } = useCarousel();

  return (
    <div
      role="group"
      aria-roledescription={labels.slideRoleDescription}
      data-slot="carousel-item"
      className={cn("min-w-0 shrink-0 grow-0 basis-full", orientation === "horizontal" ? "ps-4" : "pt-4", className)}
      {...props}
    />
  );
}

function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon-sm",
  label,
  onClick,
  ...props
}: React.ComponentProps<typeof Button> & { label?: string }): React.JSX.Element {
  const { orientation, scrollPrev, canScrollPrev, labels } = useCarousel();

  return (
    <Button
      data-slot="carousel-previous"
      variant={variant}
      size={size}
      className={cn(
        "absolute touch-manipulation rounded-full",
        orientation === "horizontal"
          ? "inset-y-0 -inset-s-12 my-auto"
          : "inset-s-1/2 -top-12 -translate-x-1/2 rotate-90 rtl:translate-x-1/2",
        className,
      )}
      disabled={!canScrollPrev}
      onClick={(event) => {
        onClick?.(event);
        scrollPrev();
      }}
      {...props}
    >
      <ChevronLeftIcon className="rtl:rotate-180" />
      <span className="sr-only">{label ?? labels.previousSlide}</span>
    </Button>
  );
}

function CarouselNext({
  className,
  variant = "outline",
  size = "icon-sm",
  label,
  onClick,
  ...props
}: React.ComponentProps<typeof Button> & { label?: string }): React.JSX.Element {
  const { orientation, scrollNext, canScrollNext, labels } = useCarousel();

  return (
    <Button
      data-slot="carousel-next"
      variant={variant}
      size={size}
      className={cn(
        "absolute touch-manipulation rounded-full",
        orientation === "horizontal"
          ? "inset-y-0 -inset-e-12 my-auto"
          : "inset-s-1/2 -bottom-12 -translate-x-1/2 rotate-90 rtl:translate-x-1/2",
        className,
      )}
      disabled={!canScrollNext}
      onClick={(event) => {
        onClick?.(event);
        scrollNext();
      }}
      {...props}
    >
      <ChevronRightIcon className="rtl:rotate-180" />
      <span className="sr-only">{label ?? labels.nextSlide}</span>
    </Button>
  );
}

export {
  type CarouselApi,
  type CarouselLabels,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  useCarousel,
};
