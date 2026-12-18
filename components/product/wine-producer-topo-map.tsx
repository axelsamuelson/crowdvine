"use client";

import * as d3 from "d3";
import { Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  createFullFranceProjection,
  findRegionAtPoint,
  findRegionByName,
  FRANCE_MAJOR_CITIES,
  FRANCE_TOPO_HEIGHT,
  FRANCE_TOPO_WIDTH,
  generateDotsInFeature,
  getCode,
  getName,
  getRegionLabel,
  loadFranceRegions,
  type FranceGeoFeature,
  type FranceTopoDot,
} from "@/lib/france-topo-map";
import { cn } from "@/lib/utils";

type Props = {
  lat: number;
  lon: number;
  name: string;
  regionName?: string | null;
  approximate?: boolean;
  className?: string;
  variant?: "inline" | "panel";
  onError?: () => void;
};

type ProjectedCity = {
  name: string;
  x: number;
  y: number;
};

type ProjectedRegionLabel = {
  code: string;
  name: string;
  x: number;
  y: number;
  isHighlighted: boolean;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const PANEL_INITIAL_ZOOM = 2.75;
const WHEEL_ZOOM_SENSITIVITY = 0.00055;

function getWheelZoomFactor(event: WheelEvent): number {
  let delta = event.deltaY;
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= 16;
  else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= 400;

  const factor = Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY);
  return Math.max(0.94, Math.min(1.06, factor));
}

function screenSize(base: number, zoomK: number): number {
  return base / Math.max(zoomK, 0.001);
}

/** SVG touch/overflow classes: inline must allow native vertical scroll on iOS. */
export function topoMapSvgInteractionClass(isPanel: boolean): string {
  return isPanel ? "touch-none" : "touch-pan-y overflow-clip";
}

type TopoZoomFilterEvent = {
  type: string;
  button?: number;
};

/**
 * d3-zoom `.filter()` gate.
 * Inline (PDP): never capture touch — 1-finger drag must scroll the page on iOS WebKit.
 * Panel: keep touch pan/pinch; wheel is handled via a separate non-passive listener.
 */
export function shouldAllowTopoZoomEvent(
  isPanel: boolean,
  event: TopoZoomFilterEvent,
): boolean {
  if (event.type === "wheel") return false;
  if (event.type === "dblclick") return true;
  // Inline: disallow all touch so d3-zoom never calls preventDefault on 1-finger scroll.
  if (
    !isPanel &&
    (event.type === "touchstart" || event.type === "touchmove")
  ) {
    return false;
  }
  return (
    !event.button &&
    (event.type === "mousedown" ||
      event.type === "touchstart" ||
      event.type === "touchmove")
  );
}

