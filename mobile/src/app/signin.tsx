import {
  authErrorKind,
  cleanCode,
  isPlausibleCode,
} from "@client/lib/passkeys";
import {
  Button,
  Form,
  Host,
  ProgressView,
  Section,
  Text,
  TextField,
} from "@expo/ui/swift-ui";
import {
  autocorrectionDisabled,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  frame,
  keyboardType,
  textContentType,
  textInputAutocapitalization,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { t } from "@/lib/i18n";
import { palette } from "@/theme/colors";
import { font } from "@/theme/type";

/*
 * Sign in, sign up and recovery, in a sheet: a native form, one step at a
 * time, with the web's steps and words (client/pages/signin/). Signing in
 * is the email and then a passkey, from the system passkey sheet; signing
 * up and recovery go through a link or code sent to the email, then make a
 * passkey on this phone. Saving a temporary account (?mode=claim) is the
 * same, with the email added to that account.
 */

type Step = "email" | "code" | "username" | "passkey";

export default function SignIn() {
  const auth = useAuth();
  const { mode: asked } = useLocalSearchParams<{ mode?: string }>();
  const [asking, setStep] = useState<Step>(
    auth.needsPasskey ? "passkey" : "email",
  );
  const [chosen, setMode] = useState<"signUp" | "recover" | "claim">(
    asked === "claim" ? "claim" : "signUp",
  );
  // A temporary account is saved, not replaced by a new one.
  const mode = chosen === "signUp" && auth.isTemporary ? "claim" : chosen;
  const afterCode = mode === "signUp" ? "username" : "passkey";
  // The emailed link was followed, which opens the app signed in: no code.
  const step =
    asking === "code" && auth.session && !auth.isTemporary ? afterCode : asking;
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      if (__DEV__) console.warn("Sign-in failed", caught);
      setError(t.auth.errors[authErrorKind(caught)]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBusy(false);
    }
  };
  const send = (how: typeof mode) =>
    how === "claim"
      ? auth.claimWithEmail(email)
      : auth.sendEmailCode(email, how === "signUp");
  const done = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };
  const validEmail = /\S+@\S+\.\S+/.test(email);
  const primary = [
    buttonStyle("borderedProminent"),
    foregroundStyle(palette.onTint),
    controlSize("large"),
    frame({ maxWidth: Infinity }),
  ];

  if (!auth.enabled) {
    return (
      <Host style={{ flex: 1 }}>
        <Form modifiers={[font({ textStyle: "body" })]}>
          <Section title={t.auth.notSetUpTitle}>
            <Text>{t.auth.notSetUpBody}</Text>
          </Section>
        </Form>
      </Host>
    );
  }

  return (
    <Host style={{ flex: 1 }}>
      <Form modifiers={[tint(palette.tint), font({ textStyle: "body" })]}>
        {error ? (
          <Section>
            <Text modifiers={[foregroundStyle("#c0362c")]}>{error}</Text>
          </Section>
        ) : null}
        {step === "email" ? (
          <>
            <Section
              title={asked === "claim" ? t.auth.saveTitle : t.auth.title}
              footer={<Text>{t.auth.emailHelp}</Text>}
            >
              <Text>{asked === "claim" ? t.auth.saveIntro : t.auth.intro}</Text>
              {asked === "claim" ? null : (
                <Text>
                  {auth.isTemporary ? t.auth.bringTemporary : t.auth.optional}
                </Text>
              )}
              <TextField
                placeholder={t.auth.emailLabel}
                autoFocus
                onTextChange={setEmail}
                modifiers={[
                  keyboardType("email-address"),
                  textContentType("emailAddress"),
                  textInputAutocapitalization("never"),
                  autocorrectionDisabled(),
                ]}
              />
            </Section>
            {asked === "claim" ? null : (
              <Section>
                <Button
                  label={t.auth.signIn}
                  systemImage="person.badge.key.fill"
                  modifiers={[...primary, disabled(!validEmail || busy)]}
                  onPress={() =>
                    void run(async () => {
                      await auth.signInWithPasskey(email);
                      done();
                    })
                  }
                />
              </Section>
            )}
            <Section title={asked === "claim" ? undefined : t.auth.noAccount}>
              <Button
                label={
                  asked === "claim" ? t.auth.saveAccount : t.auth.createAccount
                }
                modifiers={[disabled(!validEmail || busy)]}
                onPress={() =>
                  void run(async () => {
                    const how = auth.isTemporary ? "claim" : "signUp";
                    await send(how);
                    setMode(how);
                    setStep("code");
                  })
                }
              />
            </Section>
            {asked === "claim" ? null : (
              <Section title={t.auth.lostPasskey}>
                <Button
                  label={t.auth.recover}
                  modifiers={[disabled(!validEmail || busy)]}
                  onPress={() =>
                    void run(async () => {
                      await send("recover");
                      setMode("recover");
                      setStep("code");
                    })
                  }
                />
              </Section>
            )}
          </>
        ) : step === "code" ? (
          <>
            <Section title={t.auth.codeTitle}>
              <Text>{t.auth.codeSent}</Text>
              <TextField
                placeholder={t.auth.codeLabel}
                onTextChange={(text) => setCode(cleanCode(text))}
                modifiers={[
                  keyboardType("numeric"),
                  textContentType("oneTimeCode"),
                ]}
              />
            </Section>
            <Section>
              <Button
                label={t.auth.verify}
                modifiers={[
                  ...primary,
                  disabled(!isPlausibleCode(code) || busy),
                ]}
                onPress={() =>
                  void run(async () => {
                    if (mode === "claim")
                      await auth.verifyClaimCode(email, code);
                    else await auth.verifyEmailCode(email, code);
                    setStep(afterCode);
                  })
                }
              />
              <Button
                label={t.auth.resend}
                modifiers={[disabled(busy)]}
                onPress={() => void run(() => send(mode))}
              />
            </Section>
          </>
        ) : step === "username" ? (
          <>
            <Section
              title={t.auth.usernameTitle}
              footer={<Text>{t.auth.usernameIntro}</Text>}
            >
              {auth.profile ? (
                <Text>{auth.profile.username}</Text>
              ) : (
                <ProgressView />
              )}
              <Button
                label={t.auth.reroll}
                systemImage="dice"
                modifiers={[disabled(busy || !auth.profile)]}
                onPress={() => void run(auth.rerollUsername)}
              />
            </Section>
            <Section>
              <Button
                label={t.auth.continue}
                modifiers={primary}
                onPress={() => setStep("passkey")}
              />
            </Section>
          </>
        ) : (
          <>
            <Section title={t.auth.passkeyTitle}>
              <Text>{t.auth.passkeyIntro}</Text>
            </Section>
            <Section>
              <Button
                label={t.auth.createPasskey}
                systemImage="person.badge.key.fill"
                modifiers={[...primary, disabled(busy)]}
                onPress={() =>
                  void run(async () => {
                    await auth.registerPasskey();
                    done();
                  })
                }
              />
            </Section>
          </>
        )}
        {busy ? (
          <Section>
            <ProgressView />
          </Section>
        ) : null}
      </Form>
    </Host>
  );
}
