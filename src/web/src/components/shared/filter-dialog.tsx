// SCR-13 — Filter dialog (uses existing Dialog as we don't have Sheet/Drawer).
"use client";

import { Filter, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AGE_BUCKETS, LOOKING_FOR_GENDERS } from "@/lib/profile/schemas";
import {
  type AgeBucket,
  type DiscoveryFilter,
  type LookingForGender,
  useDiscoveryFilterStore,
} from "@/stores/discovery-filter-store";

export function FilterDialog() {
  const filter = useDiscoveryFilterStore((s) => s.filter);
  const setFilter = useDiscoveryFilterStore((s) => s.setFilter);
  const clear = useDiscoveryFilterStore((s) => s.clear);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DiscoveryFilter>(filter);

  // Sync draft when the dialog opens.
  useEffect(() => {
    if (open) setDraft(filter);
  }, [open, filter]);

  const activeCount =
    (filter.gender ? 1 : 0) + (filter.ageMin ? 1 : 0) + (filter.ageMax ? 1 : 0);

  function apply() {
    setFilter(draft);
    setOpen(false);
  }

  function reset() {
    clear();
    setDraft({});
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Filter className="mr-2 h-4 w-4" aria-hidden />
          Bộ lọc{activeCount > 0 ? ` (${activeCount})` : ""}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bộ lọc gợi ý</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Giới tính tìm kiếm</Label>
            <Select
              value={draft.gender ?? ""}
              onValueChange={(v) =>
                setDraft({ ...draft, gender: (v || undefined) as LookingForGender | undefined })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Tất cả" />
              </SelectTrigger>
              <SelectContent>
                {LOOKING_FOR_GENDERS.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Tuổi tối thiểu</Label>
              <Select
                value={draft.ageMin ?? ""}
                onValueChange={(v) =>
                  setDraft({ ...draft, ageMin: (v || undefined) as AgeBucket | undefined })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {AGE_BUCKETS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tuổi tối đa</Label>
              <Select
                value={draft.ageMax ?? ""}
                onValueChange={(v) =>
                  setDraft({ ...draft, ageMax: (v || undefined) as AgeBucket | undefined })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  {AGE_BUCKETS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={reset}>
            <X className="mr-2 h-4 w-4" aria-hidden />
            Xoá
          </Button>
          <Button onClick={apply}>Áp dụng</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
