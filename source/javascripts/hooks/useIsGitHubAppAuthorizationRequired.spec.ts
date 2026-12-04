/**
 * @jest-environment jsdom
 */
import { renderHook } from '@testing-library/react';

import PageProps from '@/core/utils/PageProps';

import useIsGitHubAppAuthorizationRequired from './useIsGitHubAppAuthorizationRequired';

let ciConfigSettings: { usesRepositoryYml: boolean } | undefined;
jest.mock('@/hooks/useCiConfigSettings', () => ({
  useCiConfigSettings: () => ({ data: ciConfigSettings }),
}));

let flags: Record<string, boolean> = {};
jest.mock('@/hooks/useFeatureFlag', () => ({ __esModule: true, default: (key: string) => flags[key] }));

function isRequired(gitProvider: string, user: ReturnType<typeof PageProps.user>, usesRepositoryYml?: boolean) {
  jest.spyOn(PageProps, 'app').mockReturnValue({ slug: 'app-1', name: 'App', gitProvider, usesRepositoryYml });
  jest.spyOn(PageProps, 'user').mockReturnValue(user);
  return renderHook(() => useIsGitHubAppAuthorizationRequired()).result.current;
}

describe('useIsGitHubAppAuthorizationRequired', () => {
  const unauthorizedUser = { isGitProviderAuthorized: false };

  beforeEach(() => {
    ciConfigSettings = { usesRepositoryYml: true };
    flags = { 'enable-wfe-push-as-user': true, 'enable-branch-switching': true };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is required for a GitHub App project whose user has not authorized the app', () => {
    expect(isRequired('github-app', unauthorizedUser)).toBe(true);
  });

  it('is not required once the user has authorized the app', () => {
    expect(isRequired('github-app', { isGitProviderAuthorized: true })).toBe(false);
  });

  it('is not required when the website does not say whether the user has authorized the app', () => {
    expect(isRequired('github-app', undefined)).toBe(false);
  });

  it('is not required on another provider', () => {
    expect(isRequired('github', unauthorizedUser)).toBe(false);
  });

  it('is not required for a config stored on Bitrise', () => {
    ciConfigSettings = { usesRepositoryYml: false };

    expect(isRequired('github-app', unauthorizedUser)).toBe(false);
  });

  it('is required before the config settings load when the page says the config is in the repository', () => {
    ciConfigSettings = undefined;

    expect(isRequired('github-app', unauthorizedUser, true)).toBe(true);
  });

  it('is not required before the config settings load when the page does not say where the config is', () => {
    ciConfigSettings = undefined;

    expect(isRequired('github-app', unauthorizedUser)).toBe(false);
  });

  it('follows the config settings over the page once they load', () => {
    ciConfigSettings = { usesRepositoryYml: false };

    expect(isRequired('github-app', unauthorizedUser, true)).toBe(false);
  });

  it.each(['enable-wfe-push-as-user', 'enable-branch-switching'])('is not required with %s off', (flag) => {
    flags[flag] = false;

    expect(isRequired('github-app', unauthorizedUser)).toBe(false);
  });
});
