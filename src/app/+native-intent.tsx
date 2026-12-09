// The sign-in email link (thesi://#access_token=... or #error=...) is not a route: don't navigate on it.
// useAuthLink in the root layout picks the URL up from expo-linking and signs in.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return /[#&](access_token|error)=/.test(path) ? null : path;
}
