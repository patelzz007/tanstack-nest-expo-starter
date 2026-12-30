/// <reference types="expo/types" />

declare namespace NodeJS {
  interface ProcessEnv {
    /** Where the API is. See .env.example. */
    EXPO_PUBLIC_API_URL?: string;
  }
}
