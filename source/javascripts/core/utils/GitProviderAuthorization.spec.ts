/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "http://localhost/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx"}
 */
import { initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';

import GitProviderAuthorization from './GitProviderAuthorization';

const SAVED_YML = 'format_version: "13"\n';

function loadConfig(branch = 'feature/x') {
  initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch, commitSha: 'sha' });
}

function openProject(gitProvider: string) {
  (window as unknown as { pageProps: unknown }).pageProps = {
    project: { slug: 'my-app', defaultBranch: 'main', gitProvider },
  };
}

describe('GitProviderAuthorization', () => {
  let submit: jest.SpyInstance;
  const submittedForm = () => submit.mock.contexts[0] as HTMLFormElement | undefined;
  const submittedAction = () => new URL(submittedForm()?.action ?? '');

  beforeEach(() => {
    (window as unknown as { env: unknown }).env = { MODE: 'WEBSITE' };
    (window as unknown as { globalProps: unknown }).globalProps = { account: { slug: 'my-workspace' } };
    document.cookie = 'CSRF-TOKEN=csrf-token';
    submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    window.location.hash = '#!/workflows?branch=feature%2Fx';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('on a GitHub App project', () => {
    const redirectTo = () => submittedAction().searchParams.get('redirect_to');

    beforeEach(() => openProject('github-app'));

    it('posts to the GitHub App authorization with the editor page, its route included, to come back to', () => {
      loadConfig();

      GitProviderAuthorization.start();

      const form = submittedForm();
      expect(form?.method).toBe('post');
      expect(submittedAction().pathname).toBe('/users/auth/github-app');
      expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx');
      expect((form?.elements.namedItem('authenticity_token') as HTMLInputElement).value).toBe('csrf-token');
    });

    it('names the loaded branch in the page to come back to when the URL does not', () => {
      window.location.hash = '#!/workflows?workflow_id=primary';
      loadConfig();

      GitProviderAuthorization.start();

      expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows?workflow_id=primary&branch=feature%2Fx');
    });

    it('leaves the page to come back to as it is on the default branch', () => {
      window.location.hash = '#!/workflows';
      loadConfig('main');

      GitProviderAuthorization.start();

      expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows');
    });

    it('offers to authorize GitHub', () => {
      expect(GitProviderAuthorization.isAvailable()).toBe(true);
      expect(GitProviderAuthorization.actionLabel()).toBe('Authorize GitHub');
      expect(GitProviderAuthorization.instruction()).toBe('Authorize the Bitrise GitHub App');
    });
  });

  const ownInstance = (provider: string) => ({ organization_slug: 'my-workspace', provider });

  describe.each([
    ['github', '/users/auth/github', 'GitHub', {}],
    ['gitlab', '/users/auth/gitlab', 'GitLab', {}],
    ['bitbucket', '/users/auth/bitbucket', 'Bitbucket', {}],
    ['gitlab-self-hosted', '/users/auth/gitlab', 'GitLab', ownInstance('gitlab-self-hosted')],
    ['bitbucket-server', '/users/auth/bitbucket_server', 'Bitbucket', ownInstance('bitbucket-server')],
  ])('on a %s project', (gitProvider, connectionPath, providerName, instanceParams) => {
    beforeEach(() => openProject(gitProvider));

    it('posts to the account connection with the full URL of the editor page to come back to', () => {
      loadConfig();

      GitProviderAuthorization.start();

      const form = submittedForm();
      const action = submittedAction();
      expect(form?.method).toBe('post');
      expect(action.pathname).toBe(connectionPath);
      expect(Object.fromEntries(action.searchParams)).toEqual({
        origin: 'http://localhost/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx',
        ...instanceParams,
      });
      expect((form?.elements.namedItem('authenticity_token') as HTMLInputElement).value).toBe('csrf-token');
    });

    it('offers to connect the account', () => {
      expect(GitProviderAuthorization.isAvailable()).toBe(true);
      expect(GitProviderAuthorization.actionLabel()).toBe(`Connect ${providerName}`);
      expect(GitProviderAuthorization.instruction()).toBe(`Connect your ${providerName} account`);
    });
  });

  it.each(['github-self-hosted', 'github-ec-dr', 'gitstream'])(
    'has nothing to start on a %s project',
    (gitProvider) => {
      openProject(gitProvider);
      loadConfig();

      GitProviderAuthorization.start();

      expect(GitProviderAuthorization.isAvailable()).toBe(false);
      expect(submit).not.toHaveBeenCalled();
    },
  );
});
