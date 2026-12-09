// Android lock-screen countdown. Null on iOS and on dev builds made before this module existed, so every call is a no-op there.
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule<{
  start(untilMs: number, expiresMs: number, title: string, body: string): void;
  stop(): void;
}>('ParkTimer');

export const startParkTimer = (until: Date, expires: Date, title: string, body: string) =>
  native?.start(until.getTime(), expires.getTime(), title, body);
export const stopParkTimer = () => native?.stop();
