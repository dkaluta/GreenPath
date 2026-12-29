import { useState } from "react";
import { Outlet, useLocation } from "react-router";
import { DesktopSplash } from "../features/launch/DesktopSplash";
import { isComputer, readDeviceSignals } from "./device";

/**
 * Open on a computer too, by their address: reviewers go over the reports,
 * and the Hasadna's team downloads the verified trees from the settings,
 * both signed in.
 */
const ON_COMPUTERS = ["/settings", "/signin", "/review"];

/**
 * Around the whole app: on a computer the splash with the QR code shows
 * instead (features/launch/DesktopSplash.tsx). Phones and tablets get the
 * app. The rule is in ./device.ts.
 */
export function PhoneOnly() {
  const { pathname } = useLocation();
  const [computer] = useState(() => isComputer(readDeviceSignals()));
  return computer && !ON_COMPUTERS.includes(pathname) ? (
    <DesktopSplash />
  ) : (
    <Outlet />
  );
}
