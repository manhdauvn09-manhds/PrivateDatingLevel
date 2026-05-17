// SCR-09 — Step 3 Preferences + commit (writes step1+2+3 to backend).
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AGE_BUCKETS,
  LOOKING_FOR_GENDERS,
  step3Schema,
  type Step3Values,
} from "@/lib/profile/schemas";
import { useProfileDraftStore } from "@/stores/profile-draft-store";

const ASCII_LIST_RE = /[,\n]/;

function splitTags(value: string): string[] {
  return value
    .split(ASCII_LIST_RE)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
}

export function Step3Preferences() {
  const router = useRouter();
  const draft = useProfileDraftStore((s) => s.draft);
  const setStep3 = useProfileDraftStore((s) => s.setStep3);
  const reset = useProfileDraftStore((s) => s.reset);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<Step3Values>({
    resolver: zodResolver(step3Schema),
    mode: "onTouched",
    defaultValues: {
      lookingForGender: draft.step3.lookingForGender ?? "any",
      lookingForAgeMin: (draft.step3.lookingForAgeMin ?? "25-30") as Step3Values["lookingForAgeMin"],
      lookingForAgeMax: (draft.step3.lookingForAgeMax ?? "36-40") as Step3Values["lookingForAgeMax"],
      values: draft.step3.values ?? [],
      dealBreakers: draft.step3.dealBreakers ?? [],
    },
  });

  async function commit(values: Step3Values) {
    setStep3(values);
    setSubmitting(true);
    try {
      // 1. Step 1 → /api/profile/me
      // PHASE-21 fix (it-test 2026-05-17): age_bucket was collected by step 1
      // but never made it into this PUT body, so every Gmail signup ended
      // the wizard with users.age_bucket=NULL. Matching-svc then filtered
      // them out of every suggestion list. Send the field through.
      if (draft.step1.nickname && draft.step1.genderIdentity) {
        const r1 = await fetch("/api/profile/me", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname: draft.step1.nickname,
            bio: draft.step1.bio ?? "",
            goal: draft.step1.goal,
            gender_identity: draft.step1.genderIdentity,
            age_bucket: draft.step1.ageBucket,
          }),
        });
        if (!r1.ok) throw new Error("step1_save_failed");
      }

      // 2. Step 2 → /api/profile/interests
      if (draft.step2.interestIds && draft.step2.interestIds.length >= 3) {
        const r2 = await fetch("/api/profile/interests", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interest_ids: draft.step2.interestIds }),
        });
        if (!r2.ok) throw new Error("step2_save_failed");
      }

      // 3. Step 3 → /api/profile/preferences
      const r3 = await fetch("/api/profile/preferences", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          looking_for_gender: values.lookingForGender,
          looking_for_age_min: values.lookingForAgeMin,
          looking_for_age_max: values.lookingForAgeMax,
          values: values.values,
          deal_breakers: values.dealBreakers,
        }),
      });
      if (!r3.ok) throw new Error("step3_save_failed");

      reset();
      router.replace("/home");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "save_failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void form.handleSubmit(commit)(e).catch(() => toast.error("Validation failed"))}
      className="space-y-5"
    >
      <div className="space-y-2">
        <Label htmlFor="lookingFor">Tìm kiếm</Label>
        <Controller
          control={form.control}
          name="lookingForGender"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="lookingFor">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOOKING_FOR_GENDERS.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="ageMin">Tuổi tối thiểu</Label>
          <Controller
            control={form.control}
            name="lookingForAgeMin"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="ageMin">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AGE_BUCKETS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ageMax">Tuổi tối đa</Label>
          <Controller
            control={form.control}
            name="lookingForAgeMax"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="ageMax">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AGE_BUCKETS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="values">Giá trị quan trọng (cách nhau bởi dấu phẩy)</Label>
        <Input
          id="values"
          defaultValue={(draft.step3.values ?? []).join(", ")}
          onBlur={(e) => form.setValue("values", splitTags(e.target.value))}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="db">Điều không chấp nhận (cách nhau bởi dấu phẩy)</Label>
        <Input
          id="db"
          defaultValue={(draft.step3.dealBreakers ?? []).join(", ")}
          onBlur={(e) => form.setValue("dealBreakers", splitTags(e.target.value))}
        />
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.push("/profile/setup/2")}
          className="flex-1"
          disabled={submitting}
        >
          Quay lại
        </Button>
        <Button type="submit" className="flex-1" disabled={submitting} aria-busy={submitting}>
          Hoàn tất
        </Button>
      </div>
    </form>
  );
}
