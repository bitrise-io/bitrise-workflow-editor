import PageProps from '@/core/utils/PageProps';
import { useCiConfigSettings } from '@/hooks/useCiConfigSettings';
import useFeatureFlag from '@/hooks/useFeatureFlag';

/**
 * Whether the editor can't push yet: a push goes out as the user, who hasn't authorized the Bitrise GitHub App,
 * so Save offers the manual update instead. Without `user.hasGitProviderIdentity` in the page props it is false,
 * so Save opens the push dialog and no ribbon shows.
 */
const useIsGitHubAppAuthorizationRequired = () => {
  const isPushAsUserEnabled = useFeatureFlag('enable-wfe-push-as-user');
  const isBranchSwitchingEnabled = useFeatureFlag('enable-branch-switching');
  const { data: ciConfigSettings } = useCiConfigSettings();
  // The page prop answers before the settings load, the settings follow a storage switch made in the editor.
  const usesRepositoryYml = ciConfigSettings?.usesRepositoryYml ?? PageProps.app()?.usesRepositoryYml;
  return (
    isPushAsUserEnabled &&
    isBranchSwitchingEnabled &&
    usesRepositoryYml === true &&
    PageProps.app()?.gitProvider === 'github-app' &&
    PageProps.user()?.hasGitProviderIdentity === false
  );
};

export default useIsGitHubAppAuthorizationRequired;
