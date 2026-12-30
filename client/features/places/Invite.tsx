import { t } from "../../lib/i18n";
import { TreeArt } from "../collection/TreeArt";
import styles from "./places.module.css";

/** Before the first search, when there are no recent places to show. */
export function Invite() {
  return (
    <section className={styles.invite}>
      <div className={styles.inviteWords}>
        <h2 className={styles.inviteTitle}>{t.home.destinationTitle}</h2>
        <p className={styles.inviteHint}>{t.home.destinationHint}</p>
      </div>
      <span className={styles.inviteTrees}>
        <TreeArt kind="flowering" height={104} grain />
        <TreeArt kind="fruit" height={72} grain />
      </span>
    </section>
  );
}
