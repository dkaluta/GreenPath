import type {
  Leaderboard,
  LeaderboardPeriod,
} from "@shared/schemas/leaderboard";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

export const leaderboardKeys = {
  all: ["leaderboard"] as const,
  board: (period: LeaderboardPeriod, scope: string) =>
    [...leaderboardKeys.all, period, scope] as const,
};

/**
 * The leaderboard for a period. `scope` is "auto" (the person's city when
 * its board is open, else national), "national" or a city id.
 */
export function useLeaderboard(period: LeaderboardPeriod, scope: string) {
  return useQuery({
    queryKey: leaderboardKeys.board(period, scope),
    queryFn: () =>
      api<Leaderboard>(
        `/api/leaderboard?${new URLSearchParams({ period, scope }).toString()}`,
      ),
    // Switching tabs keeps the last board up until the next one arrives.
    placeholderData: keepPreviousData,
  });
}
