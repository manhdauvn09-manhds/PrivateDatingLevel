// SCR-07 — Step 1 Basic. Captures nickname/gender/age/goal/bio.
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/hooks/use-profile";
import {
  AGE_BUCKETS,
  GENDER_OPTIONS,
  GOALS,
  step1Schema,
  type Step1Values,
} from "@/lib/profile/schemas";
import { useProfileDraftStore } from "@/stores/profile-draft-store";

export function Step1Basic() {
  const router = useRouter();
  const draft = useProfileDraftStore((s) => s.draft.step1);
  const setStep1 = useProfileDraftStore((s) => s.setStep1);
  const { data: profile } = useProfile();

  const genderLocked = profile?.user.gender_locked ?? false;
  const lockedGender = profile?.user.gender_identity;

  const form = useForm<Step1Values>({
    resolver: zodResolver(step1Schema),
    mode: "onTouched",
    defaultValues: {
      nickname: draft.nickname ?? profile?.user.nickname ?? "",
      genderIdentity: (draft.genderIdentity ?? lockedGender ?? "prefer_not_say") as Step1Values["genderIdentity"],
      ageBucket: (draft.ageBucket ?? profile?.user.age_bucket ?? "25-30") as Step1Values["ageBucket"],
      goal: (draft.goal ?? profile?.user.goal ?? "serious") as Step1Values["goal"],
      bio: draft.bio ?? profile?.user.bio ?? "",
    },
  });

  // Re-sync defaults once the profile arrives async.
  useEffect(() => {
    if (genderLocked && lockedGender) {
      form.setValue("genderIdentity", lockedGender as Step1Values["genderIdentity"]);
    }
  }, [genderLocked, lockedGender, form]);

  function onSubmit(values: Step1Values) {
    setStep1(values);
    router.push("/profile/setup/2");
  }

  return (
    <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e).catch(() => toast.error("Validation failed"))} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="nickname">Biệt danh</Label>
        <Input id="nickname" {...form.register("nickname")} aria-invalid={!!form.formState.errors.nickname} />
        {form.formState.errors.nickname ? (
          <p className="text-xs text-destructive">{form.formState.errors.nickname.message}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="gender">Giới tính</Label>
        <Controller
          control={form.control}
          name="genderIdentity"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} disabled={genderLocked}>
              <SelectTrigger id="gender">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GENDER_OPTIONS.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {genderLocked ? (
          <p className="text-xs text-muted-foreground">Khoá theo dữ liệu HR — không thể đổi.</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="age">Nhóm tuổi</Label>
          <Controller
            control={form.control}
            name="ageBucket"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="age">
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
          <Label htmlFor="goal">Mục đích</Label>
          <Controller
            control={form.control}
            name="goal"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="goal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOALS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">Giới thiệu (tuỳ chọn)</Label>
        <Textarea id="bio" rows={4} {...form.register("bio")} />
        {form.formState.errors.bio ? (
          <p className="text-xs text-destructive">{form.formState.errors.bio.message}</p>
        ) : null}
      </div>

      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        Tiếp tục
      </Button>
    </form>
  );
}