export function WineProducerTopoMap({
  lat,
  lon,
  name,
  regionName,
  approximate = false,
  className,
  variant = "inline",
  onError,
}: Props) {
  const isPanel = variant === "panel";
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomGroupRef = useRef<SVGGElement>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<
    SVGSVGElement,
    unknown
  > | null>(null);

  const [regions, setRegions] = useState<FranceGeoFeature[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);
  const [zoomK, setZoomK] = useState(1);

  useEffect(() => {
    let cancelled = false;

    void loadFranceRegions()
      .then((loaded) => {
        if (!cancelled) setRegions(loaded);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
          onError?.();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [onError]);

  const highlightedRegion = useMemo(() => {
    if (!regions) return null;
    return (
      findRegionAtPoint(regions, lon, lat) ??
      findRegionByName(regions, regionName)
    );
  }, [regions, lon, lat, regionName]);

  const projection = useMemo(() => {
    if (!regions?.length) return null;
    return createFullFranceProjection(regions);
  }, [regions]);

  const geoPath = useMemo(() => {
    if (!projection) return null;
    return d3.geoPath().projection(projection);
  }, [projection]);

  const highlightCode = highlightedRegion ? getCode(highlightedRegion) : null;

  const dotsByRegion = useMemo(() => {
    if (!regions || !projection || !geoPath) {
      return {} as Record<string, FranceTopoDot[]>;
    }

    const dots: Record<string, FranceTopoDot[]> = {};
    for (const region of regions) {
      const code = getCode(region);
      const area = geoPath.area(region as d3.GeoPermissibleObjects);
      const target = Math.min(320, Math.max(70, Math.round(area / 3200)));
      dots[code] = generateDotsInFeature(
        region,
        projection,
        geoPath,
        target,
      );
    }
    return dots;
  }, [regions, projection, geoPath]);

  const regionLabels = useMemo((): ProjectedRegionLabel[] => {
    if (!regions || !geoPath) return [];

    return regions
      .map((region) => {
        const code = getCode(region);
        const [x, y] = geoPath.centroid(region as d3.GeoPermissibleObjects);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

        return {
          code,
          name: getRegionLabel(getName(region)),
          x,
          y,
          isHighlighted: code === highlightCode,
        };
      })
      .filter((label): label is ProjectedRegionLabel => label != null);
  }, [regions, geoPath, highlightCode]);

  const cities = useMemo((): ProjectedCity[] => {
    if (!projection) return [];

    return FRANCE_MAJOR_CITIES.map((city) => {
      const projected = projection([city.lon, city.lat]);
      if (!projected) return null;
      const [x, y] = projected;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { name: city.name, x, y };
    }).filter((city): city is ProjectedCity => city != null);
  }, [projection]);

  const pin = useMemo(() => {
    if (!projection) return null;
    const projected = projection([lon, lat]);
    if (!projected) return null;
    const [x, y] = projected;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }, [projection, lon, lat]);

  useEffect(() => {
    if (!svgRef.current || !zoomGroupRef.current || !geoPath) return;

    const svgElement = svgRef.current;
    const svg = d3.select(svgElement);
    const zoomGroup = d3.select(zoomGroupRef.current);

    const pad = isPanel ? 120 : 0;
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([MIN_ZOOM, MAX_ZOOM])
      .translateExtent([
        [-pad, -pad],
        [FRANCE_TOPO_WIDTH + pad, FRANCE_TOPO_HEIGHT + pad],
      ])
      .filter((event) => shouldAllowTopoZoomEvent(isPanel, event))
      .on("zoom", (event) => {
        zoomGroup.attr("transform", event.transform.toString());
        setZoomK(event.transform.k);
      });

    svg.call(zoom);
    zoomBehaviorRef.current = zoom;

    // Inline (PDP): strip d3-zoom's non-passive wheel/touch listeners so iOS
    // WebKit can natively vertical-scroll. Keep mousedown drag + button zoom.
    if (!isPanel) {
      svg.on("wheel.zoom", null);
      svg.on("touchstart.zoom", null);
      svg.on("touchmove.zoom", null);
      svg.on("touchend.zoom", null);
    }

    // Panel-only wheel zoom: inline (PDP) must let page scroll pass through,
    // matching mapbox scrollZoom.disable() for the inline variant.
    let handleWheel: ((event: WheelEvent) => void) | null = null;
    if (isPanel) {
      handleWheel = (event: WheelEvent) => {
        event.preventDefault();
        event.stopPropagation();

        const factor = getWheelZoomFactor(event);
        const pointer = d3.pointer(event, svgElement);
        d3.select(svgElement).call(zoom.scaleBy, factor, pointer);
      };
      svgElement.addEventListener("wheel", handleWheel, { passive: false });
    }

    // Panel: start focused on the producer pin so the side map feels alive.
    if (isPanel && pin) {
      const k = PANEL_INITIAL_ZOOM;
      const transform = d3.zoomIdentity
        .translate(FRANCE_TOPO_WIDTH / 2, FRANCE_TOPO_HEIGHT / 2)
        .scale(k)
        .translate(-pin.x, -pin.y);
      svg.call(zoom.transform, transform);
      setZoomK(k);
    } else {
      setZoomK(1);
    }

    setMapVisible(true);

    return () => {
      svg.on(".zoom", null);
      if (handleWheel) {
        svgElement.removeEventListener("wheel", handleWheel);
      }
      zoomBehaviorRef.current = null;
    };
  }, [geoPath, isPanel, pin]);

  const zoomBy = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(200)
      .call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const resetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    if (isPanel && pin) {
      const k = PANEL_INITIAL_ZOOM;
      const transform = d3.zoomIdentity
        .translate(FRANCE_TOPO_WIDTH / 2, FRANCE_TOPO_HEIGHT / 2)
        .scale(k)
        .translate(-pin.x, -pin.y);
      d3.select(svgRef.current)
        .transition()
        .duration(250)
        .call(zoomBehaviorRef.current.transform, transform);
      return;
    }
    d3.select(svgRef.current)
      .transition()
      .duration(250)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  if (loadError) return null;

  if (!regions || !geoPath) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center bg-muted/20 text-sm text-muted-foreground",
          isPanel ? "h-full" : "h-52 sm:h-60",
          className,
        )}
      >
        Laddar karta…
      </div>
    );
  }

  const showWideRegionLabels = zoomK < 2.4;
  const showCities = zoomK >= 1.15;
  const showCityLabels = zoomK >= 1.8;
  const outlineBase = screenSize(isPanel ? 1.35 : 1.1, zoomK);
  const outlineHi = screenSize(isPanel ? 2.4 : 2, zoomK);
  const dotBase = screenSize(1, zoomK);
  const dotHi = screenSize(1.35, zoomK);
  const labelBase = screenSize(11, zoomK);
  const labelHi = screenSize(13, zoomK);
  const cityR = screenSize(2.2, zoomK);
  const cityLabel = screenSize(10, zoomK);
  const pinOuter = screenSize(approximate ? 11 : 9, zoomK);
  const pinInner = screenSize(approximate ? 5 : 4.5, zoomK);
  const pinStroke = screenSize(1.75, zoomK);
  const pinInnerStroke = screenSize(2.25, zoomK);

  return (
    <div
      className={cn(
        "relative text-foreground",
        isPanel && "h-full w-full bg-card",
        className,
      )}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${FRANCE_TOPO_WIDTH} ${FRANCE_TOPO_HEIGHT}`}
        className={cn(
          "w-full",
          topoMapSvgInteractionClass(isPanel),
          isPanel ? "h-full" : "h-52 sm:h-60",
          "cursor-grab active:cursor-grabbing",
          mapVisible ? "opacity-100" : "opacity-0",
          "transition-opacity duration-300",
        )}
        preserveAspectRatio={isPanel ? "xMidYMid slice" : "xMidYMid meet"}
        role="img"
        aria-label={`Karta över ${name}${highlightedRegion ? ` i ${getName(highlightedRegion)}` : ""}`}
      >
        <g ref={zoomGroupRef}>
          {regions.map((region) => {
            const code = getCode(region);
            const isHighlighted = code === highlightCode;

            return (
              <path
                key={`outline-${code}`}
                d={geoPath(region as d3.GeoPermissibleObjects) || ""}
                fill="transparent"
                stroke="currentColor"
                strokeWidth={isHighlighted ? outlineHi : outlineBase}
                opacity={isHighlighted ? 0.8 : 0.32}
              />
            );
          })}

          {regions.map((region) => {
            const code = getCode(region);
            const isHighlighted = code === highlightCode;
            const dots = dotsByRegion[code] || [];
            const baseOpacity = isHighlighted ? 0.58 : 0.16;

            return (
              <g key={`dots-${code}`} style={{ pointerEvents: "none" }}>
                {dots.map((dot, index) => (
                  <circle
                    key={index}
                    cx={dot.x}
                    cy={dot.y}
                    r={isHighlighted ? dotHi : dotBase}
                    fill="currentColor"
                    opacity={baseOpacity}
                  />
                ))}
              </g>
            );
          })}

          {regionLabels.map((label) => {
            if (!label.isHighlighted && !showWideRegionLabels) return null;
            return (
              <text
                key={`region-label-${label.code}`}
                x={label.x}
                y={label.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="currentColor"
                opacity={label.isHighlighted ? 0.9 : 0.42}
                fontSize={label.isHighlighted ? labelHi : labelBase}
                fontWeight={label.isHighlighted ? 600 : 500}
                style={{
                  pointerEvents: "none",
                  fontFamily: "ui-sans-serif, system-ui, sans-serif",
                }}
              >
                {label.name}
              </text>
            );
          })}

          {showCities
            ? cities.map((city) => (
                <g key={`city-${city.name}`} style={{ pointerEvents: "none" }}>
                  <circle
                    cx={city.x}
                    cy={city.y}
                    r={cityR}
                    fill="currentColor"
                    opacity={0.55}
                  />
                  {showCityLabels ? (
                    <text
                      x={city.x + screenSize(7, zoomK)}
                      y={city.y + screenSize(3, zoomK)}
                      fill="currentColor"
                      opacity={0.5}
                      fontSize={cityLabel}
                      fontWeight={500}
                      style={{
                        fontFamily: "ui-sans-serif, system-ui, sans-serif",
                      }}
                    >
                      {city.name}
                    </text>
                  ) : null}
                </g>
              ))
            : null}

          {pin ? (
            <g style={{ pointerEvents: "none" }}>
              <circle
                cx={pin.x}
                cy={pin.y}
                r={pinOuter}
                fill="none"
                stroke="currentColor"
                strokeWidth={pinStroke}
                opacity={0.4}
              />
              <circle
                cx={pin.x}
                cy={pin.y}
                r={pinInner}
                fill="currentColor"
                stroke="hsl(var(--background))"
                strokeWidth={pinInnerStroke}
              />
            </g>
          ) : null}
        </g>
      </svg>

      <div
        className={cn(
          "absolute right-2 flex flex-col overflow-clip rounded-md border border-border/60 bg-background/90 shadow-sm backdrop-blur-sm",
          isPanel ? "top-3" : "top-2",
        )}
      >
        <button
          type="button"
          aria-label="Zooma in"
          className="flex h-8 w-8 items-center justify-center text-foreground transition-colors hover:bg-muted"
          onClick={() => zoomBy(1.35)}
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Zooma ut"
          className="flex h-8 w-8 items-center justify-center border-t border-border/60 text-foreground transition-colors hover:bg-muted"
          onClick={() => zoomBy(1 / 1.35)}
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        className={cn(
          "absolute right-2 rounded-md border border-border/60 bg-background/90 px-2 py-1 text-[10px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-muted hover:text-foreground",
          isPanel ? "top-[5.25rem]" : "top-[4.75rem] sm:top-[5.25rem]",
        )}
        onClick={resetZoom}
      >
        Återställ
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2">
        <div className="rounded-md bg-background/90 px-2 py-1 text-xs shadow-sm backdrop-blur-sm">
          {name}
        </div>
        {highlightedRegion ? (
          <div className="rounded-md bg-background/90 px-2 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
            {getName(highlightedRegion)}
            {approximate ? " · uppskattad" : ""}
          </div>
        ) : null}
      </div>
    </div>
  );
}
