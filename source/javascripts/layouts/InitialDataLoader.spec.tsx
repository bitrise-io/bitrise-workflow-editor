/**
 * @jest-environment jsdom
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { ComponentType, ReactNode, StrictMode } from 'react';

import { ClientError } from '@/core/api/client';
import { GetConfigResponse, TreeNode } from '@/core/models/Tree';
import { bitriseYmlStore, getFileYmlString, MERGED_CONFIG_NODE_ID } from '@/core/stores/BitriseYmlStore';
import GitHubAppAuthorization from '@/core/utils/GitHubAppAuthorization';
import PageProps from '@/core/utils/PageProps';
import RuntimeUtils from '@/core/utils/RuntimeUtils';
import useSelectedWorkflow from '@/hooks/useSelectedWorkflow';
import MainLayout from '@/layouts/MainLayout';

import InitialDataLoader from './InitialDataLoader';

/**
 * Stands in for a routed page: it reads the selected workflow exactly the way the real pages do.
 * It is deliberately NOT lazy, so it mounts in the same commit as the loader's bootstrap effect —
 * the sequencing a branch reload (or any already-loaded route chunk) really produces, and the one
 * in which passive effects run child-first.
 */
const probeRenders: Array<{ storeWasBootstrapped: boolean; selectedWorkflowId: string }> = [];
function WorkflowsPageProbe() {
  const [selectedWorkflowId] = useSelectedWorkflow();
  probeRenders.push({
    storeWasBootstrapped: Boolean(bitriseYmlStore.getState().tree),
    selectedWorkflowId,
  });
  return <div data-testid="selected-workflow">{selectedWorkflowId}</div>;
}

// The real route table is lazy (and pulls the whole page graph); swap in the probe as the workflows page.
jest.mock('@/routes', () => ({
  ...jest.requireActual('@/routes'),
  preloadRoutes: jest.fn(),
  routes: [{ path: '/workflows', component: WorkflowsPageProbe }],
}));

// `wouter` ships untransformed ESM, and its matching isn't what's under test — the router is reduced
// to "render the route" so the real gate (MainLayout's `isConfigLoading` branch, fed by the loader's
// context value) is the only thing deciding whether the page mounts.
jest.mock('wouter', () => ({
  __esModule: true,
  Router: ({ children }: { children?: ReactNode }) => <>{children}</>,
  Switch: ({ children }: { children?: ReactNode }) => <>{children}</>,
  Route: ({ component: Component }: { component: ComponentType }) => <Component />,
  Redirect: () => null,
}));

// Chrome that isn't part of the gating decision.
jest.mock('@/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/Navigation', () => ({ __esModule: true, default: () => null }));
jest.mock('@/pages/YmlPage/components/OpenFileTabs/OpenFileTabs', () => ({ __esModule: true, default: () => null }));
jest.mock('@chakra-ui/react/box', () => ({ Box: ({ children }: { children?: ReactNode }) => <div>{children}</div> }));
jest.mock('@chakra-ui/react/text', () => ({
  Text: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}));
jest.mock('@/pages/SecretsPage/SecretsPage', () => ({ __esModule: true, default: () => <div>Secrets page</div> }));

// The v2 barrel re-exports a markdown component whose ESM dependency tree doesn't belong in this
// test. Toasts are captured so the
// branch-load notifications stay assertable.
const createBitkitToastMock = jest.fn();
jest.mock('@bitrise/bitkit-v2', () => ({
  createBitkitToast: (...args: unknown[]) => createBitkitToastMock(...args),
  dismissBitkitToast: jest.fn(),
  rem: (px: number) => `${px / 16}rem`,
}));

