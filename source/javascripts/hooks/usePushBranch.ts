import { createBitkitToast } from '@bitrise/bitkit-v2';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import {
  trackOpenPrAttempted,
  trackPushConfigChangesAttempted,
  trackPushConfigChangesFailed,
  trackPushConfigChangesSucceeded,
} from '@/core/analytics/ConfigManagementAnalytics';
import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import BranchesApi, { PushBranchConflict } from '@/core/api/BranchesApi';
import { ClientError } from '@/core/api/client';
import {
  applyModularSaveResult,
  applySaveResult,
  getModularConfigTree,
  getYmlString,
} from '@/core/stores/BitriseYmlStore';
import GitProviderAuthorization from '@/core/utils/GitProviderAuthorization';
import PageProps from '@/core/utils/PageProps';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import { CI_CONFIG_TREE_QUERY_KEY } from '@/hooks/useCiConfigTree';

export type PushBranchPayload = {
  branch: string;
  message: string;
  /**
   * Override for the conflict-token commit SHA sent to the BE. Used when re-pushing
   * after a modular conflict was resolved: we reconciled against the new branch HEAD
   * (returned in the 409), so the re-push must be based on that SHA, not the now-stale
   * `configCommitSha` the config was originally loaded at. Omitted for normal pushes.
   */
  baseCommitSha?: string;
};

const PUSH_REFUSALS = [
  'provider_reauth_required',
  'sso_authorization_required',
  'no_push_access',
  'push_as_user_unsupported',
] as const;

export type PushRefusal = (typeof PUSH_REFUSALS)[number];

export type PushError = {
  message: string;
  /** Set when the provider's branch protection or a ruleset refused the push to this branch. */
  protectedBranch?: string;
};

type UsePushBranchOptions = {
  /** Called after a successful push + store refresh (e.g. to close the dialog). */
  onSuccess?: () => void;
  /**
   * Called on a 409. For a modular push the parsed per-file `conflict` is provided so
   * the caller can open the file-aware merge dialog; for a single-file push it is
   * `undefined` and the caller falls back to the legacy whole-config merge dialog.
   */
  onMergeConflict?: (branch: string, conflict?: PushBranchConflict) => void;
  /** Called when the user's own access on the provider can't push, so the edits can be saved by hand. */
  onPushRefused?: (refusal: PushRefusal) => void;
};

function usePushBranch({ onSuccess, onMergeConflict, onPushRefused }: UsePushBranchOptions = {}) {
  const queryClient = useQueryClient();
  const appSlug = PageProps.appSlug();
  const configBranch = useBitriseYmlStore((s) => s.configBranch);
  const configCommitSha = useBitriseYmlStore((s) => s.configCommitSha);
  const isModular = useBitriseYmlStore((s) => Boolean(s.tree));

  const [pushError, setPushError] = useState<PushError | undefined>();
  const clearPushError = () => setPushError(undefined);

  const { isPending: isPushPending, mutate: pushBranch } = useMutation({
    mutationFn: ({ branch, message, baseCommitSha }: PushBranchPayload) => {
      if (!configBranch || !configCommitSha) {
        throw new Error('Configuration is not loaded. Please reload and try again.');
      }

      const common = {
        appSlug,
        branch,
        sourceBranch: configBranch,
        commitSha: baseCommitSha ?? configCommitSha,
        message,
      };
      // Modular sends the full tree (BE validates merged, then pushes edited files); single-file sends bitrise.yml.
      return isModular
        ? BranchesApi.pushBranch({ ...common, root: getModularConfigTree() })
        : BranchesApi.pushBranch({ ...common, bitriseYml: getYmlString() });
    },
    onMutate: ({ branch }: PushBranchPayload) => {
      trackPushConfigChangesAttempted(configBranch, branch);
    },
    onSuccess: async (data, { branch }) => {
      trackPushConfigChangesSucceeded(configBranch, branch);
      createBitkitToast({
        titleText: 'Changes pushed successfully',
        messageText: 'Continue in your Git provider and open a pull request.',
        variant: 'success',
        action: data?.pr_url
          ? {
              label: 'Open PR',
              href: data.pr_url,
              isExternal: true,
              onClick: () => trackOpenPrAttempted(branch),
            }
          : undefined,
      });

      // Reload the pushed branch so the editor reflects the saved state. Modular
      // refreshes the tree in place to preserve open tabs + active selection by
      // stable node_id (a hard reset would drop back to a single root tab).
      if (isModular) {
        const config = await BitriseYmlApi.getConfig({ projectSlug: appSlug, branch });
        applyModularSaveResult({
          root: config.root,
          branch: config.branch,
          commitSha: config.root.commitSha,
        });
        // Sync React Query's cache, else a later re-seed from the stale pre-push
        // entry (e.g. a dev HMR/StrictMode remount) would revert to the old tree.
        // Scope to the pushed branch — a bare [key, appSlug] prefix would fuzzy-match
        // and clobber every other branch's cached tree with this branch's config.
        queryClient.setQueriesData({ queryKey: [CI_CONFIG_TREE_QUERY_KEY, appSlug, branch] }, config);
      } else {
        const newConfig = await BitriseYmlApi.getCiConfig({ projectSlug: appSlug, branch });
        applySaveResult(newConfig);
      }
      onSuccess?.();
    },
    onError: (error, { branch }) => {
      if (error instanceof ClientError && error.status === 409) {
        trackPushConfigChangesFailed(configBranch, branch, 'merge_conflict');
        onMergeConflict?.(branch, BranchesApi.parsePushConflict(error));
        return;
      }

      trackPushConfigChangesFailed(
        configBranch,
        branch,
        error instanceof ClientError ? error.getResponseErrorMessage() : error.message,
      );

      const errorCode = error instanceof ClientError ? error.data?.code : undefined;
      const refusal = PUSH_REFUSALS.find((code) => code === errorCode);
      if (refusal && onPushRefused) {
        onPushRefused(refusal);
        return;
      }

      if (errorCode === 'branch_protected') {
        setPushError({
          message: `${GitProviderAuthorization.providerName()}'s branch protection rules don't let you push to ${branch}.`,
          protectedBranch: branch,
        });
      } else if (error instanceof ClientError && error.status === 403) {
        setPushError({ message: "You don't have permission to push to this branch." });
      } else {
        setPushError({ message: 'Failed to push changes. Please try again.' });
      }
    },
  });

  return { isPushPending, pushBranch, pushError, clearPushError };
}

export default usePushBranch;
