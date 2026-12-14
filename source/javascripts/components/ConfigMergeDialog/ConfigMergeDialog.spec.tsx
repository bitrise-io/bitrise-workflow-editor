/**
 * @jest-environment jsdom
 */
import { BitkitProvider } from '@bitrise/bitkit-v2';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';

import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import BranchesApi from '@/core/api/BranchesApi';
import { ClientError } from '@/core/api/client';
import {
  bitriseYmlStore,
  initializeBitriseYmlDocument,
  updateBitriseYmlDocumentByString,
} from '@/core/stores/BitriseYmlStore';
import PageProps from '@/core/utils/PageProps';

import ConfigMergeDialog from './ConfigMergeDialog';

// The bitkit barrel also exports a markdown component, and `react-markdown`'s ESM dependency tree is
// not transformed for tests. Nothing here renders markdown, so stub it at the leaf.
jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }));
jest.mock('@/core/analytics/ConfigManagementAnalytics', () => ({
  trackConfigMergePopupDismissed: jest.fn(),
  trackConfigMergeSaveClicked: jest.fn(),
  trackOpenPrAttempted: jest.fn(),
  trackPushConfigChangesAttempted: jest.fn(),
  trackPushConfigChangesFailed: jest.fn(),
  trackPushConfigChangesSucceeded: jest.fn(),
}));
jest.mock('@/hooks/useModelValidationStatus', () => ({ __esModule: true, default: () => ['valid', jest.fn()] }));
jest.mock('../YmlValidationBadge', () => ({ __esModule: true, default: () => null }));
// Monaco doesn't run in jsdom. The stand-in hands the dialog an editor whose value is the text it was given.
jest.mock('@monaco-editor/react', () => ({
  DiffEditor: ({ modified, onMount }: { modified: string; onMount?: (editor: unknown) => void }) => {
    useEffect(() => {
      onMount?.({
        createDecorationsCollection: () => {},
        getModifiedEditor: () => ({
          getValue: () => modified,
          getModel: () => null,
          onDidChangeModelContent: () => {},
        }),
      });
    }, [modified, onMount]);

    return null;
  },
}));

const BASE_YML = `format_version: '13'
workflows:
  build:
    title: Build
  deploy:
    title: Deploy
`;
const YOUR_YML = BASE_YML.replace('title: Build', 'title: Build (mine)');
const FEATURE_BRANCH_YML = BASE_YML.replace('title: Deploy', 'title: Deploy (on the feature branch)');
const DEFAULT_BRANCH_YML = BASE_YML.replace('title: Deploy', 'title: Deploy (on the default branch)');

function renderDialog(props: { pushMessage?: string } = {}) {
  const onClose = jest.fn();
  const onPushRefused = jest.fn();

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BitkitProvider>
        <ConfigMergeDialog
          isOpen
          onClose={onClose}
          onPushRefused={onPushRefused}
          targetBranch="feature/x"
          isNewTargetBranch={false}
          {...props}
        />
      </BitkitProvider>
    </QueryClientProvider>,
  );

  return { onClose, onPushRefused };
}

