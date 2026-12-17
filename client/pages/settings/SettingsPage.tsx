import { Link, useLocation } from "react-router";
import { RadioGroup } from "../../components";
import { MapScreen } from "../../features/map";
import { useAuth } from "../../lib/auth";
import { ADDRESS, LANG, SOURCE_URL } from "../../lib/config";
import {
  ADDRESSES,
  LANGUAGES,
  setAddress,
  setLanguage,
  t,
  type Address,
  type Lang,
} from "../../lib/i18n";
import {
  setThemeSetting,
  THEME_SETTINGS,
  useThemeSetting,
  type ThemeSetting,
} from "../../lib/theme";
import styles from "./SettingsPage.module.css";

/**
 * What the menu (features/map/chrome.tsx) keeps out of the way: the theme,
 * the language, how to address the person (in Hebrew and Arabic), adding
 * a passkey, and the source code (the AGPL licence asks for a link).
 * Open to everyone: the theme and language need no account.
 */
export default function SettingsPage() {
  const location = useLocation();
  const theme = useThemeSetting();
  const { user, loading, needsPasskey, saveAddress } = useAuth();

  async function chooseAddress(address: Address) {
    if (address === ADDRESS) return;
    // Save it with the profile first: the page reloads in the new form.
    if (user) {
      await saveAddress(address).catch((error: unknown) =>
        console.error("Could not save the address:", error),
      );
    }
    setAddress(address);
  }

  return (
    <MapScreen title={t.nav.settings} phone="page" back="/">
      <div className={styles.page}>
        <section className={styles.section} aria-labelledby="settings-theme">
          <h2 id="settings-theme" className={styles.heading}>
            {t.theme.label}
          </h2>
          <RadioGroup
            aria-labelledby="settings-theme"
            value={theme}
            onValueChange={(value) => setThemeSetting(value as ThemeSetting)}
          >
            {THEME_SETTINGS.map((setting) => (
              <RadioGroup.Option key={setting} value={setting}>
                {t.theme[setting]}
              </RadioGroup.Option>
            ))}
          </RadioGroup>
        </section>

        <section className={styles.section} aria-labelledby="settings-lang">
          <h2 id="settings-lang" className={styles.heading}>
            {t.language}
          </h2>
          <RadioGroup
            aria-labelledby="settings-lang"
            value={LANG}
            onValueChange={(value) => {
              if (value !== LANG) setLanguage(value as Lang);
            }}
          >
            {(Object.keys(LANGUAGES) as Lang[]).map((lang) => (
              <RadioGroup.Option key={lang} value={lang}>
                <span lang={lang} dir={LANGUAGES[lang].dir}>
                  {LANGUAGES[lang].name}
                </span>
              </RadioGroup.Option>
            ))}
          </RadioGroup>
        </section>

        {/* English has no gendered address, so nothing to choose. */}
        {LANG === "en" ? null : (
          <section
            className={styles.section}
            aria-labelledby="settings-address"
          >
            <h2 id="settings-address" className={styles.heading}>
              {t.address.label}
            </h2>
            <RadioGroup
              aria-labelledby="settings-address"
              value={ADDRESS}
              onValueChange={(value) => void chooseAddress(value as Address)}
            >
              {ADDRESSES.map((address) => (
                <RadioGroup.Option key={address} value={address}>
                  {t.address[address]}
                </RadioGroup.Option>
              ))}
            </RadioGroup>
          </section>
        )}

        {user && !loading && !needsPasskey ? (
          <section
            className={styles.section}
            aria-labelledby="settings-account"
          >
            <h2 id="settings-account" className={styles.heading}>
              {t.settings.account}
            </h2>
            <Link
              className={styles.link}
              to="/signin"
              state={{ step: "passkey", mode: "add", from: location.pathname }}
            >
              {t.auth.addPasskey}
            </Link>
          </section>
        ) : null}

        <section className={styles.section} aria-labelledby="settings-about">
          <h2 id="settings-about" className={styles.heading}>
            {t.settings.about}
          </h2>
          <a
            className={styles.link}
            href={SOURCE_URL}
            target="_blank"
            rel="noreferrer"
          >
            {t.nav.source}
          </a>
        </section>
      </div>
    </MapScreen>
  );
}
