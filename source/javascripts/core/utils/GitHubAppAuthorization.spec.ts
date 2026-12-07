/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "http://localhost/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx"}
 */
import { initializeBitriseYmlDocument } from '@/core/stores/BitriseYmlStore';

import GitHubAppAuthorization from './GitHubAppAuthorization';

const SAVED_YML = 'format_version: "13"\n';

function loadConfig(branch = 'feature/x') {
  initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch, commitSha: 'sha' });
}

describe('GitHubAppAuthorization', () => {
  let submit: jest.SpyInstance;
  const submittedForm = () => submit.mock.contexts[0] as HTMLFormElement | undefined;
  const redirectTo = () => new URL(submittedForm()?.action ?? '').searchParams.get('redirect_to');

  beforeEach(() => {
    (window as unknown as { env: unknown }).env = { MODE: 'WEBSITE' };
    (window as unknown as { pageProps: unknown }).pageProps = { project: { slug: 'my-app', defaultBranch: 'main' } };
    document.cookie = 'CSRF-TOKEN=csrf-token';
    submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    window.location.hash = '#!/workflows?branch=feature%2Fx';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts to the GitHub App authorization with the editor page, its route included, to come back to', () => {
    loadConfig();

    GitHubAppAuthorization.start();

    const form = submittedForm();
    const action = new URL(form?.action ?? '');
    expect(form?.method).toBe('post');
    expect(action.pathname).toBe('/users/auth/github-app');
    expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx');
    expect((form?.elements.namedItem('authenticity_token') as HTMLInputElement).value).toBe('csrf-token');
  });

  it('names the loaded branch in the page to come back to when the URL does not', () => {
    window.location.hash = '#!/workflows?workflow_id=primary';
    loadConfig();

    GitHubAppAuthorization.start();

    expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows?workflow_id=primary&branch=feature%2Fx');
  });

  it('leaves the page to come back to as it is on the default branch', () => {
    window.location.hash = '#!/workflows';
    loadConfig('main');

    GitHubAppAuthorization.start();

    expect(redirectTo()).toBe('/app/my-app/workflow_editor#!/workflows');
  });
});