describe('ConfigMergeDialog', () => {
  beforeEach(() => {
    jest.spyOn(PageProps, 'appSlug').mockReturnValue('app-1');
    initializeBitriseYmlDocument({ ymlString: BASE_YML, version: 'v1', branch: 'feature/x', commitSha: 'loaded-sha' });
    updateBitriseYmlDocumentByString(YOUR_YML);

    jest
      .spyOn(BitriseYmlApi, 'getCiConfig')
      .mockImplementation(async ({ branch }) =>
        branch === 'feature/x'
          ? { ymlString: FEATURE_BRANCH_YML, version: 'v2', branch: 'feature/x', commitSha: 'feature-head-sha' }
          : { ymlString: DEFAULT_BRANCH_YML, version: 'v3', branch: 'main', commitSha: 'main-head-sha' },
      );
    jest.spyOn(BitriseYmlApi, 'saveCiConfig').mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('when it resolves a push conflict', () => {
    it('merges with the branch being pushed and pushes the result to it', async () => {
      const pushSpy = jest.spyOn(BranchesApi, 'pushBranch').mockResolvedValue({ status: 'ok', commit_sha: 'new-sha' });
      const { onClose } = renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(pushSpy).toHaveBeenCalledTimes(1);
      const pushed = pushSpy.mock.calls[0][0];
      expect(pushed).toMatchObject({
        appSlug: 'app-1',
        branch: 'feature/x',
        sourceBranch: 'feature/x',
        commitSha: 'feature-head-sha',
        message: 'Rename the build workflow',
      });
      expect(pushed.bitriseYml).toContain('title: Build (mine)');
      expect(pushed.bitriseYml).toContain('title: Deploy (on the feature branch)');
      expect(BitriseYmlApi.saveCiConfig).not.toHaveBeenCalled();
    });

    it('stays open and merges again when the branch moved once more', async () => {
      const conflict = new ClientError(new Error('conflict'), { status: 409 } as unknown as Response, {
        status: 'conflict',
        commit_sha: 'newer-head-sha',
        remote_yml: FEATURE_BRANCH_YML,
      });
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(conflict);
      const { onClose } = renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await screen.findByText('There are changes outside your current editing session.');
      expect(BitriseYmlApi.getCiConfig).toHaveBeenCalledTimes(2);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('merges again on top of the remote it merged with before', async () => {
      const conflict = new ClientError(new Error('conflict'), { status: 409 } as unknown as Response, {
        status: 'conflict',
        commit_sha: 'reverted-head-sha',
        remote_yml: BASE_YML,
      });
      const pushSpy = jest
        .spyOn(BranchesApi, 'pushBranch')
        .mockRejectedValueOnce(conflict)
        .mockResolvedValueOnce({ status: 'ok', commit_sha: 'new-sha' });
      jest
        .spyOn(BitriseYmlApi, 'getCiConfig')
        .mockResolvedValueOnce({
          ymlString: FEATURE_BRANCH_YML,
          version: 'v2',
          branch: 'feature/x',
          commitSha: 'feature-head-sha',
        })
        .mockResolvedValue({ ymlString: BASE_YML, version: 'v4', branch: 'feature/x', commitSha: 'reverted-head-sha' });
      const { onClose } = renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));
      await screen.findByText('There are changes outside your current editing session.');
      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      const pushedAgain = pushSpy.mock.calls[1][0];
      expect(pushedAgain.commitSha).toBe('reverted-head-sha');
      expect(pushedAgain.bitriseYml).toContain('title: Build (mine)');
      expect(pushedAgain.bitriseYml).not.toContain('title: Deploy (on the feature branch)');
    });

    it('refreshes the editors with the merged configuration, whether or not the push goes through', async () => {
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(new Error('Bad gateway'));
      bitriseYmlStore.setState({ discardKey: 0 });
      renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await screen.findByText('Failed to push changes. Please try again.');
      expect(bitriseYmlStore.getState().discardKey).not.toBe(0);
    });

    it('clears the error of a failed push while the push is retried', async () => {
      jest
        .spyOn(BranchesApi, 'pushBranch')
        .mockRejectedValueOnce(new Error('Bad gateway'))
        .mockReturnValueOnce(new Promise(() => {}));
      renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));
      await screen.findByText('Failed to push changes. Please try again.');
      await userEvent.click(screen.getByRole('button', { name: 'Apply changes' }));

      await waitFor(() => expect(BranchesApi.pushBranch).toHaveBeenCalledTimes(2));
      expect(screen.queryByText('Failed to push changes. Please try again.')).toBeNull();
    });

    it('hands a push the provider refused for the user over to the caller', async () => {
      const refusal = new ClientError(new Error('forbidden'), { status: 403 } as unknown as Response, {
        code: 'no_push_access',
      });
      jest.spyOn(BranchesApi, 'pushBranch').mockRejectedValue(refusal);
      const { onPushRefused } = renderDialog({ pushMessage: 'Rename the build workflow' });

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await waitFor(() => expect(onPushRefused).toHaveBeenCalledWith('no_push_access'));
    });
  });

  describe('when it resolves a conflict of a configuration stored on Bitrise', () => {
    it('saves the result to Bitrise and pushes nothing', async () => {
      const pushSpy = jest.spyOn(BranchesApi, 'pushBranch');
      const { onClose } = renderDialog();

      await userEvent.click(await screen.findByRole('button', { name: 'Apply changes' }));

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(BitriseYmlApi.saveCiConfig).toHaveBeenCalledWith(
        expect.objectContaining({ projectSlug: 'app-1', version: 'v3' }),
      );
      expect(pushSpy).not.toHaveBeenCalled();
      expect(bitriseYmlStore.getState().version).toBe('v3');
    });
  });
});
