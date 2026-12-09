import { bitriseYmlStore } from '@/core/stores/BitriseYmlStore';
import { searchParamsFromLocation } from '@/core/utils/CommonUtils';
import GlobalProps from '@/core/utils/GlobalProps';
import PageProps from '@/core/utils/PageProps';
import postRedirect from '@/core/utils/postRedirect';
import WindowUtils from '@/core/utils/WindowUtils';

const GITHUB_APP = 'github-app';
const GITHUB_APP_AUTHORIZATION_PATH = '/users/auth/github-app';

/** Where the website connects the user's own account, for the providers a push can go out as the user on. */
const ACCOUNT_CONNECTION_PATHS: Record<string, string | undefined> = {
  github: '/users/auth/github',
  gitlab: '/users/auth/gitlab',
  'gitlab-self-hosted': '/users/auth/gitlab',
  bitbucket: '/users/auth/bitbucket',
  'bitbucket-server': '/users/auth/bitbucket_server',
};

/** These connect to the instance of the project's workspace, which the website finds by the workspace. */
const SELF_HOSTED_PROVIDERS = ['gitlab-self-hosted', 'bitbucket-server'];

const PROVIDER_NAMES = ['GitHub', 'GitLab', 'Bitbucket'];

function gitProvider() {
  return PageProps.app()?.gitProvider ?? '';
}

function isGitHubApp() {
  return gitProvider() === GITHUB_APP;
}

/** Whether the project's provider has a way for the user to authorize pushes under their own account. */
function isAvailable() {
  return isGitHubApp() || ACCOUNT_CONNECTION_PATHS[gitProvider()] !== undefined;
}

function providerName() {
  return PROVIDER_NAMES.find((name) => gitProvider().startsWith(name.toLowerCase())) ?? 'your Git provider';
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
  if (isGitHubApp()) {
    postRedirect(`${GITHUB_APP_AUTHORIZATION_PATH}?${new URLSearchParams({ redirect_to: returnPath() })}`);
    return;
  }

  const connectionPath = ACCOUNT_CONNECTION_PATHS[gitProvider()];
  if (!connectionPath) {
    return;
  }

  const params = new URLSearchParams({ origin: `${WindowUtils.location().origin}${returnPath()}` });
  if (SELF_HOSTED_PROVIDERS.includes(gitProvider())) {
    params.set('organization_slug', GlobalProps.workspaceSlug());
    params.set('provider', gitProvider());
  }

  postRedirect(`${connectionPath}?${params}`);
}

export default {
  actionLabel,
  isAvailable,
  isGitHubApp,
  providerName,
  start,
};
