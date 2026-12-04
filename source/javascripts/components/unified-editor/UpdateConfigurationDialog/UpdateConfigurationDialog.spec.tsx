/**
 * @jest-environment jsdom
 */
import { BitkitProvider } from '@bitrise/bitkit-v2';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';
import GitHubAppAuthorization from '@/core/utils/GitHubAppAuthorization';

import UpdateConfigurationDialog from './UpdateConfigurationDialog';

// The bitkit barrel also exports a markdown component, and `react-markdown`'s ESM dependency tree is
// not transformed for tests. Nothing here renders markdown, so stub it at the leaf.
jest.mock('react-markdown', () => ({ __esModule: true, default: () => null }));
jest.mock('@/core/analytics/ConfigManagementAnalytics', () => ({
  trackCopyYmlClicked: jest.fn(),
  trackDownloadYmlClicked: jest.fn(),
}));
jest.mock('@/core/utils/CommonUtils', () => ({
  ...jest.requireActual('@/core/utils/CommonUtils'),
  downloadYml: jest.fn(),
}));

function renderDialog(offersGitHubAppAuthorization?: boolean) {
  return render(
    <BitkitProvider>
      <UpdateConfigurationDialog
        isOpen
        onClose={jest.fn()}
        offersGitHubAppAuthorization={offersGitHubAppAuthorization}
      />
    </BitkitProvider>,
  );
}

describe('UpdateConfigurationDialog', () => {
  beforeEach(() => {
    initializeBitriseYmlDocument({
      ymlString: 'format_version: "13"\n',
      version: '',
      branch: 'main',
      commitSha: 'sha',
    });
    jest.spyOn(GitHubAppAuthorization, 'start').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not offer the GitHub authorization by default', async () => {
    renderDialog();

    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'Authorize GitHub' })).toBeNull();
  });

  it('offers the GitHub authorization once the changed files are downloaded, without the leave prompt', async () => {
    renderDialog(true);

    const authorize = await screen.findByRole('button', { name: 'Authorize GitHub' });
    await userEvent.click(authorize);
    expect(GitHubAppAuthorization.start).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Download changed version' }));
    await userEvent.click(authorize);

    expect(GitHubAppAuthorization.start).toHaveBeenCalledWith({ skipLeavePrompt: true });
  });
});
