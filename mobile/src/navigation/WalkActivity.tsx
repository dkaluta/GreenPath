import { HStack, Image, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  font,
  foregroundStyle,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import type { SFSymbol } from "expo-symbols";
import { createLiveActivity } from "expo-widgets";

/*
 * The walk in progress on the Lock Screen and in the Dynamic Island: the
 * next turn, how far to it, and the time left. Started and updated by
 * src/app/navigate.tsx while it guides (useWalkActivity), ended when the
 * walk ends.
 *
 * The layout function runs inside the widget extension, not the app: it
 * may use only its props and the SwiftUI components, so every word comes
 * in the props already in the app's language. The extension does not get
 * the app's language either, so `rtl` orders the banner by hand.
 */

export type WalkActivityProps = {
  /** "פנו ימינה" */
  instruction: string;
  /** "בעוד 90 מ׳", or "" */
  countdown: string;
  /** The SF Symbol of the step. */
  symbol: SFSymbol;
  /** "11 דק׳" */
  time: string;
  /** "870 מ׳ · 48% צל" */
  detail: string;
  /** The short distance for the Dynamic Island: "90 מ׳". */
  distance: string;
  /** Hebrew and Arabic: the turn on the right, the time on the left. */
  rtl: boolean;
};

export const WalkActivity = createLiveActivity<WalkActivityProps>(
  "WalkActivity",
  (props) => {
    "widget";
    const green = "#80af80";
    const turn = (
      <VStack alignment={props.rtl ? "trailing" : "leading"} spacing={2}>
        <Text
          modifiers={[
            font({ textStyle: "subheadline", weight: "semibold" }),
            foregroundStyle({ type: "hierarchical", style: "secondary" }),
          ]}
        >
          {props.countdown}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "title3", weight: "bold" }),
            lineLimit(1),
          ]}
        >
          {props.instruction}
        </Text>
      </VStack>
    );
    const time = (
      <VStack alignment={props.rtl ? "leading" : "trailing"} spacing={2}>
        <Text modifiers={[font({ textStyle: "title3", weight: "bold" })]}>
          {props.time}
        </Text>
        <Text
          modifiers={[
            font({ textStyle: "caption" }),
            foregroundStyle({ type: "hierarchical", style: "secondary" }),
          ]}
        >
          {props.detail}
        </Text>
      </VStack>
    );
    const icon = <Image systemName={props.symbol} size={34} color={green} />;

    return {
      banner: props.rtl ? (
        <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
          {time}
          <Spacer />
          {turn}
          {icon}
        </HStack>
      ) : (
        <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
          {icon}
          {turn}
          <Spacer />
          {time}
        </HStack>
      ),
      compactLeading: (
        <Image systemName={props.symbol} size={16} color={green} />
      ),
      compactTrailing: (
        <Text modifiers={[font({ textStyle: "caption", weight: "semibold" })]}>
          {props.distance}
        </Text>
      ),
      minimal: <Image systemName={props.symbol} size={14} color={green} />,
      expandedLeading: (
        <Image systemName={props.symbol} size={32} color={green} />
      ),
      expandedTrailing: (
        <Text modifiers={[font({ textStyle: "headline", weight: "bold" })]}>
          {props.time}
        </Text>
      ),
      expandedCenter: (
        <Text
          modifiers={[
            font({ textStyle: "headline", weight: "bold" }),
            lineLimit(1),
          ]}
        >
          {props.instruction}
        </Text>
      ),
      expandedBottom: (
        <Text
          modifiers={[
            font({ textStyle: "subheadline" }),
            foregroundStyle({ type: "hierarchical", style: "secondary" }),
          ]}
        >
          {props.countdown
            ? `${props.countdown} · ${props.detail}`
            : props.detail}
        </Text>
      ),
    };
  },
);
