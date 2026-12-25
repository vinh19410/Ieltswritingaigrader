import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { Alert, AlertDescription } from "../src/app/components/ui/alert.tsx";
import { Badge } from "../src/app/components/ui/badge.tsx";
import { Button } from "../src/app/components/ui/button.tsx";
import { Checkbox } from "../src/app/components/ui/checkbox.tsx";
import { Dialog, DialogCloseButton, usesDefaultGap } from "../src/app/components/ui/dialog.tsx";
import { Input } from "../src/app/components/ui/input.tsx";
import { Progress } from "../src/app/components/ui/progress.tsx";
import { SidebarProvider, SidebarTrigger } from "../src/app/components/ui/sidebar.tsx";
import { Switch } from "../src/app/components/ui/switch.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../src/app/components/ui/tabs.tsx";
import { Textarea } from "../src/app/components/ui/textarea.tsx";
import { createTestI18n } from "./render-under-root.tsx";

(globalThis as { React?: typeof React }).React = React;

/** Class list of the first element with the given data-slot. */
function classesOf(html: string, slot: string): string[] {
  const tag = html.match(new RegExp(`<[a-z]+[^>]*data-slot="${slot}"[^>]*>`))?.[0];
  assert.ok(tag, `no element with data-slot="${slot}"`);
  return (tag.match(/class="([^"]*)"/)?.[1] ?? "").replaceAll("&amp;", "&").split(" ");
}

function assertHas(classes: string[], expected: string[]) {
  for (const name of expected) assert.ok(classes.includes(name), `missing ${name}`);
}

describe("button", () => {
  it("renders the soft variants with their paired text colour", () => {
    assertHas(classesOf(renderToStaticMarkup(<Button variant="soft">a</Button>), "button"), [
      "bg-brand-soft",
      "text-brand-soft-foreground",
      "hover:border-brand-soft-border",
    ]);
    assertHas(
      classesOf(renderToStaticMarkup(<Button variant="destructive-soft">a</Button>), "button"),
      ["bg-danger-soft", "text-danger-soft-foreground", "hover:border-danger-soft-border"],
    );
  });

  it("keeps every older variant and size usable", () => {
    for (const variant of ["default", "destructive", "outline", "secondary", "ghost", "link"] as const) {
      for (const size of ["default", "sm", "lg", "icon"] as const) {
        const html = renderToStaticMarkup(<Button variant={variant} size={size}>a</Button>);
        assert.ok(classesOf(html, "button").length > 10, `${variant}/${size}`);
      }
    }
  });

  it("grows the tap target only for touch pointers", () => {
    const classes = classesOf(renderToStaticMarkup(<Button size="sm">a</Button>), "button");
    assertHas(classes, ["h-8", "pointer-coarse:after:min-h-11", "pointer-coarse:after:min-w-11"]);
    assert.ok(!classes.includes("min-h-11"));
  });

  it("lets a caller's position win over the one the tap target needs", () => {
    const classes = classesOf(renderToStaticMarkup(<Button className="fixed">a</Button>), "button");
    assert.ok(classes.includes("fixed"));
    assert.ok(!classes.includes("relative"));
  });
});

describe("focus outline", () => {
  const cases: [string, React.ReactElement][] = [
    ["button", <Button>a</Button>],
    ["input", <Input />],
    ["textarea", <Textarea />],
    ["checkbox", <Checkbox />],
    ["switch", <Switch />],
    ["tabs-trigger", <Tabs value="a"><TabsList><TabsTrigger value="a">a</TabsTrigger></TabsList></Tabs>],
  ];
  for (const [slot, element] of cases) {
    it(`is a solid 2px line on ${slot}`, () => {
      const classes = classesOf(renderToStaticMarkup(element), slot);
      assertHas(classes, ["focus-visible:outline-2", "focus-visible:outline-offset-2", "focus-visible:outline-ring"]);
      // Tailwind's outline-none also zeroes the style that outline-2 relies on.
      assert.ok(!classes.includes("outline-none") && !classes.includes("outline-hidden"));
    });
  }
});

describe("fields", () => {
  it("are 40px high with 16px text on phones and a visible error border", () => {
    const classes = classesOf(renderToStaticMarkup(<Input aria-invalid />), "input");
    assertHas(classes, ["h-10", "text-base", "md:text-sm", "border-input", "aria-invalid:border-destructive"]);
  });
});

