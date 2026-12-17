import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import { AppMenu } from "../map/chrome";
import { fill } from "../walks/format";
import { Avatar } from "./Avatar";
import { useCollection } from "./hooks";
import { rankFor } from "./progress";
import styles from "./ProfileMenu.module.css";

/**
 * The one way into the menu, everywhere: "me" as the Figma's home draws it
 * (1058:955), the brown rock in the progress ring with the level under it.
 * Opens the menu (AppMenu): the garden, the leaderboard, settings.
 */
export function ProfileMenu({ className }: { className?: string }) {
  const { user } = useAuth();
  const collection = useCollection({ enabled: Boolean(user) });
  const rank = rankFor(collection.data?.trees_verified ?? 0);
  return (
    <AppMenu
      trigger={
        <button
          type="button"
          className={
            className ? `${styles.profile} ${className}` : styles.profile
          }
          aria-label={fill(t.progress.avatarLabel, {
            level: rank.level,
            rank: t.progress.ranks[rank.key],
          })}
        >
          <Avatar rank={rank} />
        </button>
      }
    />
  );
}
