import { useAuth } from "../../lib/auth";
import { t } from "../../lib/i18n";
import { AppMenu } from "../map/chrome";
import { fill, plural } from "../walks/format";
import { Avatar } from "./Avatar";
import { useShownCollection } from "./hooks";
import { rankFor } from "./progress";
import styles from "./ProfileMenu.module.css";

/**
 * The one way into the menu, everywhere: "me" as the Figma's home draws it
 * (1058:955), the brown rock in the progress ring with their points under it.
 * Opens the menu (AppMenu): the garden, the points, settings. In the garden
 * the ring is yellow inside and its tag names the stage (1841:4743).
 */
export function ProfileMenu({
  className,
  look = "home",
}: {
  className?: string;
  look?: "home" | "garden";
}) {
  const { user } = useAuth();
  const collection = useShownCollection({ enabled: Boolean(user) });
  const rank = rankFor(collection.data?.points ?? 0);
  const points = plural(t.progress.points, collection.data?.points ?? 0);
  return (
    <AppMenu
      trigger={
        <button
          type="button"
          className={
            className ? `${styles.profile} ${className}` : styles.profile
          }
          aria-label={fill(t.progress.avatarLabel, {
            rank: t.progress.ranks[rank.key],
            points,
          })}
        >
          <Avatar
            rank={rank}
            look={look}
            tag={look === "garden" ? t.progress.ranks[rank.key] : points}
          />
        </button>
      }
    />
  );
}
