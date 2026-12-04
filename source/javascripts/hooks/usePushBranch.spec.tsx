/**
 * @jest-environment jsdom
 */
import { createBitkitToast } from '@bitrise/bitkit-v2';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React, { ReactNode } from 'react';

import { trackOpenPrAttempted } from '@/core/analytics/ConfigManagementAnalytics';
import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import BranchesApi from '@/core/api/BranchesApi';
import { ClientError } from '@/core/api/client';
import { bitriseYmlStore, initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';
import GitHubAppAuthorization from '@/core/utils/GitHubAppAuthorization';
import PageProps from '@/core/utils/PageProps';

import usePushBranch from './usePushBranch';

jest.mock('@bitrise/bitkit-v2', () => ({
  createBitkitToast: jest.fn(),
}));

jest.mock('@/core/analytics/ConfigManagementAnalytics', () => ({
  trackOpenPrAttempted: jest.fn(),
  trackPushConfigChangesAttempted: jest.fn(),
  trackPushConfigChangesFailed: jest.fn(),
  trackPushConfigChangesSucceeded: jest.fn(),
}));

// React.createElement instead of JSX: the swc jest transform uses the classic JSX
// runtime, which would require an otherwise-unused React import that tsc rejects.
const wrapper = ({ children }: { children: ReactNode }) =>
  React.createElement(QueryClientProvider, { client: new QueryClient() }, children);

describe('usePushBranch', () => {
  beforeEach(() => {
    window.localFeatureFlags = { 'enable-wfe-push-as-user': true };
    jest.spyOn(PageProps, 'appSlug').mockReturnValue('app-1');
    initializeBitriseYmlDocument({
      ymlString: yaml`format_version: "13"`,
      version: '1',
      branch: 'main',
      commitSha: 'old-sha',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('pushes the current config and reloads the pushed branch before calling onSuccess', async () => {
    const pushSpy = jest.spyOn(BranchesApi, 'pushBranch').mockResolvedValue(undefined as never);
    const getCiConfigSpy = jest.spyOn(BitriseYmlApi, 'getCiConfig').mockResolvedValue({
      ymlString: yaml`format_version: "17"`,
      version: '2',
      branch: 'feature',
      commitSha: 'new-sha',
    });

    // The contract introduced here: onSuccess fires only after the store already
    // reflects the pushed state (the modular path later in the stack relies on it).
    let storeAtOnSuccess: { version?: string; configCommitSha?: string } = {};
    const onSuccess = jest.fn(() => {
      const { version, configCommitSha } = bitriseYmlStore.getState();
      storeAtOnSuccess = { version, configCommitSha };
    });

    const { result } = renderHook(() => usePushBranch({ onSuccess }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));

    expect(pushSpy).toHaveBeenCalledWith({
      appSlug: 'app-1',
      branch: 'feature',
      sourceBranch: 'main',
      commitSha: 'old-sha',
      bitriseYml: expect.stringContaining('format_version'),
      message: 'push it',
    });
    expect(getCiConfigSpy).toHaveBeenCalledWith({ projectSlug: 'app-1', branch: 'feature' });
    expect(storeAtOnSuccess).toEqual({ version: '2', configCommitSha: 'new-sha' });
  });

  it('shows a success toast with an Open PR link when the push returns a PR URL', async () => {
    const prUrl = 'https://github.com/org/repo/pull/1';
    jest.spyOn(BranchesApi, 'pushBranch').mockResolvedValue({ status: 'ok', commit_sha: 'new-sha', pr_url: prUrl });
    jest.spyOn(BitriseYmlApi, 'getCiConfig').mockResolvedValue({
      ymlString: yaml`format_version: "17"`,
      version: '2',
      branch: 'feature',
      commitSha: 'new-sha',
    });

    const onSuccess = jest.fn();
    const { result } = renderHook(() => usePushBranch({ onSuccess }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));

    expect(createBitkitToast).toHaveBeenLastCalledWith({
      titleText: 'Changes pushed successfully',
      messageText: 'Continue in your Git provider and open a pull request.',
      variant: 'success',
      action: { label: 'Open PR', href: prUrl, isExternal: true, onClick: expect.any(Function) },
    });

    jest.mocked(createBitkitToast).mock.lastCall?.[0].action?.onClick?.();
    expect(trackOpenPrAttempted).toHaveBeenCalledWith('feature');
  });

  it('on a modular 409 calls onMergeConflict with the parsed per-file conflict', async () => {
    const conflictError = new ClientError(new Error('conflict'), { status: 409 } as unknown as Response, {
      status: 'conflict',
      commit_sha: 'head-sha',
      conflicts: [{ node_id: 'n_wf', path: 'workflows/deploy.yml', remote_yml: 'workflows: {}\n' }],
    });
    jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(conflictError);

    const onMergeConflict = jest.fn();
    const onSuccess = jest.fn();
    const { result } = renderHook(() => usePushBranch({ onSuccess, onMergeConflict }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() => expect(onMergeConflict).toHaveBeenCalledTimes(1));
    expect(onMergeConflict).toHaveBeenCalledWith('feature', {
      commitSha: 'head-sha',
      conflicts: [{ nodeId: 'n_wf', path: 'workflows/deploy.yml', remoteYml: 'workflows: {}\n' }],
    });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('on a single-file 409 calls onMergeConflict with undefined (legacy fallback)', async () => {
    const conflictError = new ClientError(new Error('conflict'), { status: 409 } as unknown as Response, {
      status: 'conflict',
      commit_sha: 'head-sha',
      remote_yml: 'format_version: "14"\n',
    });
    jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(conflictError);

    const onMergeConflict = jest.fn();
    const { result } = renderHook(() => usePushBranch({ onMergeConflict }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() => expect(onMergeConflict).toHaveBeenCalledTimes(1));
    expect(onMergeConflict).toHaveBeenCalledWith('feature', undefined);
  });

  it('forwards baseCommitSha as the conflict-token commit SHA when re-pushing after resolution', async () => {
    const pushSpy = jest.spyOn(BranchesApi, 'pushBranch').mockResolvedValue(undefined as never);
    jest.spyOn(BitriseYmlApi, 'getCiConfig').mockResolvedValue({
      ymlString: yaml`format_version: "17"`,
      version: '2',
      branch: 'feature',
      commitSha: 'new-sha',
    });

    const { result } = renderHook(() => usePushBranch(), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'resolved', baseCommitSha: 'reconciled-sha' });
    });

    await waitFor(() => expect(pushSpy).toHaveBeenCalledTimes(1));
    expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({ commitSha: 'reconciled-sha' }));
  });

  describe('when GitHub no longer accepts the user authorization', () => {
    const reauthError = new ClientError(new Error('reauth'), { status: 400 } as unknown as Response, {
      code: 'provider_reauth_required',
      error_msg: 'Bad credentials',
      provider: { type: 'github-app' },
    });

    beforeEach(() => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(reauthError);
      jest.spyOn(GitHubAppAuthorization, 'start').mockImplementation(() => {});
    });

    it('sends the user through the authorization, keeping the edits', async () => {
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(GitHubAppAuthorization.start).toHaveBeenCalledTimes(1));
      expect(result.current.pushError).toBeUndefined();
    });

    it('fails the push instead of a second round trip right after one', async () => {
      jest.spyOn(GitHubAppAuthorization, 'hasRestoredDraft').mockReturnValue(true);
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(result.current.pushError).toBe('Failed to push changes. Please try again.'));
      expect(GitHubAppAuthorization.start).not.toHaveBeenCalled();
    });

    it('fails the push as before with pushing as the user off', async () => {
      window.localFeatureFlags = {};
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(result.current.pushError).toBe('Failed to push changes. Please try again.'));
      expect(GitHubAppAuthorization.start).not.toHaveBeenCalled();
    });

    it('does not send the user through the GitHub App for another provider', async () => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(
        new ClientError(new Error('reauth'), { status: 400 } as unknown as Response, {
          code: 'provider_reauth_required',
          error_msg: 'GitLab identity is not available for user',
          provider: { type: 'gitlab' },
        }),
      );
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(result.current.pushError).toBe('Failed to push changes. Please try again.'));
      expect(GitHubAppAuthorization.start).not.toHaveBeenCalled();
    });
  });

  describe('when the user can not push to the repository', () => {
    const noPushAccessError = new ClientError(new Error('forbidden'), { status: 403 } as unknown as Response, {
      code: 'no_push_access',
      error_msg: "You don't have push access",
    });

    beforeEach(() => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(noPushAccessError);
    });

    it('hands over to the manual update', async () => {
      const onNoPushAccess = jest.fn();
      const { result } = renderHook(() => usePushBranch({ onNoPushAccess }), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(onNoPushAccess).toHaveBeenCalledTimes(1));
      expect(result.current.pushError).toBeUndefined();
    });

    it('shows the permission error as before with pushing as the user off', async () => {
      window.localFeatureFlags = {};
      const onNoPushAccess = jest.fn();
      const { result } = renderHook(() => usePushBranch({ onNoPushAccess }), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(result.current.pushError).toBe("You don't have permission to push to this branch."));
      expect(onNoPushAccess).not.toHaveBeenCalled();
    });

    it('shows the permission error when the caller has no manual update', async () => {
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(result.current.pushError).toBe("You don't have permission to push to this branch."));
    });
  });

  it('does not push and does not call onSuccess when the config is not loaded', async () => {
    initializeBitriseYmlDocument({ ymlString: yaml`format_version: "13"`, version: '1' });
    const pushSpy = jest.spyOn(BranchesApi, 'pushBranch');
    const onSuccess = jest.fn();

    const { result } = renderHook(() => usePushBranch({ onSuccess }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() => expect(result.current.isPushPending).toBe(false));

    expect(pushSpy).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
