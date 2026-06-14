import { BeEvent } from "@itwin/core-bentley";

type ElectronRendererAuthorizationLike = {
  onAccessTokenChanged: BeEvent<(token: unknown) => void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  signInSilent: () => Promise<void>;
  getAccessToken: () => Promise<unknown>;
};

export const isElectronRendererAuth = (client: unknown): client is ElectronRendererAuthorizationLike => {
  const c = client as Record<string, unknown> | undefined;
  return c?.onAccessTokenChanged instanceof BeEvent &&
    typeof c?.signIn === "function" &&
    typeof c?.signOut === "function" &&
    typeof c?.signInSilent === "function" &&
    typeof c?.getAccessToken === "function";
};