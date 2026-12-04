/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "http://localhost/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx"}
 */
import { datadogRum } from '@datadog/browser-rum';

import { TreeNode } from '@/core/models/Tree';
import {
  bitriseYmlStore,
  getFileYmlString,
  getYmlString,
  initializeBitriseYmlDocument,
  initializeModularConfig,
  isFileDirty,
  updateBitriseYmlDocumentByString,
  updateFileDocumentByString,
} from '@/core/stores/BitriseYmlStore';

import GitHubAppAuthorization from './GitHubAppAuthorization';

jest.mock('@datadog/browser-rum', () => ({ datadogRum: { addError: jest.fn() } }));

const DRAFT_STORAGE_KEY = 'wfe-github-app-authorization-draft';
const SAVED_YML = 'format_version: "13"\n';
const EDITED_YML = 'format_version: "13"\nworkflows:\n  edited: {}\n';

function node(nodeId: string, overrides: Partial<TreeNode> = {}): TreeNode {
  return {
    nodeId,
    path: `${nodeId}.yml`,
    contents: `workflows:\n  ${nodeId}: {}\n`,
    source: null,
    commitSha: 'sha',
    editable: true,
    includes: [],
    ...overrides,
  };
}

function initModular(commitSha: string) {
  initializeModularConfig({
    root: node('root', { path: 'bitrise.yml', contents: SAVED_YML, includes: [node('child-a'), node('child-b')] }),
    branch: 'feature/x',
    commitSha,
  });
}

// What the browser fires when Back from GitHub restores the page from the back/forward cache.
const comeBackFromBackForwardCache = () => window.dispatchEvent(new Event('pageshow'));

describe('GitHubAppAuthorization', () => {
  let submit: jest.SpyInstance;
  const submittedForm = () => submit.mock.contexts[0] as HTMLFormElement | undefined;

  beforeEach(() => {
    (window as unknown as { env: unknown }).env = { MODE: 'WEBSITE' };
    (window as unknown as { pageProps: unknown }).pageProps = { project: { slug: 'my-app' } };
    document.cookie = 'CSRF-TOKEN=csrf-token';
    submit = jest.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    sessionStorage.clear();
  });

  afterEach(() => {
    comeBackFromBackForwardCache();
    jest.restoreAllMocks();
  });

  describe('start', () => {
    it('posts to the GitHub App authorization with the editor page, its route included, to come back to', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });

      GitHubAppAuthorization.start();

      const form = submittedForm();
      const action = new URL(form?.action ?? '');
      expect(form?.method).toBe('post');
      expect(action.pathname).toBe('/users/auth/github-app');
      expect(action.searchParams.get('redirect_to')).toBe('/app/my-app/workflow_editor#!/workflows?branch=feature%2Fx');
      expect((form?.elements.namedItem('authenticity_token') as HTMLInputElement).value).toBe('csrf-token');
    });

    it('keeps nothing without edits', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });

      GitHubAppAuthorization.start();

      expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
    });

    it('turns the leave prompt off once the edits are kept', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });
      updateBitriseYmlDocumentByString(EDITED_YML);

      GitHubAppAuthorization.start();

      expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).not.toBeNull();
      expect(GitHubAppAuthorization.isLeaving()).toBe(true);
    });

    it('still leaves for GitHub when the edits cannot be kept, with the leave prompt on and the failure reported', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });
      updateBitriseYmlDocumentByString(EDITED_YML);
      const quotaError = new Error('QuotaExceededError');
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw quotaError;
      });

      GitHubAppAuthorization.start();

      expect(submit).toHaveBeenCalledTimes(1);
      expect(GitHubAppAuthorization.isLeaving()).toBe(false);
      expect(datadogRum.addError).toHaveBeenCalledWith(quotaError, { source: 'github-app-authorization-draft' });
    });

    it('drops the kept edits when Back from GitHub restores the page as it was', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });
      updateBitriseYmlDocumentByString(EDITED_YML);
      GitHubAppAuthorization.start();

      comeBackFromBackForwardCache();

      expect(GitHubAppAuthorization.isLeaving()).toBe(false);
      expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
      expect(getYmlString()).toBe(EDITED_YML);
    });
  });

  describe('a single-file config', () => {
    it('comes back with the edits on the commit they were made on', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });
      updateBitriseYmlDocumentByString(EDITED_YML);
      GitHubAppAuthorization.start();

      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'moved' });
      GitHubAppAuthorization.restoreDraft();

      expect(getYmlString()).toBe(EDITED_YML);
      expect(getYmlString('savedYmlDocument')).toBe(SAVED_YML);
      expect(bitriseYmlStore.getState().configCommitSha).toBe('base');
      expect(GitHubAppAuthorization.hasRestoredDraft()).toBe(true);
      expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
    });

    it('drops the edits when another branch loads', () => {
      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'feature/x', commitSha: 'base' });
      updateBitriseYmlDocumentByString(EDITED_YML);
      GitHubAppAuthorization.start();

      initializeBitriseYmlDocument({ ymlString: SAVED_YML, version: '', branch: 'main', commitSha: 'other' });
      GitHubAppAuthorization.restoreDraft();

      expect(getYmlString()).toBe(SAVED_YML);
      expect(bitriseYmlStore.getState().configCommitSha).toBe('other');
      expect(sessionStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
    });
  });

  describe('a modular config', () => {
    it('keeps only the edited files and puts them back by node id', () => {
      initModular('base');
      updateFileDocumentByString('child-a', EDITED_YML);
      GitHubAppAuthorization.start();

      expect(Object.keys(JSON.parse(sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? '{}').files)).toEqual(['child-a']);

      initModular('moved');
      GitHubAppAuthorization.restoreDraft();

      const { files, configCommitSha, hasChanges } = bitriseYmlStore.getState();
      expect(getFileYmlString('child-a')).toBe(EDITED_YML);
      expect(isFileDirty(files['child-b'])).toBe(false);
      expect(configCommitSha).toBe('base');
      expect(hasChanges).toBe(true);
    });
  });
});
