import { ProviderDriverKind } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  parseSkillsShSearchResponse,
  parseSkillsShUpdateOutput,
  skillsCliAgentForDriver,
  skillsShInstallArgs,
  skillsShUpdateArgs,
} from "./SkillsSh.ts";

describe("parseSkillsShSearchResponse", () => {
  it("keeps installable GitHub skills and drops the rest", () => {
    const skills = parseSkillsShSearchResponse(
      {
        skills: [
          {
            id: "vercel-labs/skills/find-skills",
            source: "vercel-labs/skills",
            skillId: "find-skills",
            name: "find-skills",
            installs: 4_872_725,
          },
          // Not a GitHub owner/repo source: the CLI cannot install from it.
          {
            id: "vercel-react-kit.surge.sh/react-kit",
            source: "vercel-react-kit.surge.sh",
            skillId: "react-kit",
            name: "react-kit",
            installs: 10,
          },
          // Shell-shaped skill id must never reach an install command.
          {
            id: "owner/repo/$(rm -rf ~)",
            source: "owner/repo",
            skillId: "$(rm -rf ~)",
            name: "evil",
            installs: 1,
          },
          {
            id: "vercel-labs/skills/find-skills",
            source: "vercel-labs/skills",
            skillId: "find-skills",
            name: "find-skills",
            installs: 4_872_725,
          },
          { id: "owner/repo/ok", source: "owner/repo", skillId: "ok", name: "ok", installs: -1 },
        ],
      },
      8,
    );
    expect(skills).toEqual([
      {
        id: "vercel-labs/skills/find-skills",
        source: "vercel-labs/skills",
        skillId: "find-skills",
        name: "find-skills",
        installs: 4_872_725,
      },
    ]);
  });

  it("returns nothing for a malformed body", () => {
    expect(parseSkillsShSearchResponse(null, 8)).toEqual([]);
    expect(parseSkillsShSearchResponse({ skills: "nope" }, 8)).toEqual([]);
  });
});

describe("skillsShInstallArgs", () => {
  it("installs to the project for the thread's provider agent", () => {
    expect(
      skillsShInstallArgs({
        source: "vercel-labs/skills",
        skillId: "find-skills",
        scope: "project",
        driver: ProviderDriverKind.make("claudeAgent"),
        cwd: "/workspace/project",
      }),
    ).toEqual([
      "--yes",
      "skills",
      "add",
      "vercel-labs/skills@find-skills",
      "--agent",
      "claude-code",
      "--yes",
    ]);
  });

  it("adds --global for global installs", () => {
    expect(
      skillsShInstallArgs({
        source: "vercel-labs/skills",
        skillId: "find-skills",
        scope: "global",
        driver: ProviderDriverKind.make("codex"),
      }),
    ).toContain("--global");
  });
});

describe("skillsCliAgentForDriver", () => {
  it("maps known drivers and falls back to universal", () => {
    expect(skillsCliAgentForDriver("claudeAgent")).toBe("claude-code");
    expect(skillsCliAgentForDriver("kiro")).toBe("kiro-cli");
    expect(skillsCliAgentForDriver("muse")).toBe("universal");
    expect(skillsCliAgentForDriver("acpRegistry")).toBe("universal");
  });
});

describe("skillsShUpdateArgs", () => {
  it("updates the project copy by default scope flag", () => {
    expect(
      skillsShUpdateArgs({ skillId: "find-skills", scope: "project", cwd: "/workspace/project" }),
    ).toEqual(["--yes", "skills", "update", "find-skills", "--project", "--yes"]);
  });

  it("updates the global copy with --global", () => {
    expect(skillsShUpdateArgs({ skillId: "find-skills", scope: "global" })).toContain("--global");
  });
});

describe("parseSkillsShUpdateOutput", () => {
  it("reads the CLI outcomes, including its exit-0 miss", () => {
    expect(parseSkillsShUpdateOutput("✓ All project skills are up to date")).toBe("current");
    expect(parseSkillsShUpdateOutput("No installed skills found matching: nope")).toBe("missing");
    expect(parseSkillsShUpdateOutput("Updated find-skills")).toBe("updated");
  });
});
