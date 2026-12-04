import { datadogRum } from '@datadog/browser-rum';
import { mapValues, pickBy } from 'es-toolkit';

import {
  bitriseYmlStore,
  getFileYmlString,
  getYmlString,
  isFileDirty,
  updateBitriseYmlDocumentByString,
  updateFileDocumentByString,
} from '@/core/stores/BitriseYmlStore';
import PageProps from '@/core/utils/PageProps';
import postRedirect from '@/core/utils/postRedirect';
import WindowUtils from '@/core/utils/WindowUtils';

const DRAFT_STORAGE_KEY = 'wfe-github-app-authorization-draft';
const AUTHORIZATION_PATH = '/users/auth/github-app';

type Draft = {
  appSlug: string;
  branch?: string;
  commitSha?: string;
  bitriseYml?: string;
  files?: Record<string, string>;
};

let isLeaving = false;
let hasRestoredDraft = false;

function collectDraft(): Draft {
  const { tree, files, configBranch, configCommitSha } = bitriseYmlStore.getState();
  const draft: Draft = { appSlug: PageProps.appSlug(), branch: configBranch, commitSha: configCommitSha };

  if (!tree) {
    return { ...draft, bitriseYml: getYmlString() };
  }

  return { ...draft, files: mapValues(pickBy(files, isFileDirty), (_, nodeId) => getFileYmlString(nodeId)) };
}

function takeDraft(): Draft | undefined {
  try {
    const stored = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    return stored ? JSON.parse(stored) : undefined;
  } catch {
    return undefined;
  }
}

function keepDraft() {
  const draft = JSON.stringify(collectDraft());

  try {
    sessionStorage.setItem(DRAFT_STORAGE_KEY, draft);
    isLeaving = true;
  } catch (error) {
    // Starting over after authorizing beats not being able to authorize at all, and the leave prompt still
    // warns that the edits go.
    datadogRum.addError(error, { source: 'github-app-authorization-draft' });
  }
}

function cancelLeaving() {
  isLeaving = false;
  takeDraft();
}

/** Keeps the unsaved edits in the tab, then sends the whole page through GitHub's authorization and back here. */
function start() {
  if (bitriseYmlStore.getState().hasChanges) {
    keepDraft();
  }

  // Back from GitHub can bring this page back from the back/forward cache, edits still in place.
  window.addEventListener('pageshow', cancelLeaving, { once: true });

  const { pathname, search, hash } = WindowUtils.location();
  const params = new URLSearchParams({ redirect_to: `${pathname}${search}${hash}` });
  postRedirect(`${AUTHORIZATION_PATH}?${params}`);
}

/**
 * Puts back the edits `start` kept, once the config they were made on is loaded again. The draft is
 * removed whether it applies or not. The base commit stays the one the edits were made on, so a branch
 * that moved during the round trip ends in the merge dialog instead of overwriting the new commits.
 */
function restoreDraft() {
  const draft = takeDraft();
  const { tree, configBranch } = bitriseYmlStore.getState();

  if (!draft || draft.appSlug !== PageProps.appSlug() || draft.branch !== configBranch) {
    return;
  }

  if (tree && draft.files) {
    Object.entries(draft.files).forEach(([nodeId, ymlString]) => updateFileDocumentByString(nodeId, ymlString));
  } else if (!tree && draft.bitriseYml !== undefined) {
    updateBitriseYmlDocumentByString(draft.bitriseYml);
  } else {
    return;
  }

  bitriseYmlStore.setState({ configCommitSha: draft.commitSha });
  hasRestoredDraft = true;
}

export default {
  start,
  restoreDraft,
  hasRestoredDraft: () => hasRestoredDraft,
  isLeaving: () => isLeaving,
};
