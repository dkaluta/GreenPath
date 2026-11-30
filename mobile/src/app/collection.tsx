import {
  Button,
  ContentUnavailableView,
  Form,
  Host,
  HStack,
  ProgressView,
  Section,
  Spacer,
  Text,
} from "@expo/ui/swift-ui";
import { foregroundStyle, tint } from "@expo/ui/swift-ui/modifiers";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Linking, useColorScheme } from "react-native";
import { getCollection } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fill, LANG, LANGUAGES, t } from "@/lib/i18n";
import { brand } from "@/theme/colors";

const count = new Intl.NumberFormat(LANG);

/** "סוג אחד" or "{count} סוגים". */
function plural(forms: { one: string; other: string }, n: number) {
  return fill(n === 1 ? forms.one : forms.other, { count: count.format(n) });
}

/**
 * Screen 9, the collection and the person (wireframe 100:321): the
 * pseudonymous username, the species collected, and the app menu's
 * account items. Signed out, it asks to sign in.
 */
export default function CollectionScreen() {
  const auth = useAuth();
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const signedIn = auth.session !== null;
  const collection = useQuery({
    queryKey: ["collection", auth.session?.user.id],
    queryFn: ({ signal }) => getCollection(signal),
    enabled: signedIn,
  });

  if (!signedIn) {
    return (
      <Host style={{ flex: 1 }}>
        <ContentUnavailableView
          title={t.collection.title}
          systemImage="leaf"
          description={t.verify.signInBody}
          actions={
            <Button
              label={t.nav.signIn}
              onPress={() => router.push("/signin")}
            />
          }
        />
      </Host>
    );
  }

  const data = collection.data;
  return (
    <Host style={{ flex: 1 }}>
      <Form modifiers={[tint(brand[scheme].tint)]}>
        <Section title={t.auth.signedInAs}>
          {/* Usernames are English words; shown as they are. */}
          <Text>{auth.profile?.username ?? ""}</Text>
        </Section>

        <Section
          title={t.collection.title}
          footer={
            data ? (
              <Text>
                {plural(t.collection.streetsCount, data.streets_helped)}
              </Text>
            ) : undefined
          }
        >
          {collection.isPending ? (
            <ProgressView />
          ) : collection.isError ? (
            <Button
              label={t.collection.retry}
              onPress={() => void collection.refetch()}
            />
          ) : data && data.species.length > 0 ? (
            data.species.map((species) => (
              <HStack key={species.species}>
                <Text>{species.species}</Text>
                <Spacer />
                <Text
                  modifiers={[
                    foregroundStyle({
                      type: "hierarchical",
                      style: "secondary",
                    }),
                  ]}
                >
                  {count.format(species.count)}
                </Text>
              </HStack>
            ))
          ) : (
            <Text
              modifiers={[
                foregroundStyle({ type: "hierarchical", style: "secondary" }),
              ]}
            >
              {t.collection.empty}
            </Text>
          )}
        </Section>

        <Section>
          <Button
            label={t.auth.addPasskey}
            systemImage="person.badge.key"
            onPress={() => void auth.registerPasskey().catch(() => {})}
          />
          <Button
            label={`${t.language}: ${LANGUAGES[LANG].name}`}
            systemImage="globe"
            onPress={() => void Linking.openSettings()}
          />
        </Section>

        <Section>
          <Button
            label={t.nav.signOut}
            role="destructive"
            onPress={() => void auth.signOut()}
          />
        </Section>
      </Form>
    </Host>
  );
}
