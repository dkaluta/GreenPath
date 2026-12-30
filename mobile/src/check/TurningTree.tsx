import type { TreeMesh } from "@client/features/collection/turningTree";
import { requireNativeView } from "expo";
import type { ColorValue, ViewProps } from "react-native";

/*
 * A stage of growth's 3D tree turning on its trunk, as the web's GrowingTree:
 * one colour, a soil grain on it, and nothing behind it. React Native has
 * nothing to draw it with, so it is a small view of our own
 * (mobile/modules/turning-tree): Metal on the iPhone, a Canvas on Android.
 */
export const TurningTree = requireNativeView<
  ViewProps & {
    mesh: TreeMesh;
    color: ColorValue;
    /** Reduce Motion: it stands still. */
    still?: boolean;
  }
>("TurningTree");
