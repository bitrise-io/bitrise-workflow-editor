import GitProviderAuthorization from '@/core/utils/GitProviderAuthorization';
import PageProps from '@/core/utils/PageProps';
import { useCiConfigSettings } from '@/hooks/useCiConfigSettings';
import useFeatureFlag from '@/hooks/useFeatureFlag';
import { PushRefusal } from '@/hooks/usePushBranch';

/**
 * Why a push would be refused, as far as the page already tells: a push goes out as the user, who hasn't
 * authorized on the project's provider yet, or whose provider has no way to. Save offers the manual update
 * instead. Without `project.gitProvider` and `user.hasGitProviderIdentity` in the page props nothing is expected,
 * so Save opens the push dialog and no ribbon shows.
 */
const useExpectedPushRefusal = (): PushRefusal | undefined => {
  const isPushAsUserEnabled = useFeatureFlag('enable-wfe-push-as-user');
  const isBranchSwitchingEnabled = useFeatureFlag('enable-branch-switching');
  const { data: ciConfigSettings } = useCiConfigSettings();
  // The page prop answers before the settings load, the settings follow a storage switch made in the editor.
  const usesRepositoryYml = ciConfigSettings?.usesRepositoryYml ?? PageProps.app()?.usesRepositoryYml;

  if (
    !isPushAsUserEnabled ||
    !isBranchSwitchingEnabled ||
    usesRepositoryYml !== true ||
    !PageProps.app()?.gitProvider
  ) {
    return undefined;
  }

  if (!GitProviderAuthorization.isAvailable()) {
    return 'push_as_user_unsupported';
  }

  return PageProps.user()?.hasGitProviderIdentity === false ? 'provider_reauth_required' : undefined;
};

export default useExpectedPushRefusal;
