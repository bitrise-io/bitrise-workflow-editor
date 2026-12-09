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

  describe('when the push is refused for the user', () => {
    const refusalError = (code: string, status: number) =>
      new ClientError(new Error(code), { status } as unknown as Response, { code, error_msg: code });

    it.each([
      ['provider_reauth_required', 400],
      ['sso_authorization_required', 403],
      ['no_push_access', 403],
      ['push_as_user_unsupported', 403],
    ])('hands %s over to the caller', async (code, status) => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(refusalError(code, status));
      const onPushRefused = jest.fn();
      const { result } = renderHook(() => usePushBranch({ onPushRefused }), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() => expect(onPushRefused).toHaveBeenCalledWith(code));
      expect(result.current.pushError).toBeUndefined();
    });

    it('shows the permission error when the caller does not handle the refusal', async () => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(refusalError('no_push_access', 403));
      const { result } = renderHook(() => usePushBranch(), { wrapper });

      act(() => {
        result.current.pushBranch({ branch: 'feature', message: 'push it' });
      });

      await waitFor(() =>
        expect(result.current.pushError).toEqual({ message: "You don't have permission to push to this branch." }),
      );
    });

    it.each([
      ['github-app', 'GitHub'],
      ['gitlab-self-hosted', 'GitLab'],
      ['bitbucket', 'Bitbucket'],
    ])(
      'keeps a protected branch refusal on %s in the push dialog and names the provider and the branch',
      async (gitProvider, providerName) => {
        jest.spyOn(PageProps, 'app').mockReturnValue({ slug: 'app-1', name: 'App', gitProvider });
        jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(refusalError('branch_protected', 403));
        const onPushRefused = jest.fn();
        const { result } = renderHook(() => usePushBranch({ onPushRefused }), { wrapper });

        act(() => {
          result.current.pushBranch({ branch: 'main', message: 'push it' });
        });

        await waitFor(() =>
          expect(result.current.pushError).toEqual({
            message: `${providerName}'s branch protection rules don't let you push to main.`,
            protectedBranch: 'main',
          }),
        );
        expect(onPushRefused).not.toHaveBeenCalled();
      },
    );
  });

  it('shows the generic permission error for a 403 without a refusal code', async () => {
    const forbidden = new ClientError(new Error('forbidden'), { status: 403 } as unknown as Response, {
      error_msg: 'forbidden',
    });
    jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(forbidden);
    const onPushRefused = jest.fn();
    const { result } = renderHook(() => usePushBranch({ onPushRefused }), { wrapper });

    act(() => {
      result.current.pushBranch({ branch: 'feature', message: 'push it' });
    });

    await waitFor(() =>
      expect(result.current.pushError).toEqual({ message: "You don't have permission to push to this branch." }),
    );
    expect(onPushRefused).not.toHaveBeenCalled();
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
