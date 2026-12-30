import { expect, test } from "vitest";
import {
  forgetWalkStart,
  keepWalkChoices,
  readWalkChoices,
} from "./walkChoices";

test("the walk box keeps what was chosen, and a new walk only its length", () => {
  const { values } = readWalkChoices();
  const start = { lat: 32.07, lng: 34.81, name: "כורש" };
  keepWalkChoices({ values: { ...values, minutes: 45 }, start });
  keepWalkChoices({ stepFree: true });
  expect(readWalkChoices()).toMatchObject({ stepFree: true, start });
  forgetWalkStart();
  expect(readWalkChoices().start).toBeNull();
  expect(readWalkChoices().values.minutes).toBe(45);
  expect(readWalkChoices().stepFree).toBe(true);
});
