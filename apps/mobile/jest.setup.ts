// Runs before every test file. Only boundaries are replaced, the native modules with no JavaScript implementation under
// Jest: Uniwind (compiled by Metro) renders unstyled, the file and photo pickers are fakes a test can fill, and
// Reanimated's worklet runtime runs on the JS thread.

import "@testing-library/react-native/matchers";
import { cleanup } from "@testing-library/react-native";
import type * as KeyboardController from "react-native-keyboard-controller";
import type * as Worklets from "react-native-worklets";

// `mock…` names are the only outer variables a hoisted jest.mock factory may use.
import * as mockUniwind from "../../packages/ui-native/test/uniwind-mock";
import * as mockDocumentPicker from "./test/expo-document-picker-fake";
import * as mockImagePicker from "./test/expo-image-picker-fake";

jest.mock("uniwind", () => mockUniwind);
jest.mock("expo-document-picker", () => mockDocumentPicker);
jest.mock("expo-image-picker", () => mockImagePicker);
jest.mock("react-native-keyboard-controller", () =>
  jest.requireActual<typeof KeyboardController>("react-native-keyboard-controller/jest"),
);
jest.mock("react-native-worklets", () => jest.requireActual<typeof Worklets>("react-native-worklets/src/mock"));

beforeEach(() => {
  mockDocumentPicker.reset();
  mockImagePicker.reset();
});

afterEach(async () => {
  await cleanup();
});
