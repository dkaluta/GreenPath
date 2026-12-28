import { SITE_URL } from "@shared/app";
import { t } from "../../lib/i18n";
import styles from "./DesktopSplash.module.css";
import qr from "./site-qr.svg";
import crown from "./splash-crown.svg";

/**
 * What a computer shows in place of the app: the opening's yellow and logo,
 * and a QR code to open the site on a phone. client/lib/PhoneOnly.tsx says
 * when.
 *
 * site-qr.svg is a picture, not drawn here: the code of SITE_URL at error
 * correction H, with the squares under the crown taken out. If the address
 * changes, make a new one and scan it.
 */
export function DesktopSplash() {
  return (
    <main className={styles.screen}>
      <div className={styles.words}>
        <p className={styles.logo}>
          <img src={crown} alt="" width={64} height={64} />
          <span>{t.appName}</span>
        </p>
        <h1 className={styles.title}>{t.desktop.title}</h1>
        <p className={styles.body}>{t.desktop.body}</p>
        <p className={styles.address} dir="ltr">
          {new URL(SITE_URL).host}
        </p>
      </div>
      <img className={styles.code} src={qr} alt={t.desktop.code} />
    </main>
  );
}
