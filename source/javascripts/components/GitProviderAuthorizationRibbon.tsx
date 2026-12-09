import { BitkitRibbon } from '@bitrise/bitkit-v2';
import { useLocalStorage } from 'usehooks-ts';

import GitProviderAuthorization from '@/core/utils/GitProviderAuthorization';
import GlobalProps from '@/core/utils/GlobalProps';
import PageProps from '@/core/utils/PageProps';
import useExpectedPushRefusal from '@/hooks/useExpectedPushRefusal';

export const dismissedStorageKey = () =>
  `${PageProps.app()?.gitProvider}-authorization-ribbon-dismissed:${GlobalProps.userSlug()}`;

const GitProviderAuthorizationRibbon = () => {
  const isAuthorizationRequired = useExpectedPushRefusal() === 'provider_reauth_required';
  const [isDismissed, setIsDismissed] = useLocalStorage(dismissedStorageKey(), false);

  if (!isAuthorizationRequired || isDismissed) {
    return null;
  }

  const providerName = GitProviderAuthorization.providerName();

  return (
    <BitkitRibbon
      action={{ label: GitProviderAuthorization.actionLabel(), onClick: () => GitProviderAuthorization.start() }}
      onDismiss={() => setIsDismissed(true)}
      data-clarity-unmask="true"
    >
      {GitProviderAuthorization.isGitHubApp()
        ? 'Authorize the Bitrise GitHub App'
        : `Connect your ${providerName} account`}{' '}
      to save straight to {providerName}. The editor pushes your changes under your {providerName} account.
    </BitkitRibbon>
  );
};

export default GitProviderAuthorizationRibbon;
