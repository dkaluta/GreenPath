import {
  LEADERBOARD_PERIODS,
  type LeaderboardEntry,
  type LeaderboardPeriod,
} from "@shared/schemas/leaderboard";
import { useState } from "react";
import { Spinner, Tabs } from "../../components";
import { useLeaderboard } from "../../features/leaderboard/hooks";
import { MapScreen } from "../../features/map";
import actions from "../../features/verifications/actions.module.css";
import { fill, formatNumber, plural } from "../../features/walks/format";
import { LANG } from "../../lib/config";
import { cx } from "../../lib/cx";
import { t } from "../../lib/i18n";
import styles from "./LeaderboardPage.module.css";

/**
 * Who checked and reported the most trees this week, this month and ever.
 * National, or the person's own city once enough people contribute there
 * (LOCAL_BOARD_MIN_CONTRIBUTORS in shared/schemas/leaderboard.ts). People
 * are shown only by their generated username. Reached from the collection
 * and the app menu; a full page on phones, the floating panel on desktop.
 */
export default function LeaderboardPage() {
  const [period, setPeriod] = useState<LeaderboardPeriod>("week");
  const [scope, setScope] = useState("auto");
  const board = useLeaderboard(period, scope);

  return (
    <MapScreen title={t.leaderboard.title} phone="page" back="/collection">
      <Tabs
        className={styles.board}
        value={period}
        onValueChange={(value) => setPeriod(value as LeaderboardPeriod)}
      >
        <Tabs.List aria-label={t.leaderboard.periodLabel}>
          {LEADERBOARD_PERIODS.map((value) => (
            <Tabs.Tab key={value} value={value}>
              {t.leaderboard.periods[value]}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {LEADERBOARD_PERIODS.map((value) => (
          <Tabs.Panel key={value} value={value} className={styles.panel}>
            {value === period ? (
              <Board
                board={board}
                onScope={setScope}
                onRetry={() => void board.refetch()}
              />
            ) : null}
          </Tabs.Panel>
        ))}
      </Tabs>
    </MapScreen>
  );
}

function Board({
  board,
  onScope,
  onRetry,
}: {
  board: ReturnType<typeof useLeaderboard>;
  onScope: (scope: string) => void;
  onRetry: () => void;
}) {
  if (board.isPending) return <Spinner />;
  if (board.isError) {
    return (
      <>
        <p role="alert" className={actions.error}>
          {t.leaderboard.failed}
        </p>
        <button type="button" className={actions.secondary} onClick={onRetry}>
          {t.leaderboard.retry}
        </button>
      </>
    );
  }

  const { entries, me, local, city } = board.data;
  const meShown = entries.some((entry) => entry.me);

  return (
    <>
      {local?.open ? (
        <div
          className={styles.scopes}
          role="group"
          aria-label={t.leaderboard.scopeLabel}
        >
          <button
            type="button"
            className={styles.scope}
            aria-pressed={city === null}
            onClick={() => onScope("national")}
          >
            {t.leaderboard.national}
          </button>
          <button
            type="button"
            className={styles.scope}
            aria-pressed={city !== null}
            onClick={() => onScope(local.city.id)}
          >
            {local.city.name[LANG]}
          </button>
        </div>
      ) : (
        <>
          <h2 className={styles.scopeTitle}>{t.leaderboard.national}</h2>
          {local ? (
            <p className={styles.muted}>
              {fill(t.leaderboard.lockedCity, {
                city: local.city.name[LANG],
                needed: formatNumber(local.needed),
                count: formatNumber(local.contributors),
              })}
            </p>
          ) : null}
        </>
      )}

      {entries.length === 0 ? (
        <p className={styles.muted}>{t.leaderboard.empty}</p>
      ) : (
        <ol
          className={cx(styles.list, board.isPlaceholderData && styles.stale)}
          aria-busy={board.isPlaceholderData}
        >
          {entries.map((entry, index) => (
            <Row key={`${entry.place}-${index}`} entry={entry} />
          ))}
          {me && !meShown ? (
            <>
              <li className={styles.gap} aria-hidden="true">
                ⋯
              </li>
              <Row entry={me} />
            </>
          ) : null}
        </ol>
      )}

      {me ? null : <p className={styles.muted}>{t.leaderboard.noPoints}</p>}
      <p className={styles.note}>{t.leaderboard.howPoints}</p>
    </>
  );
}

function Row({ entry }: { entry: LeaderboardEntry }) {
  return (
    <li
      className={cx(styles.row, entry.me && styles.me)}
      aria-current={entry.me ? "true" : undefined}
    >
      <span
        className={styles.place}
        aria-label={fill(t.leaderboard.place, {
          place: formatNumber(entry.place),
        })}
      >
        {formatNumber(entry.place)}
      </span>
      <span className={styles.name}>
        <bdi dir="ltr">{entry.username}</bdi>
        {entry.me ? (
          <span className={styles.you}>{t.leaderboard.you}</span>
        ) : null}
      </span>
      <span className={styles.points}>
        {plural(t.leaderboard.points, entry.points)}
      </span>
    </li>
  );
}