describe("badge", () => {
  it("has a tone for each status and each criterion", () => {
    const expected = {
      brand: "bg-brand-soft",
      success: "bg-success-soft",
      warning: "bg-warning-soft",
      danger: "bg-danger-soft",
      tr: "bg-criterion-tr-soft",
      cc: "bg-criterion-cc-soft",
      lr: "bg-criterion-lr-soft",
      gra: "bg-criterion-gra-soft",
    } as const;
    for (const [variant, background] of Object.entries(expected)) {
      const html = renderToStaticMarkup(<Badge variant={variant as keyof typeof expected}>a</Badge>);
      assertHas(classesOf(html, "badge"), [background, background.replace("bg-", "text-").replace("-soft", variant.length <= 3 ? "-foreground" : "-soft-foreground")]);
    }
  });
});

describe("alert", () => {
  const roleOf = (element: React.ReactElement) =>
    renderToStaticMarkup(element).match(/role="([^"]*)"/)?.[1];

  it("interrupts screen readers only for errors", () => {
    assert.equal(roleOf(<Alert>a</Alert>), "status");
    assert.equal(roleOf(<Alert variant="info">a</Alert>), "status");
    assert.equal(roleOf(<Alert variant="success">a</Alert>), "status");
    assert.equal(roleOf(<Alert variant="warning">a</Alert>), "status");
    assert.equal(roleOf(<Alert variant="destructive">a</Alert>), "alert");
  });

  it("lets a caller choose the role", () => {
    assert.equal(roleOf(<Alert role="alert"><AlertDescription>a</AlertDescription></Alert>), "alert");
  });
});

describe("tabs", () => {
  it("scrolls sideways instead of wrapping and hides inactive panes", () => {
    const html = renderToStaticMarkup(
      <Tabs value="a">
        <TabsList><TabsTrigger value="a">a</TabsTrigger></TabsList>
        <TabsContent value="b" forceMount>b</TabsContent>
      </Tabs>,
    );
    assertHas(classesOf(html, "tabs-list"), ["overflow-x-auto", "max-w-full"]);
    assertHas(classesOf(html, "tabs-trigger"), ["whitespace-nowrap", "min-h-9"]);
    assertHas(classesOf(html, "tabs-content"), ["data-[state=inactive]:hidden"]);
  });
});

describe("progress", () => {
  it("exposes its value to assistive technology", () => {
    assert.match(renderToStaticMarkup(<Progress value={40} />), /aria-valuenow="40"/);
  });
});

describe("dialog close button", () => {
  const closeButton = (
    <Dialog open>
      <DialogCloseButton pinned />
    </Dialog>
  );

  for (const [lng, label] of [["vi", "Đóng"], ["en", "Close"]] as const) {
    it(`is named "${label}" in ${lng}`, async () => {
      const instance = await createTestI18n(lng);
      const html = renderToStaticMarkup(<I18nextProvider i18n={instance}>{closeButton}</I18nextProvider>);
      assert.match(html, new RegExp(`<span class="sr-only">${label}</span>`));
    });
  }

  it("still has a readable name when translations are missing", async () => {
    const instance = await createTestI18n("vi");
    instance.removeResourceBundle("vi", "shell");
    const html = renderToStaticMarkup(<I18nextProvider i18n={instance}>{closeButton}</I18nextProvider>);
    assert.match(html, /<span class="sr-only">Đóng<\/span>/);
  });

  it("stays in view while the panel scrolls, unless the caller sets its own layout", () => {
    assertHas(classesOf(renderToStaticMarkup(closeButton), "dialog-close-anchor"), ["sticky", "order-first", "-mb-4"]);
    const plain = renderToStaticMarkup(<Dialog open><DialogCloseButton pinned={false} /></Dialog>);
    assertHas(classesOf(plain, "dialog-close-anchor"), ["absolute"]);
    assert.equal(usesDefaultGap("flex flex-col gap-4 p-5.5"), true);
    assert.equal(usesDefaultGap("flex flex-col gap-0 p-0"), false);
  });
});

describe("sidebar", () => {
  it("names its toggle in the current language and keeps the agreed width", async () => {
    const instance = await createTestI18n("en");
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={instance}>
        <SidebarProvider><SidebarTrigger /></SidebarProvider>
      </I18nextProvider>,
    );
    assert.match(html, /<span class="sr-only">Toggle menu<\/span>/);
    assert.match(html, /--sidebar-width:15\.5rem/);
  });
});
