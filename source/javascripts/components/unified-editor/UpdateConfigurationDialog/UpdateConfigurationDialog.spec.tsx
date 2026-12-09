/**
 * @jest-environment jsdom
 */
import { BitkitProvider } from '@bitrise/bitkit-v2';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';
import GitProviderAuthorization from '@/core/utils/GitProviderAuthorization';
import PageProps from '@/core/utils/PageProps';
import { PushRefusal } from '@/hooks/usePushBranch';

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

function renderDialog(pushRefusal?: PushRefusal, gitProvider = 'github-app') {
  jest
    .spyOn(PageProps, 'app')
    .mockReturnValue({ slug: 'app-1', name: 'App', gitProvider, gitRepoSlug: 'my-org/my-repo' });

  return render(
    <BitkitProvider>
      <UpdateConfigurationDialog isOpen onClose={jest.fn()} pushRefusal={pushRefusal} />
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
    jest.spyOn(GitProviderAuthorization, 'start').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not offer the authorization by default', async () => {
    renderDialog();

    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'Authorize GitHub' })).toBeNull();
  });

  it.each<[PushRefusal, string, string]>([
    ['provider_reauth_required', 'github-app', 'Authorize GitHub'],
    ['sso_authorization_required', 'github-app', 'Authorize GitHub'],
    ['provider_reauth_required', 'github', 'Connect GitHub'],
    ['sso_authorization_required', 'github', 'Connect GitHub'],
    ['provider_reauth_required', 'gitlab-self-hosted', 'Connect GitLab'],
    ['provider_reauth_required', 'bitbucket', 'Connect Bitbucket'],
  ])(
    'on %s of a %s project offers "%s" once the changed files are downloaded',
    async (pushRefusal, gitProvider, actionLabel) => {
      renderDialog(pushRefusal, gitProvider);

      const authorize = await screen.findByRole('button', { name: actionLabel });
      await userEvent.click(authorize);
      expect(GitProviderAuthorization.start).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: 'Download changed version' }));
      await userEvent.click(authorize);

      expect(GitProviderAuthorization.start).toHaveBeenCalled();
    },
  );

  it('tells a GitHub OAuth user to start an SSO session and reconnect', async () => {
    renderDialog('sso_authorization_required', 'github');

    await screen.findByText('GitHub SSO authorization required');
    expect(screen.getByRole('link', { name: 'SSO session on GitHub' })).toBeTruthy();
    expect(screen.getByText(/then reconnect to push directly/)).toBeTruthy();
  });

  it.each([
    ['github-app', 'GitHub'],
    ['gitlab', 'GitLab'],
    ['bitbucket-server', 'Bitbucket'],
  ])('explains a missing write access on %s without offering the authorization', async (gitProvider, providerName) => {
    renderDialog('no_push_access', gitProvider);

    await screen.findByText(`No write access on ${providerName}`);
    expect(screen.queryByRole('button', { name: /Authorize|Connect/ })).toBeNull();
  });

  it.each(['github-self-hosted', 'gitstream'])(
    'explains on a %s project that the editor cannot push, without offering the authorization',
    async (gitProvider) => {
      renderDialog('push_as_user_unsupported', gitProvider);

      await screen.findByText("Saving straight to the repository isn't available");
      expect(screen.queryByRole('button', { name: /Authorize|Connect/ })).toBeNull();
    },
  );
});
