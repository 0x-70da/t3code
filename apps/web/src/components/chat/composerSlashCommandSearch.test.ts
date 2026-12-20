import { ProviderDriverKind } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { ComposerCommandItem } from "./ComposerCommandMenu";
import { searchSlashCommandItems } from "./composerSlashCommandSearch";

type SlashItem = Extract<
  ComposerCommandItem,
  { type: "slash-command" | "provider-slash-command" | "skill" }
>;

const items: SlashItem[] = [
  {
    id: "slash:skills",
    type: "slash-command",
    command: "skills",
    label: "/skills",
    description: "Browse and install skills from skills.sh",
  },
  {
    id: "skill:codex:find-skills",
    type: "skill",
    provider: ProviderDriverKind.make("codex"),
    skill: {
      name: "find-skills",
      path: "/project/.agents/skills/find-skills/SKILL.md",
      enabled: true,
    },
    label: "/skill:find-skills",
    description: "Find skills",
  },
];

describe("searchSlashCommandItems", () => {
  it("puts the built-in /skills command first for the exact query", () => {
    expect(searchSlashCommandItems(items, "skills")[0]?.id).toBe("slash:skills");
  });

  it("still lists installed skills for /skill", () => {
    expect(searchSlashCommandItems(items, "skill").map((item) => item.id)).toContain(
      "skill:codex:find-skills",
    );
  });
});
