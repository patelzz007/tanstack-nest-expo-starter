---
name: expo-architecture
description: Expo and React Native boundaries
user-invocable: false
---

# Expo Architecture

## Rules
- Screens and components are presentation; device APIs and local persistence are adapters.
- Keep server-authoritative business invariants on the backend.
- Isolate API transport, secure storage, notifications, camera, filesystem and native capabilities behind small adapters when replacement/testing matters.
- Do not store secrets or long-lived credentials in ordinary AsyncStorage; follow the security rule for credential storage.
- Handle offline, retry, cancellation, app background/foreground and interrupted mutations explicitly.
- Treat deep links and push payloads as untrusted input.
- Verify on simulator/device for native behavior; browser mocks are not device evidence.
- Keep React Native UI packages separate from web React and Solid UI packages.

## Red Flags & Anti-Patterns
- Treating client state as authoritative authorization.
- Calling native APIs directly throughout domain logic.
- Claiming device verification from unit tests alone.
- Unbounded background tasks or listeners without cleanup.

