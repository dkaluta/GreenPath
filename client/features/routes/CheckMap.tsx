import type { Tree } from "@shared/schemas/tree";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapView,
  useUserLocation,
  type MapHandle,
  type MapViewProps,
  type VerifyLayer,
  type VerifyTree,
} from "../map";
import { useTreesInView } from "../map/useTreesInView";
import { stopTreeFrom } from "../map/useTreesToVerify";
import type { StopTree } from "../verifications/flow";
import { CHECK_VIEW } from "./checkView";
import { readKeptRoute, type KeptRoute } from "./keptRoute";
import { walkLines } from "./lines";
import { measureLine, pointAlong } from "./progress";
import { useTreesAlong } from "./treesAlong";

type CheckMapProps = {
  /** The tree being checked: large and yellow, in the middle. */
  tree: { id: string; lat: number; lng: number };
  /** How much of the bottom the card covers, in pixels. */
  bottom: number;
  /** Another tree was tapped. Without it, trees cannot be tapped. */
  onSelect?: (tree: StopTree) => void;
  /** A street tree's own card opened or closed: see MapView. */
  onTreeCard?: MapViewProps["onTreeCard"];
  /** A tap on the map where nothing opens: see MapView. */
  onEmptyTap?: () => void;
};

/**
 * The map behind the cards of a check (StopPage, ThanksPage). It keeps the
 * rules of the map the person came from, so nothing vanishes as the card
 * opens: on a walk its route and the trees along it, otherwise the home
 * map's trees to verify, in pills where they crowd. A tree shown as a badge
 * has no crown under it, and the trees they verified keep their marks
 * (both MapView's own doing).
 */
export function CheckMap(props: CheckMapProps) {
  const [walk] = useState(readKeptRoute);
  return walk ? (
    <WalkCheckMap {...props} walk={walk} />
  ) : (
    <HomeCheckMap {...props} />
  );
}

function HomeCheckMap(props: CheckMapProps) {
  const { trees, byId, look } = useTreesInView();
  return (
    <TreesMap {...props} trees={trees} byId={byId} cluster onView={look} />
  );
}

/**
 * The map behind a box that is not about one tree (reporting): the walk's
 * route, its trees and where the person is stay in sight. Not tappable.
 */
export function BehindMap({ className }: { className?: string }) {
  const [walk] = useState(readKeptRoute);
  return walk ? (
    <BehindWalkMap className={className} walk={walk} />
  ) : (
    <MapView className={className} />
  );
}

function BehindWalkMap({
  walk,
  className,
}: {
  walk: KeptRoute;
  className?: string;
}) {
  const { trees, lines } = useKeptWalk(walk);
  const { position } = useUserLocation();
  const verify = useMemo(() => ({ trees, next: null }), [trees]);
  return (
    <MapView
      className={className}
      lines={lines}
      verify={verify}
      userLocation={position}
    />
  );
}

/** The walk's trees, and its route walked and left, as the walk draws them. */
function useKeptWalk(walk: KeptRoute) {
  const { route, along = 0 } = walk;
  const { onRoute, byId } = useTreesAlong(route.geometry.coordinates);
  const trees = useMemo(() => onRoute.map(({ tree }) => tree), [onRoute]);
  const lines = useMemo(() => {
    const line = measureLine(route.geometry.coordinates);
    return walkLines(route, line, along > 0 ? pointAlong(line, along) : null);
  }, [route, along]);
  return { trees, byId, lines };
}

function WalkCheckMap({ walk, ...props }: CheckMapProps & { walk: KeptRoute }) {
  return <TreesMap {...props} {...useKeptWalk(walk)} />;
}

function TreesMap({
  tree,
  bottom,
  onSelect,
  onTreeCard,
  onEmptyTap,
  trees,
  byId,
  cluster = false,
  lines,
  onView,
}: CheckMapProps & {
  trees: VerifyTree[];
  byId: Map<string, Tree>;
  cluster?: boolean;
  lines?: MapViewProps["lines"];
  onView?: ReturnType<typeof useTreesInView>["look"];
}) {
  const map = useRef<MapHandle>(null);
  const { position } = useUserLocation();
  const { id, lng, lat } = tree;

  const verify = useMemo<VerifyLayer>(
    () => ({
      // The tree itself always: its tile may still be loading, and one met
      // on a walk may be of a kind the home map does not ask about.
      trees: trees.some((other) => other.id === id)
        ? trees
        : [...trees, { id, position: [lng, lat] }],
      cluster,
      next: id,
      open: id,
      focus: { zoom: CHECK_VIEW.zoom, bottom },
      onSelect: onSelect
        ? ({ id: tapped }) => {
            const record = byId.get(tapped);
            if (record)
              onSelect(stopTreeFrom(record, { side: "ahead", metres: 0 }));
          }
        : undefined,
    }),
    [trees, byId, cluster, id, lng, lat, bottom, onSelect],
  );

  // A new map opens with the tree in its very middle; clear of the card.
  useEffect(() => {
    map.current?.getMap()?.jumpTo({ padding: { bottom } });
  }, [bottom]);

  return (
    <MapView
      ref={map}
      center={[lng, lat]}
      zoom={CHECK_VIEW.zoom}
      insets={{ bottom }}
      lines={lines}
      userLocation={position}
      verify={verify}
      onTreeCard={onTreeCard}
      onEmptyTap={onEmptyTap}
      onMoveEnd={(_, zoom) => {
        const bounds = map.current?.getMap()?.getBounds();
        if (!bounds) return;
        onView?.(
          [
            bounds.getWest(),
            bounds.getSouth(),
            bounds.getEast(),
            bounds.getNorth(),
          ],
          zoom,
        );
      }}
    />
  );
}
