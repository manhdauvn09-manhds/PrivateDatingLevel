// Wizard pages: 1 dynamic route handles all 3 steps. Each step renders its own
// form using the persisted draft (Zustand) so back/forward never wipe data.
"use client";

import { notFound, useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

import { Stepper } from "@/components/shared/stepper";
import { useAuthStore } from "@/stores/auth-store";

import { Step1Basic } from "./_steps/step1-basic";
import { Step2Interests } from "./_steps/step2-interests";
import { Step3Preferences } from "./_steps/step3-preferences";

const STEPS = [
  { id: "1", title: "Cơ bản" },
  { id: "2", title: "Sở thích" },
  { id: "3", title: "Mong muốn" },
];

export default function ProfileSetupPage() {
  const params = useParams<{ step: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  // Already-finished users have no business in the wizard.
  useEffect(() => {
    if (user?.status === "verified") router.replace("/home");
  }, [user, router]);

  const stepNum = Number.parseInt(params.step ?? "1", 10);
  if (!Number.isFinite(stepNum) || stepNum < 1 || stepNum > STEPS.length) {
    notFound();
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 px-4 py-8">
      <Stepper steps={STEPS} currentStep={stepNum - 1} />
      {stepNum === 1 ? <Step1Basic /> : null}
      {stepNum === 2 ? <Step2Interests /> : null}
      {stepNum === 3 ? <Step3Preferences /> : null}
    </main>
  );
}
