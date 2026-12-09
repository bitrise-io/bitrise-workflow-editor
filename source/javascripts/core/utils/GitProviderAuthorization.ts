import { bitriseYmlStore } from '@/core/stores/BitriseYmlStore';
import { searchParamsFromLocation } from '@/core/utils/CommonUtils';
import GlobalProps from '@/core/utils/GlobalProps';
import PageProps from '@/core/utils/PageProps';
import postRedirect from '@/core/utils/postRedirect';
import WindowUtils from '@/core/utils/WindowUtils';

const GITHUB_APP = 'github-app';

type Provider = {
  name: string;
  /** Where the website authorizes the user's own account. */
  authorizationPath: string;
  /** The account is on the workspace's own instance, which the website finds by the workspace. */
  isSelfHosted?: boolean;
};

/** The providers a push can go out as the user on. */
const PROVIDERS: Record<string, Provider | undefined> = {
  [GITHUB_APP]: { name: 'GitHub', authorizationPath: '/users/auth/github-app' },
  github: { name: 'GitHub', authorizationPath: '/users/auth/github' },
  gitlab: { name: 'GitLab', authorizationPath: '/users/auth/gitlab' },
  'gitlab-self-hosted': { name: 'GitLab', authorizationPath: '/users/auth/gitlab', isSelfHosted: true },
  bitbucket: { name: 'Bitbucket', authorizationPath: '/users/auth/bitbucket' },
  'bitbucket-server': { name: 'Bitbucket', authorizationPath: '/users/auth/bitbucket_server', isSelfHosted: true },
};

function gitProvider() {
  return PageProps.app()?.gitProvider ?? '';
}

function isGitHubApp() {
  return gitProvider() === GITHUB_APP;
}

/** Whether the project's provider has a way for the user to authorize pushes under their own account. */
function isAvailable() {
  return PROVIDERS[gitProvider()] !== undefined;
}

function providerName() {
  return PROVIDERS[gitProvider()]?.name ?? 'Git';
}

function actionLabel() {
  return isGitHubApp() ? 'Authorize GitHub' : `Connect ${providerName()}`;
}

/** The editor page as it is now, naming the branch the config was loaded from when the URL doesn't. */
function returnPath() {
  const { pathname, search, hash } = WindowUtils.location();
  const { configBranch } = bitriseYmlStore.getState();
  const [route] = hash.split('?');
  const hashParams = new URLSearchParams(searchParamsFromLocation(hash));
  const urlBranch = hashParams.get('branch') ?? PageProps.app()?.defaultBranch;

  if (configBranch && configBranch !== urlBranch) {
    hashParams.set('branch', configBranch);
  }

  return `${pathname}${search}${hashParams.size > 0 ? `${route}?${hashParams}` : route}`;
}

/** Sends the whole page through the provider's authorization and back to this editor page. */
function start() {
  const provider = PROVIDERS[gitProvider()];
  if (!provider) {
    return;
  }

  // The GitHub App authorization comes back to a path, the OAuth callback to a full URL.
  const params = new URLSearchParams(
    isGitHubApp() ? { redirect_to: returnPath() } : { origin: `${WindowUtils.location().origin}${returnPath()}` },
  );
  if (provider.isSelfHosted) {
    params.set('organization_slug', GlobalProps.workspaceSlug());
    params.set('provider', gitProvider());
  }

  postRedirect(`${provider.authorizationPath}?${params}`);
}

export default {
  actionLabel,
  isAvailable,
  isGitHubApp,
  providerName,
  start,
};