jest.mock('@datadog/browser-rum', () => ({ datadogRum: { addError: jest.fn(), addAction: jest.fn() } }));
jest.mock('@/core/analytics/ConfigManagementAnalytics', () => ({ trackConfigBranchLoaded: jest.fn() }));
// The real module reads `window.env` on load, which Jest doesn't have.
jest.mock('@/core/analytics/SegmentBaseTracking', () => ({ segmentTrack: jest.fn() }));
jest.mock('@/hooks/useYmlLanguageServices', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/hooks/useCloseAIDrawer', () => ({ __esModule: true, default: jest.fn() }));

type TreeQuery = {
  data?: GetConfigResponse;
  error: { status?: number; statusText?: string; message?: string } | null;
  refetch: jest.Mock;
};
let treeQuery: TreeQuery = { data: undefined, error: null, refetch: jest.fn() };
jest.mock('@/hooks/useCiConfigTree', () => ({ useGetCiConfigTree: () => treeQuery }));
jest.mock('@/hooks/useCiConfig', () => ({
  useGetCiConfig: () => ({ data: undefined, error: null, isLoading: false, refetch: jest.fn() }),
}));

// The bootstrap merge (`POST /config/merge`) — the loader's fallback when the tree endpoint didn't
// carry one. `useMergedConfigSync` reaches the same function, so this covers both callers.
const getMergedConfigMock = jest.fn();
jest.mock('@/core/api/BitriseYmlApi', () => ({
  __esModule: true,
  default: { getMergedConfig: (...args: unknown[]) => getMergedConfigMock(...args) },
}));

let ymlSettingsQuery: { data?: { usesRepositoryYml: boolean }; isPending: boolean } = {
  data: { usesRepositoryYml: true },
  isPending: false,
};
jest.mock('@/hooks/useCiConfigSettings', () => ({ useCiConfigSettings: () => ymlSettingsQuery }));
jest.mock('@/hooks/useFeatureFlag', () => ({ __esModule: true, default: () => true }));

function node(nodeId: string, contents: string, includes: TreeNode[] = []): TreeNode {
  return { nodeId, path: `${nodeId}.yml`, contents, source: null, commitSha: 'sha', editable: true, includes };
}

const MERGED_YML = 'workflows:\n  root-wf: {}\n  module-only: {}\n';

/** A modular tree whose `module-only` workflow exists ONLY in an included file, never in the root. */
function modularConfig(branch: string): GetConfigResponse {
  return {
    root: node('root', 'workflows:\n  root-wf: {}\n', [node('module', 'workflows:\n  module-only: {}\n')]),
    mergedYml: MERGED_YML,
    branch,
  };
}

/** The same tree as the backend sends it when it couldn't merge at bootstrap. */
function modularConfigWithoutMerge(branch: string): GetConfigResponse {
  return { ...modularConfig(branch), mergedYml: undefined };
}

function renderApp() {
  return render(
    <InitialDataLoader>
      <MainLayout />
    </InitialDataLoader>,
  );
}

/** Announce a hash change the way the browser does, so the search-param readers pick it up. */
function navigateTo(hash: string) {
  act(() => {
    window.parent.location.hash = hash;
    window.parent.dispatchEvent(new Event('hashchange'));
  });
}

describe('InitialDataLoader', () => {
  beforeEach(() => {
    probeRenders.length = 0;
    createBitkitToastMock.mockClear();
    treeQuery = { data: undefined, error: null, refetch: jest.fn() };
    ymlSettingsQuery = { data: { usesRepositoryYml: true }, isPending: false };
    jest.spyOn(PageProps, 'appSlug').mockReturnValue('app-1');
    jest.spyOn(RuntimeUtils, 'isProduction').mockReturnValue(false);
    jest.spyOn(RuntimeUtils, 'isWebsiteMode').mockReturnValue(false);
    getMergedConfigMock.mockReset();
    bitriseYmlStore.setState({ tree: undefined, files: {}, selectedNodeId: undefined, openTabs: [] });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps routes unmounted while the config is still loading', () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';

    renderApp();

    expect(screen.queryByTestId('selected-workflow')).toBeNull();
    expect(probeRenders).toHaveLength(0);
    // Nothing has touched the URL, so the id is still there for the bootstrap to resolve.
    expect(window.parent.location.hash).toContain('workflow_id=module-only');
  });

  it('never lets a route render against an un-bootstrapped store, so a module-only id survives', () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';
    const { rerender } = renderApp();

    // The query resolves. Routes mount in the same commit the bootstrap effect runs in — passive
    // effects run child-first, so an ungated page would validate `module-only` against an empty
    // store, find nothing, and strip it from the URL before the bootstrap ever read it.
    treeQuery = { data: modularConfig('main'), error: null, refetch: jest.fn() };
    rerender(
      <InitialDataLoader>
        <MainLayout />
      </InitialDataLoader>,
    );

    expect(probeRenders.length).toBeGreaterThan(0);
    expect(probeRenders.every((r) => r.storeWasBootstrapped)).toBe(true);
    expect(probeRenders[0].selectedWorkflowId).toBe('module-only');
    expect(screen.getByTestId('selected-workflow').textContent).toBe('module-only');
    expect(window.parent.location.hash).toContain('workflow_id=module-only');
    // Bootstrap opened the merged view, the one tab where a module's workflow resolves.
    expect(bitriseYmlStore.getState().selectedNodeId).toBe(MERGED_CONFIG_NODE_ID);
  });

  it('reports a branch fallback through a v2 toast', () => {
    jest.spyOn(RuntimeUtils, 'isWebsiteMode').mockReturnValue(true);
    window.parent.location.hash = '#/workflows?branch=feature&workflow_id=module-only';
    // The requested branch has no config, so the default branch is loaded instead.
    treeQuery = { data: modularConfig('main'), error: null, refetch: jest.fn() };

    renderApp();

    expect(createBitkitToastMock).toHaveBeenCalledWith({
      variant: 'warning',
      messageText: 'Config unavailable on feature. Using main (default branch).',
    });
  });

  it('keeps the shell on a failed load, routes to Secrets and offers a retry in a toast', () => {
    window.parent.location.hash = '#!/workflows?branch=feature';
    const refetch = jest.fn();
    treeQuery = { data: undefined, error: { status: 500, statusText: 'Server Error', message: 'Boom' }, refetch };

    renderApp();

    expect(screen.getByText('Secrets page')).toBeDefined();
    expect(screen.queryByTestId('selected-workflow')).toBeNull();
    expect(window.parent.location.hash).toBe('#!/secrets?branch=feature');
    expect(createBitkitToastMock).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'critical', titleText: 'Failed to load the configuration' }),
    );

    const [{ action }] = createBitkitToastMock.mock.lastCall as [{ action: { onClick: () => void } }];
    action.onClick();
    expect(refetch).toHaveBeenCalled();
  });

  it("shows the server's reason for a refused load, without a retry that can't succeed", () => {
    const serverMessage =
      'Missing or invalid API token. Open the Workflow Editor with the link the bitrise CLI printed.';
    treeQuery = {
      data: undefined,
      error: new ClientError(new Error('Unauthorized'), { status: 401 } as Response, { error: serverMessage }),
      refetch: jest.fn(),
    };

    renderApp();

    expect(createBitkitToastMock).toHaveBeenLastCalledWith({
      variant: 'critical',
      titleText: 'Failed to load the configuration',
      messageText: serverMessage,
    });
  });

  it('fetches the merge before bootstrapping when the tree endpoint did not carry one', async () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';
    getMergedConfigMock.mockResolvedValue({ mergedYml: MERGED_YML });
    treeQuery = { data: modularConfigWithoutMerge('main'), error: null, refetch: jest.fn() };

    const { rerender } = renderApp();

    // Routes stay behind the gate while the merge is in flight, so no page can validate the
    // requested id against a store that isn't bootstrapped yet.
    expect(screen.queryByTestId('selected-workflow')).toBeNull();
    expect(getMergedConfigMock).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(bitriseYmlStore.getState().selectedNodeId).toBe(MERGED_CONFIG_NODE_ID));
    rerender(
      <InitialDataLoader>
        <MainLayout />
      </InitialDataLoader>,
    );

    expect(screen.getByTestId('selected-workflow').textContent).toBe('module-only');
    expect(window.parent.location.hash).toContain('workflow_id=module-only');
  });

  it('bootstraps under StrictMode when the tree data is already in hand', async () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';
    getMergedConfigMock.mockResolvedValue({ mergedYml: MERGED_YML });
    treeQuery = { data: modularConfigWithoutMerge('main'), error: null, refetch: jest.fn() };

    // StrictMode runs setup → cleanup → setup on mount. The cancelled first pass has to hand its
    // claim back, or the second pass sees the branch as loaded, returns, and the gate never opens.
    render(
      <StrictMode>
        <InitialDataLoader>
          <MainLayout />
        </InitialDataLoader>
      </StrictMode>,
    );

    await waitFor(() => expect(screen.getByTestId('selected-workflow').textContent).toBe('module-only'));
    expect(bitriseYmlStore.getState().selectedNodeId).toBe(MERGED_CONFIG_NODE_ID);
  });

  it('opens the root file and warns when the bootstrap merge fails, instead of a merged tab showing it', async () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';
    getMergedConfigMock.mockRejectedValue(new Error('Boom'));
    treeQuery = { data: modularConfigWithoutMerge('main'), error: null, refetch: jest.fn() };

    const { rerender } = renderApp();
    await waitFor(() => expect(bitriseYmlStore.getState().selectedNodeId).toBe('root'));
    rerender(
      <InitialDataLoader>
        <MainLayout />
      </InitialDataLoader>,
    );

    expect(bitriseYmlStore.getState().mergedYmlStale).toBe(true);
    expect(createBitkitToastMock).toHaveBeenCalledWith({
      variant: 'warning',
      messageText: 'Merged configuration is unavailable. Open the Merged config tab to retry.',
    });
  });

  it('treats an empty merge as a failed one', async () => {
    window.parent.location.hash = '#/workflows?workflow_id=module-only';
    getMergedConfigMock.mockResolvedValue({ mergedYml: '' });
    treeQuery = { data: modularConfigWithoutMerge('main'), error: null, refetch: jest.fn() };

    renderApp();

    await waitFor(() => expect(bitriseYmlStore.getState().selectedNodeId).toBe('root'));
  });

  it('re-gates routes on a branch switch until the new branch is bootstrapped', () => {
    jest.spyOn(RuntimeUtils, 'isWebsiteMode').mockReturnValue(true);
    window.parent.location.hash = '#/workflows?branch=main&workflow_id=module-only';
    treeQuery = { data: modularConfig('main'), error: null, refetch: jest.fn() };

    const { rerender } = renderApp();
    expect(screen.getByTestId('selected-workflow').textContent).toBe('module-only');

    // Switching branch invalidates the bootstrapped config a render before the new one arrives. The
    // gate is derived, so it closes in that very render and the page unmounts, instead of validating
    // the requested id against the previous branch's config.
    treeQuery = { data: undefined, error: null, refetch: jest.fn() };
    navigateTo('#/workflows?branch=feature&workflow_id=module-only');
    expect(screen.queryByTestId('selected-workflow')).toBeNull();

    // The feature branch defines the workflow in a module too; the link must survive the reload.
    probeRenders.length = 0;
    treeQuery = { data: modularConfig('feature'), error: null, refetch: jest.fn() };
    rerender(
      <InitialDataLoader>
        <MainLayout />
      </InitialDataLoader>,
    );

    expect(probeRenders.length).toBeGreaterThan(0);
    expect(probeRenders.every((r) => r.storeWasBootstrapped)).toBe(true);
    expect(screen.getByTestId('selected-workflow').textContent).toBe('module-only');
    expect(window.parent.location.hash).toContain('workflow_id=module-only');
    expect(bitriseYmlStore.getState().selectedNodeId).toBe(MERGED_CONFIG_NODE_ID);
  });

  it('brings back the edits kept for the GitHub authorization once their branch is loaded', () => {
    const editedModule = 'workflows:\n  edited: {}\n';
    sessionStorage.setItem(
      'wfe-github-app-authorization-draft',
      JSON.stringify({ appSlug: 'app-1', branch: 'main', commitSha: 'base', files: { module: editedModule } }),
    );
    // The restored module makes the merged view stale, so it is merged again.
    getMergedConfigMock.mockResolvedValue({ mergedYml: MERGED_YML });
    treeQuery = { data: modularConfig('main'), error: null, refetch: jest.fn() };

    renderApp();

    expect(getFileYmlString('module')).toBe(editedModule);
    expect(bitriseYmlStore.getState().configCommitSha).toBe('base');
    expect(sessionStorage.getItem('wfe-github-app-authorization-draft')).toBeNull();
  });

  describe('when the page is left with unsaved changes', () => {
    const leave = () => {
      jest.spyOn(RuntimeUtils, 'isProduction').mockReturnValue(true);
      treeQuery = { data: modularConfig('main'), error: null, refetch: jest.fn() };
      renderApp();
      act(() => bitriseYmlStore.setState({ hasChanges: true }));

      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    };

    it('asks before leaving', () => {
      expect(leave().defaultPrevented).toBe(true);
    });

    it('does not ask when leaving for the GitHub authorization, which keeps the changes', () => {
      jest.spyOn(GitHubAppAuthorization, 'isLeaving').mockReturnValue(true);

      expect(leave().defaultPrevented).toBe(false);
    });
  });
});
