import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { ClassLevelUpCard } from "../../features/demo/ClassLevelUpCard";
import { useReviewAccess } from "../../features/review/hooks";
import { VerifiedTreesDownload } from "../../features/export/VerifiedTreesDownload";
import { BackChevron, MapScreen, useBack } from "../../features/map";
import { mapCredits } from "../../features/map/credits";
import { PasskeyList } from "../../features/passkeys";
import { useAuth } from "../../lib/auth";
import { ADDRESS, LANG, SOURCE_URL } from "../../lib/config";
import {
  ADDRESSES,
  LANGUAGES,
  OFFERED,
  setAddress,
  setLanguage,
  t,
  type Address,
  type Lang,
} from "../../lib/i18n";
import styles from "./SettingsPage.module.css";

/**
 * What the menu (features/map/chrome.tsx) keeps out of the way: the
 * language, how to address the person (in Hebrew and Arabic), the
 * passkeys (each with its provider's icon, to add, rename or remove), the
 * map's credits (not on the map itself), and the source code (the AGPL
 * licence asks for a link). The Hasadna's team also gets the verified
 * trees to download here, and reviewers the way to the reports (/review)
 * and, in demo mode, a level-up for the whole class.
 * Open to everyone: the language needs no account. There is one look, the
 * Figma's light one, so no theme to choose.
 *
 * The Figma has no settings screen, so it is drawn in Ready for dev's
 * language for the route suggestions (1058:525): over the map, a brown
 * pill for the title as the destination's, and light 14px cards below,
 * the chosen option yellow as the chosen route's card.
 */
export default function SettingsPage() {
  const location = useLocation();
  const close = useBack("/");
  const { user, loading, needsPasskey, saveAddress } = useAuth();
  const access = useReviewAccess();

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
    <MapScreen
      title={t.nav.settings}
      phone="float"
      desktop="float"
      back="/"
      onTapOutside={close}
      // The h1 is the screen's own; the pill shows it.
      banner={
        <p className={styles.title} aria-hidden="true" data-own-panes>
          {t.nav.settings}
        </p>
      }
    >
      <div className={styles.cards} data-peek-end>
        <Choices
          name="lang"
          label={t.language}
          value={LANG}
          options={OFFERED.map((lang) => ({
            value: lang,
            label: (
              <span lang={lang} dir={LANGUAGES[lang].dir}>
                {LANGUAGES[lang].name}
              </span>
            ),
          }))}
          onChange={(value) => {
            if (value !== LANG) setLanguage(value as Lang);
          }}
        />
        {/* English has no gendered address, so nothing to choose. */}
        {LANG === "en" ? null : (
          <Choices
            name="address"
            label={t.address.label}
            value={ADDRESS}
            options={ADDRESSES.map((address) => ({
              value: address,
              label: t.address[address],
            }))}
            onChange={(value) => void chooseAddress(value as Address)}
          />
        )}

        {user && !loading && !needsPasskey ? (
          <PasskeyList
            add={
              <Link
                className={styles.addRow}
                to="/signin"
                state={{
                  step: "passkey",
                  mode: "add",
                  from: location.pathname,
                }}
              >
                {t.auth.addPasskey}
                <Forward />
              </Link>
            }
          />
        ) : null}
        {user && !loading && access.data?.reviewer ? (
          <Link className={styles.row} to="/review">
            {t.review.title}
            <Forward />
          </Link>
        ) : null}
        {user && !loading ? <ClassLevelUpCard /> : null}
        {user && !loading ? <VerifiedTreesDownload /> : null}
        <div className={styles.card}>
          <p className={styles.label}>{t.map.attribution}</p>
          <p className={styles.credits}>
            {mapCredits(LANG).map((credit, i) => (
              <span key={credit.url}>
                {i > 0 ? " / " : null}
                <a href={credit.url} target="_blank" rel="noreferrer">
                  {credit.logo ? (
                    <CreditMark name={credit.name} logo={credit.logo} />
                  ) : (
                    credit.name
                  )}
                </a>
              </span>
            ))}
          </p>
          {/* Apple's terms: the weather is credited, with word that its
              data was changed (the shade and greetings are worked out from
              it). */}
          <p className={styles.creditNotice}>{t.map.weatherModified}</p>
        </div>
        <a
          className={styles.row}
          href={SOURCE_URL}
          target="_blank"
          rel="noreferrer"
        >
          {t.nav.source}
          <Forward />
        </a>
      </div>
    </MapScreen>
  );
}

/** A credit's own mark, or its name in words if the picture does not load. */
function CreditMark({
  name,
  logo,
}: {
  name: string;
  logo: NonNullable<ReturnType<typeof mapCredits>[number]["logo"]>;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return name;
  return (
    <img
      className={styles.creditMark}
      src={logo.src}
      srcSet={logo.srcSet}
      height={logo.height}
      alt={name}
      onError={() => setFailed(true)}
    />
  );
}

/** A group of choices on one card, the chosen one yellow. */
function Choices({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: ReactNode }[];
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className={styles.card}>
      <legend className={styles.label}>{label}</legend>
      <div className={styles.choices}>
        {options.map((option) => (
          <label key={option.value} className={styles.choice}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The back chevron turned to point onwards. */
function Forward() {
  return (
    <span className={styles.forward}>
      <BackChevron size={18} />
    </span>
  );
}
