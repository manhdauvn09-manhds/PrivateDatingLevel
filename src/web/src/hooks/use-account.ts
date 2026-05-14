// PHASE-17a — Account & Privacy hooks (SCR-40).
// Covers: change nickname (30-day cooldown), deactivate, hard-delete with 30-day grace.
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";

// ---------- Types ----------

export interface VacationStatus {
  vacation_mode: boolean;
  vacation_started_at?: string;
}

export interface NicknameChangeRequest {
  nickname: string;
}

export interface NicknameChangeResponse {
  status: "ok";
  next_change_allowed_at: string;
}

export interface DeactivateResponse {
  status: "ok";
  reactivate_until: string;
}

export interface DeleteResponse {
  status: "ok";
  scheduled_deletion_at: string;
}

export interface PrivacySettings {
  profile_visible: boolean;
  show_online_status: boolean;
  dm_requests_open: boolean;
}

export interface NotificationPrefs {
  messages_enabled: boolean;
  requests_enabled: boolean;
  votes_enabled: boolean;
  system_enabled: boolean;
  reverify_enabled: boolean;
}

// ---------- Helpers ----------

async function unwrap<T>(p: Promise<unknown>): Promise<T> {
  try {
    return (await p) as T;
  } catch (err) {
    if (err instanceof HTTPError) {
      const body = await err.response
        .json()
        .catch(() => ({}) as { error?: string; message?: string });
      throw new Error(body?.message ?? body?.error ?? `HTTP ${err.response.status}`);
    }
    throw err;
  }
}

// ---------- Vacation mode (SCR-39) ----------

export function useVacation() {
  return useQuery({
    queryKey: ["account", "vacation"],
    queryFn: () => unwrap<VacationStatus>(ky.get("/api/users/me/vacation").json()),
    staleTime: 60_000,
  });
}

export function useSetVacation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enable: boolean) =>
      unwrap<VacationStatus>(
        ky.put("/api/users/me/vacation", { json: { vacation_mode: enable } }).json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["account", "vacation"] });
    },
  });
}

// ---------- Account management (SCR-40) ----------

export function useChangeNickname() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: NicknameChangeRequest) =>
      unwrap<NicknameChangeResponse>(
        ky.put("/api/account/nickname", { json: req }).json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useDeactivateAccount() {
  return useMutation({
    mutationFn: () => unwrap<DeactivateResponse>(ky.post("/api/account/deactivate").json()),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (confirmation: string) =>
      unwrap<DeleteResponse>(
        ky.post("/api/account/delete", { json: { confirmation } }).json(),
      ),
  });
}

// ---------- Privacy (SCR-34 from screens — privacy.page) ----------

export function usePrivacySettings() {
  return useQuery({
    queryKey: ["settings", "privacy"],
    queryFn: () =>
      unwrap<PrivacySettings>(ky.get("/api/settings/privacy").json()),
    staleTime: 60_000,
  });
}

export function useUpdatePrivacy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: PrivacySettings) =>
      unwrap<PrivacySettings>(
        ky.put("/api/settings/privacy", { json: settings }).json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings", "privacy"] });
    },
  });
}

// ---------- Notification preferences (SCR-37) ----------

export function useNotificationPrefs() {
  return useQuery({
    queryKey: ["settings", "notifications"],
    queryFn: () =>
      unwrap<NotificationPrefs>(ky.get("/api/settings/notifications").json()),
    staleTime: 60_000,
  });
}

export function useUpdateNotificationPrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (prefs: NotificationPrefs) =>
      unwrap<NotificationPrefs>(
        ky.put("/api/settings/notifications", { json: prefs }).json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings", "notifications"] });
    },
  });
}
