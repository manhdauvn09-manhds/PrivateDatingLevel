// SCR-31 / SCR-34 — Partnership hooks for Level 5 flow.
// BFF returns properly typed envelopes; do NOT use `any` casts in components.
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";

// ---------- Types (mirror BFF route response shape) ----------

export type PartnershipStatus =
  | "active"
  | "dissolved"
  | "partner_unavailable"
  | "none";

export interface PartnershipData {
  partnered: boolean;
  status: PartnershipStatus;
  /** Partner nickname (PII-safe — never email/real name). */
  partner_nickname?: string;
  partner_avatar_url?: string;
  /** Active partnership room id (cross-link from /partnership page). */
  room_id?: string;
  /** ISO timestamp partnership started. */
  since?: string;
  /** When dissolved or partner_unavailable — neutral reason code. */
  reason?: "dissolved_by_user" | "partner_deactivated" | "system";
}

export interface PartnershipEnvelope {
  status: "ok" | "error";
  data: PartnershipData;
}

export interface DissolveResponse {
  status: "ok";
  dissolved_at: string;
}

export interface ScheduleDateRequest {
  venue_type: "cafe" | "restaurant" | "walk" | "online_call";
  /** ISO datetime of the proposed slot. */
  scheduled_at: string;
  notes?: string;
}

export interface ScheduleDateResponse {
  status: "ok";
  proposal_id: string;
  awaiting_partner: boolean;
}

export interface CommitResponse {
  status: "ok";
  /** True when both parties have committed and partnership was created. */
  partnership_created: boolean;
  /** Friend rooms auto-closed because of partnership creation (server-side). */
  rooms_closed?: string[];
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

// ---------- Per-room partnership (used inside chat) ----------

export function usePartnership(roomId: string) {
  return useQuery({
    queryKey: ["partnership", "room", roomId],
    queryFn: () =>
      unwrap<PartnershipEnvelope>(
        ky.get(`/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/partnership`).json(),
      ),
    enabled: Boolean(roomId),
    staleTime: 30_000,
  });
}

export function useDissolvePartnership(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap<DissolveResponse>(
        ky.post(`/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/dissolve`).json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["partnership"] });
      void qc.invalidateQueries({ queryKey: ["rooms", "friend-rooms"] });
    },
  });
}

// ---------- SCR-32 Schedule Date ----------

export function useScheduleDate(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ScheduleDateRequest) =>
      unwrap<ScheduleDateResponse>(
        ky
          .post(`/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/schedule-date`, {
            json: req,
          })
          .json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["partnership", "room", roomId] });
    },
  });
}

// ---------- SCR-33 Commit Request ----------

export function useCommitRequest(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap<CommitResponse>(
        ky.post(`/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/commit`).json(),
      ),
    onSuccess: (res) => {
      // Both parties committed → partnership created; invalidate everything room-related
      // so /rooms list reflects auto-closed rooms server-side.
      if (res.partnership_created) {
        void qc.invalidateQueries({ queryKey: ["rooms"] });
      }
      void qc.invalidateQueries({ queryKey: ["partnership"] });
    },
  });
}

// ---------- SCR-34 My Partnership (cross-room view, /partnership page) ----------

export function useMyPartnership() {
  return useQuery({
    queryKey: ["partnership", "me"],
    queryFn: () =>
      unwrap<PartnershipEnvelope>(ky.get(`/api/partnership/me`).json()),
    staleTime: 30_000,
  });
}
