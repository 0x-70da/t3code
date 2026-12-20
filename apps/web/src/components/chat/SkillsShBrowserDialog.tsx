import type {
  EnvironmentId,
  ProviderDriverKind,
  ServerProvider,
  SkillsShInstallScope,
  SkillsShSkill,
} from "@t3tools/contracts";
import { annotateSkillsShSkills } from "@t3tools/client-runtime/providerSkills";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { T, useGT } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";

import { useEnvironmentQuery } from "~/state/query";
import { useDebouncedValue } from "~/state/queries";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogDescription, DialogHeader, DialogPopup, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";

type RowState =
  | { readonly kind: "busy"; readonly scope: SkillsShInstallScope }
  | { readonly kind: "done"; readonly message: string }
  | { readonly kind: "error"; readonly message: string };

/**
 * The `/skills` browser: search skills.sh and install or update inline, with
 * no second confirmation on top. Each row carries its source, install count,
 * and skills.sh link so the click itself is the informed decision; skills
 * the provider already has show Update instead of Install.
 */
export function SkillsShBrowserDialog(props: {
  readonly open: boolean;
  readonly environmentId: EnvironmentId;
  readonly driver: ProviderDriverKind;
  readonly cwd: string | null;
  readonly installedSkills: ServerProvider["skills"];
  readonly onCatalogChanged: () => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const [query, setQuery] = useState("");
  const [rowStates, setRowStates] = useState<ReadonlyMap<string, RowState>>(new Map());
  // Skills installed in this session, before the provider catalog rescans.
  const [sessionInstalled, setSessionInstalled] = useState<
    ReadonlyMap<string, SkillsShInstallScope>
  >(new Map());
  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, 300);
  const settledQuery =
    props.open && trimmedQuery.length >= 2 && trimmedQuery === debouncedQuery ? trimmedQuery : null;
  const search = useEnvironmentQuery(
    settledQuery === null
      ? null
      : serverEnvironment.searchSkillsSh({
          environmentId: props.environmentId,
          input: { query: settledQuery, limit: 20 },
        }),
  );
  const installSkillsShSkill = useAtomCommand(serverEnvironment.installSkillsShSkill, {
    label: "install skills.sh skill from browser",
    reportFailure: false,
  });
  const updateSkillsShSkill = useAtomCommand(serverEnvironment.updateSkillsShSkill, {
    label: "update skills.sh skill from browser",
    reportFailure: false,
  });

  const rows =
    settledQuery === null
      ? []
      : annotateSkillsShSkills(search.data?.skills ?? [], props.installedSkills).map((row) => ({
          ...row,
          installedScope: row.installedScope ?? sessionInstalled.get(row.skill.id) ?? null,
        }));

  const setRowState = (skillId: string, state: RowState | null) => {
    setRowStates((previous) => {
      const next = new Map(previous);
      if (state === null) next.delete(skillId);
      else next.set(skillId, state);
      return next;
    });
  };

  const failureMessage = (result: Parameters<typeof squashAtomCommandFailure>[0]) => {
    const failure = squashAtomCommandFailure(result);
    return failure instanceof Error && failure.message.trim() ? failure.message : null;
  };

  const onInstall = async (skill: SkillsShSkill, scope: SkillsShInstallScope) => {
    setRowState(skill.id, { kind: "busy", scope });
    const result = await installSkillsShSkill({
      environmentId: props.environmentId,
      input: {
        source: skill.source,
        skillId: skill.skillId,
        scope,
        driver: props.driver,
        ...(props.cwd ? { cwd: props.cwd } : {}),
      },
    });
    if (result._tag !== "Success") {
      setRowState(skill.id, {
        kind: "error",
        message: failureMessage(result) ?? gt`Could not install ${{ name: skill.name }}.`,
      });
      return;
    }
    setSessionInstalled((previous) => new Map(previous).set(skill.id, scope));
    setRowState(skill.id, {
      kind: "done",
      message:
        scope === "global"
          ? gt`Installed globally. Restart the agent session if it does not appear.`
          : gt`Installed to this project. Restart the agent session if it does not appear.`,
    });
    props.onCatalogChanged();
  };

  const onUpdate = async (skill: SkillsShSkill, scope: SkillsShInstallScope) => {
    setRowState(skill.id, { kind: "busy", scope });
    const result = await updateSkillsShSkill({
      environmentId: props.environmentId,
      input: {
        skillId: skill.skillId,
        scope,
        ...(props.cwd ? { cwd: props.cwd } : {}),
      },
    });
    if (result._tag !== "Success") {
      setRowState(skill.id, {
        kind: "error",
        message: failureMessage(result) ?? gt`Could not update ${{ name: skill.name }}.`,
      });
      return;
    }
    setRowState(skill.id, {
      kind: "done",
      message: result.value.updated
        ? gt`Updated. Restart the agent session to pick up the new version.`
        : gt`Already up to date.`,
    });
    props.onCatalogChanged();
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) props.onClose();
      }}
    >
      <DialogPopup className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <T>Browse skills.sh</T>
          </DialogTitle>
          <DialogDescription>
            <T>
              Skills are instructions your agent follows, so only install ones you trust. Check the
              source and audits on skills.sh first.
            </T>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 px-6 pb-6">
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={gt`Search skills.sh`}
            aria-label={gt`Search skills.sh`}
          />
          {trimmedQuery.length < 2 ? (
            <p className="text-muted-foreground text-sm">
              <T>Type at least two characters to search skills.sh.</T>
            </p>
          ) : settledQuery === null || search.isPending ? (
            <p className="text-muted-foreground text-sm">
              <T>Searching...</T>
            </p>
          ) : search.error !== null ? (
            <p className="text-destructive text-sm" role="alert">
              <T>Could not search skills.sh. Check your connection and try again.</T>
            </p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              <T>No skills match that search.</T>
            </p>
          ) : (
            <ul className="flex max-h-96 flex-col divide-y overflow-y-auto">
              {rows.map(({ skill, installedScope }) => {
                const state = rowStates.get(skill.id);
                const busy = state?.kind === "busy";
                return (
                  <li key={skill.id} className="flex flex-col gap-1 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{skill.name}</span>
                      {installedScope !== null ? (
                        <Badge variant="secondary">
                          <T>Installed</T>
                        </Badge>
                      ) : null}
                      <a
                        className="ms-auto inline-flex items-center gap-1 text-muted-foreground text-sm underline underline-offset-2"
                        href={`https://skills.sh/${skill.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <T>View on skills.sh</T>
                        <ExternalLinkIcon aria-hidden="true" className="size-3" />
                      </a>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {gt`${{ source: skill.source }} · ${{ installs: formatInstallCount(skill.installs) }} installs`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {installedScope === null ? (
                        <>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void onInstall(skill, "project")}
                          >
                            {busy && state.scope === "project" ? (
                              <T>Installing...</T>
                            ) : (
                              <T>Install to project</T>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void onInstall(skill, "global")}
                          >
                            {busy && state.scope === "global" ? (
                              <T>Installing...</T>
                            ) : (
                              <T>Install globally</T>
                            )}
                          </Button>
                        </>
                      ) : installedScope === "unknown" ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void onUpdate(skill, "project")}
                          >
                            {busy && state.scope === "project" ? (
                              <T>Updating...</T>
                            ) : (
                              <T>Update project</T>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void onUpdate(skill, "global")}
                          >
                            {busy && state.scope === "global" ? (
                              <T>Updating...</T>
                            ) : (
                              <T>Update global</T>
                            )}
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void onUpdate(skill, installedScope)}
                        >
                          {busy ? <T>Updating...</T> : <T>Update</T>}
                        </Button>
                      )}
                      {state?.kind === "done" ? (
                        <span className="text-muted-foreground text-sm">{state.message}</span>
                      ) : null}
                      {state?.kind === "error" ? (
                        <span className="text-destructive text-sm" role="alert">
                          {state.message}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogPopup>
    </Dialog>
  );
}

function formatInstallCount(installs: number): string {
  return new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(installs);
}
