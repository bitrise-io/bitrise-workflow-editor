import PageProps from '@/core/utils/PageProps';
import { useCiConfigSettings } from '@/hooks/useCiConfigSettings';
import useFeatureFlag from '@/hooks/useFeatureFlag';

/**
 * Whether saving has to send the user through GitHub first: a push goes out as the user, who hasn't
 * authorized the Bitrise GitHub App yet. A website that doesn't send `user.isGitProviderAuthorized` keeps
 * the old flow.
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
    PageProps.user()?.isGitProviderAuthorized === false
  );
};

export default useIsGitHubAppAuthorizationRequired;
