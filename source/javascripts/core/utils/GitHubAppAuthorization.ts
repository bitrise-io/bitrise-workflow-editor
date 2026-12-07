import { bitriseYmlStore } from '@/core/stores/BitriseYmlStore';
import { searchParamsFromLocation } from '@/core/utils/CommonUtils';
import PageProps from '@/core/utils/PageProps';
import postRedirect from '@/core/utils/postRedirect';
import WindowUtils from '@/core/utils/WindowUtils';

const AUTHORIZATION_PATH = '/users/auth/github-app';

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

/** Sends the whole page through GitHub's authorization of the Bitrise GitHub App and back to this editor page. */
function start() {
  postRedirect(`${AUTHORIZATION_PATH}?${new URLSearchParams({ redirect_to: returnPath() })}`);
}

export default {
  start,
};
