/**
 * @jest-environment jsdom
 */
import { renderHook } from '@testing-library/react';

import PageProps from '@/core/utils/PageProps';

import useExpectedPushRefusal from './useExpectedPushRefusal';

let ciConfigSettings: { usesRepositoryYml: boolean } | undefined;
jest.mock('@/hooks/useCiConfigSettings', () => ({
  useCiConfigSettings: () => ({ data: ciConfigSettings }),
}));

let flags: Record<string, boolean> = {};
jest.mock('@/hooks/useFeatureFlag', () => ({ __esModule: true, default: (key: string) => flags[key] }));

function expectedRefusal(
  gitProvider: string | undefined,
  user: ReturnType<typeof PageProps.user>,
  usesRepositoryYml?: boolean,
) {
  jest.spyOn(PageProps, 'app').mockReturnValue({ slug: 'app-1', name: 'App', gitProvider, usesRepositoryYml });
  jest.spyOn(PageProps, 'user').mockReturnValue(user);
  return renderHook(() => useExpectedPushRefusal()).result.current;
}

describe('useExpectedPushRefusal', () => {
  const unauthorizedUser = { hasGitProviderIdentity: false };

  beforeEach(() => {
    ciConfigSettings = { usesRepositoryYml: true };
    flags = { 'enable-wfe-push-as-user': true, 'enable-branch-switching': true };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each(['github-app', 'github', 'gitlab', 'gitlab-self-hosted', 'bitbucket', 'bitbucket-server'])(
    'expects the authorization to be asked for on a %s project whose user has not authorized',
    (gitProvider) => {
      expect(expectedRefusal(gitProvider, unauthorizedUser)).toBe('provider_reauth_required');
    },
  );

  it('expects nothing once the user has authorized', () => {
    expect(expectedRefusal('github-app', { hasGitProviderIdentity: true })).toBeUndefined();
  });

  it('expects nothing when the website does not say whether the user has authorized', () => {
    expect(expectedRefusal('github-app', undefined)).toBeUndefined();
  });

  it.each(['github-self-hosted', 'github-ec-dr', 'gitstream'])(
    'expects the push to be unsupported on a %s project, whoever the user is',
    (gitProvider) => {
      expect(expectedRefusal(gitProvider, { hasGitProviderIdentity: true })).toBe('push_as_user_unsupported');
    },
  );

  it.each([undefined, ''])('expects the push to be unsupported on a project without a provider (%p)', (gitProvider) => {
    expect(expectedRefusal(gitProvider, unauthorizedUser)).toBe('push_as_user_unsupported');
  });

  it.each(['github-app', 'github-self-hosted'])('expects nothing for a %s config stored on Bitrise', (gitProvider) => {
    ciConfigSettings = { usesRepositoryYml: false };

    expect(expectedRefusal(gitProvider, unauthorizedUser)).toBeUndefined();
  });

  it('expects the refusal before the config settings load when the page says the config is in the repository', () => {
    ciConfigSettings = undefined;

    expect(expectedRefusal('github-app', unauthorizedUser, true)).toBe('provider_reauth_required');
  });

  it('expects nothing before the config settings load when the page does not say where the config is', () => {
    ciConfigSettings = undefined;

    expect(expectedRefusal('github-app', unauthorizedUser)).toBeUndefined();
  });

  it('follows the config settings over the page once they load', () => {
    ciConfigSettings = { usesRepositoryYml: false };

    expect(expectedRefusal('github-app', unauthorizedUser, true)).toBeUndefined();
  });

  describe.each(['enable-wfe-push-as-user', 'enable-branch-switching'])('with %s off', (flag) => {
    it.each(['github-app', 'gitlab', 'github-self-hosted'])('expects nothing on a %s project', (gitProvider) => {
      flags[flag] = false;

      expect(expectedRefusal(gitProvider, unauthorizedUser)).toBeUndefined();
    });
  });
});
