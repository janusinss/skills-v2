---
name: "ui-styling"
description: "Build accessible shadcn/ui (Radix + Tailwind) dialogs and forms. Use for UI component styling."
license: "MIT"
metadata:
  author: "claudekit"
  version: "1.0.0"
  upstream-argument-hint: "[component or layout]"
---

# UI Styling

shadcn/ui supplies behavior and accessibility. The look comes from the project: map `DESIGN.md` tokens onto the shadcn variables before adding components, so nothing ships with the stock theme.

## Workflow

1. Check `components.json`, the Tailwind version, and the components already installed. Extend what exists.
2. Install only what the screen needs:
   ```bash
   npx shadcn@latest init
   npx shadcn@latest add button dialog form
   ```
3. Set color, radius, and font variables from `DESIGN.md`. Change component source when a variant is structural; use `className` for one-off layout.
4. Compose the layout around the task. Tables, lists, and open sections often beat a card; three equal cards in a row is the stock look to avoid.
5. Cover the states in [UI_Always](../../rules/UI_Always.md), and check keyboard and focus behavior in a browser.

## Form with validation

```tsx
"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const schema = z.object({ email: z.string().email("Enter an email address, like name@company.com") });
type Values = z.infer<typeof schema>;

export function InviteForm({ onInvite }: { onInvite: (values: Values) => Promise<void> }) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  const { isSubmitting } = form.formState;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onInvite)} className="space-y-6">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Work email</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" className="text-base" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send invite"}</Button>
      </form>
    </Form>
  );
}
```

## References

Load the one you need:

| Need | File |
|---|---|
| Component APIs and composition | [shadcn-components.md](references/shadcn-components.md) |
| Variables, dark mode, variants | [shadcn-theming.md](references/shadcn-theming.md) |
| Keyboard, focus, ARIA | [shadcn-accessibility.md](references/shadcn-accessibility.md) |
| Utility classes | [tailwind-utilities.md](references/tailwind-utilities.md) |
| Breakpoints and container queries | [tailwind-responsive.md](references/tailwind-responsive.md) |
| `@theme`, custom utilities, layers | [tailwind-customization.md](references/tailwind-customization.md) |
| Posters and canvas compositions | [canvas-design-system.md](references/canvas-design-system.md) |

Current docs: https://ui.shadcn.com/llms.txt and https://tailwindcss.com/docs.

## Scripts

Paths are relative to this skill's folder; run them with the project root as the working directory.

- `python scripts/shadcn_add.py button card dialog`: adds components and their dependencies.
- `python scripts/tailwind_config_gen.py --colors brand:blue --fonts display:<DESIGN.md font>`: writes a v3-style `tailwind.config.js` for projects that still use one. It refuses to run beside an existing config; review that file before passing `--force`. Tailwind v4 projects use `@theme` ([tailwind-patterns](../tailwind-patterns/SKILL.md)).
