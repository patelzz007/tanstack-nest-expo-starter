// Runs before every test file. Only boundaries are replaced, the native modules with no JavaScript implementation under
// Jest: Uniwind (compiled by Metro) renders unstyled, the file and photo pickers are fakes a test can fill, the network,
// the storage and the connection are those of a fake phone, the keychain is a map, the fingerprint sensor answers as a
// test says, IDs come from Node, and Reanimated's worklet runtime runs on the JS thread. The auth runtime gets the tests'
// fake gateway in place of the app's unconnected one, so that a test can sign in; a test of the unconnected gateway
// itself calls `jest.unmock` on it.

import { randomUUID as mockRandomUUID } from "node:crypto";

import "@testing-library/react-native/matchers";
import { cleanup } from "@testing-library/react-native";
import type * as KeyboardController from "react-native-keyboard-controller";
import type * as Worklets from "react-native-worklets";

// `mock…` names are the only outer variables a hoisted jest.mock factory may use.
import * as mockUniwind from "../../packages/ui-native/test/uniwind-mock";
import type * as AuthRuntime from "./src/features/auth/infrastructure/auth-runtime";
import type * as FakeGateway from "./test/auth/fake-gateway";
import * as mockDocumentPicker from "./test/expo-document-picker-fake";
import * as mockImagePicker from "./test/expo-image-picker-fake";
import * as mockLocalAuthentication from "./test/expo-local-authentication-fake";
import * as mockSecureStore from "./test/expo-secure-store-fake";
import * as mockPhone from "./test/fake-phone";

process.env.EXPO_PUBLIC_API_URL = "https://api.test";

jest.mock("uniwind", () => mockUniwind);
jest.mock("expo-document-picker", () => mockDocumentPicker);
jest.mock("expo-image-picker", () => mockImagePicker);
jest.mock("expo-secure-store", () => mockSecureStore);
jest.mock("expo-local-authentication", () => mockLocalAuthentication);
jest.mock("expo-crypto", () => ({ randomUUID: mockRandomUUID }));
jest.mock("expo/fetch", () => mockPhone.network);
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: mockPhone.asyncStorage }));
jest.mock("@react-native-community/netinfo", () => mockPhone.netInfo);
jest.mock("react-native-keyboard-controller", () =>
  jest.requireActual<typeof KeyboardController>("react-native-keyboard-controller/jest"),
);
jest.mock("react-native-worklets", () => jest.requireActual<typeof Worklets>("react-native-worklets/src/mock"));
jest.mock("./src/features/auth/infrastructure/auth-runtime", () => {
  const actual = jest.requireActual<typeof AuthRuntime>("./src/features/auth/infrastructure/auth-runtime");
  const { fakeAuthGateway, SCREEN_LATENCY_MS } = jest.requireActual<typeof FakeGateway>("./test/auth/fake-gateway");
  return {
    ...actual,
    createAuthRuntime: (options?: AuthRuntime.AuthRuntimeOptions) =>
      actual.createAuthRuntime({ gateway: fakeAuthGateway(SCREEN_LATENCY_MS), ...options }),
  };
});

beforeEach(() => {
  mockDocumentPicker.reset();
  mockImagePicker.reset();
  mockSecureStore.reset();
  mockLocalAuthentication.reset();
  mockPhone.reset();
});

afterEach(async () => {
  await cleanup();
});
