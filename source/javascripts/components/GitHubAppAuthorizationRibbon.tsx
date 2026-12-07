import { BitkitRibbon } from '@bitrise/bitkit-v2';
import { useLocalStorage } from 'usehooks-ts';

import GitHubAppAuthorization from '@/core/utils/GitHubAppAuthorization';
import GlobalProps from '@/core/utils/GlobalProps';
import useIsGitHubAppAuthorizationRequired from '@/hooks/useIsGitHubAppAuthorizationRequired';

export const dismissedStorageKey = () => `github-app-authorization-ribbon-dismissed:${GlobalProps.userSlug()}`;

const GitHubAppAuthorizationRibbon = () => {
  const isAuthorizationRequired = useIsGitHubAppAuthorizationRequired();
  const [isDismissed, setIsDismissed] = useLocalStorage(dismissedStorageKey(), false);

  if (!isAuthorizationRequired || isDismissed) {
    return null;
  }

  return (
    <BitkitRibbon
      action={{ label: 'Authorize GitHub', onClick: () => GitHubAppAuthorization.start() }}
      onDismiss={() => setIsDismissed(true)}
      data-clarity-unmask="true"
    >
      Authorize the Bitrise GitHub App to save straight to GitHub. The editor pushes your changes under your GitHub
      account.
    </BitkitRibbon>
  );
};

export default GitHubAppAuthorizationRibbon;
