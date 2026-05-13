"use client";

import { Settings, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingPage } from "@/components/shared/loading-page";
import { PageHeader } from "@/components/shared/page-header";
import { PrivateAvatar } from "@/components/shared/private-avatar";
import { Stepper } from "@/components/shared/stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export default function PlaygroundPage() {
  const t = useTranslations("playground");
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button size="sm" variant="outline">
            <Settings /> Settings
          </Button>
        }
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase text-muted-foreground">Buttons</h2>
        <div className="flex flex-wrap gap-2">
          <Button>Default</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button variant="link">Link</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">
            <Sparkles /> Small
          </Button>
        </div>
      </section>

      <Separator />

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Card</CardTitle>
            <CardDescription>Container primitive with header/content/footer.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <PrivateAvatar nickname="Anonymous" />
            <div>
              <p className="text-sm font-medium">Anonymous_42</p>
              <p className="text-xs text-muted-foreground">Lvl 1 · pseudo-only</p>
            </div>
            <Badge className="ml-auto">verified</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Form atoms</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="pg-input">Input</Label>
              <Input id="pg-input" placeholder="Type here…" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pg-textarea">Textarea</Label>
              <Textarea id="pg-textarea" placeholder="Hello" />
            </div>
            <div className="flex items-center gap-3">
              <Checkbox id="pg-cb" />
              <Label htmlFor="pg-cb">Checkbox</Label>
              <Switch id="pg-sw" />
              <Label htmlFor="pg-sw">Switch</Label>
            </div>
            <RadioGroup defaultValue="a">
              <div className="flex items-center gap-2">
                <RadioGroupItem id="ra" value="a" />
                <Label htmlFor="ra">A</Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem id="rb" value="b" />
                <Label htmlFor="rb">B</Label>
              </div>
            </RadioGroup>
            <Select>
              <SelectTrigger>
                <SelectValue placeholder="Pick one" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="apple">Apple</SelectItem>
                <SelectItem value="banana">Banana</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      </section>

      <Separator />

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Tabs</h2>
          <Tabs defaultValue="overview">
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="activity">Activity</TabsTrigger>
            </TabsList>
            <TabsContent value="overview" className="text-sm">
              Overview content
            </TabsContent>
            <TabsContent value="activity" className="text-sm">
              Activity content
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Stepper</h2>
          <Stepper
            currentStep={1}
            steps={[
              { id: "1", title: "Account" },
              { id: "2", title: "Profile", description: "Step in progress" },
              { id: "3", title: "Done" },
            ]}
          />
        </div>
      </section>

      <Separator />

      <section className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Feedback</h2>
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-6 w-1/2" />
          <Spinner />
          <LoadingPage label="Demo loading state" className="min-h-[120px]" />
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Overlays</h2>
          <Button onClick={() => setConfirmOpen(true)} variant="destructive">
            Open confirm dialog
          </Button>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete this item?"
            description="This action cannot be undone."
            variant="destructive"
            confirmLabel="Delete"
            onConfirm={() => setConfirmOpen(false)}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                Open menu
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Profile</DropdownMenuItem>
              <DropdownMenuItem>Settings</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="sm">
                Hover me
              </Button>
            </TooltipTrigger>
            <TooltipContent>Tooltip works</TooltipContent>
          </Tooltip>
        </div>
      </section>

      <EmptyState
        title="Nothing here yet"
        description="Try sending your first friend request from the Matches tab."
        action={<Button size="sm">Discover</Button>}
      />
    </div>
  );
}
