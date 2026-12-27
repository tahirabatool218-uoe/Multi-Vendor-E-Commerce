import { useCallback, useEffect, useState } from "react";
import { fetchProfile } from "../services/userService";
import { getErrorMessage, isCancelledRequest } from "../utils/errors";
import type { Profile } from "../types";

type ProfileState = { profile: Profile | null; status: "loading" | "success" | "error"; error: string };

/** Loads the signed-in customer's profile and saved addresses. */
export default function useProfile() {
  const [state, setState] = useState<ProfileState>({ profile: null, status: "loading", error: "" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchProfile({ signal: controller.signal })
      .then((profile) => setState({ profile, status: "success", error: "" }))
      .catch((error: unknown) => {
        if (isCancelledRequest(error)) return;
        setState({ profile: null, status: "error", error: getErrorMessage(error, "Unable to load your account.") });
      });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading", error: "" }));
    setAttempt((n) => n + 1);
  }, []);

  const setProfile = useCallback((profile: Profile) => setState({ profile, status: "success", error: "" }), []);

  return { ...state, reload, setProfile };
}
