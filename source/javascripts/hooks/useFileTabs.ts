import { useCallback } from 'react';

import { isToolOverYamlLocation, tabLocationFor } from '@/components/Navigation/lastBlock';
import TreeService from '@/core/services/TreeService';
import {
  bitriseYmlStore,
  closeTab,
  discardFile,
  getTabLastLocation,
  isFileDirty,
  isYmlPageLocation,
  MERGED_CONFIG_NODE_ID,
  openTab,
  recordActiveTabLocation,
  selectMergedConfig,
  selectNode,
} from '@/core/stores/BitriseYmlStore';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import useHashLocation from '@/hooks/useHashLocation';
import { getSearchParamsFromLocationHash } from '@/hooks/useSearchParams';
import { paths } from '@/routes';

/** A file tab enriched with everything the tab strip needs to render a trigger. */
export type FileTabInfo = {
  nodeId: string;
  name: string;
  isDirty: boolean;
  editable: boolean;
  /** Source label when the file is included from elsewhere (read-only); null when it's editable/own. */
  refLabel: string | null;
};

/** The live router location (raw hash) — read directly, not via the lagging snapshot. */
function currentLocation(): string {
  return window.parent.location.hash;
}

/**
 * Append the current hash query (notably `?branch=` in website mode) to a bare path. The active
 * branch lives in the URL search params and drives which branch's config is loaded, so navigating
 * to a paramless path would drop it and snap the editor back to the default branch.
 */
function withCurrentSearchParams(path: string): string {
  const search = new URLSearchParams(getSearchParamsFromLocationHash()).toString();
  return search ? `${path}?${search}` : path;
}

/**
 * Open file tabs + the active tab, plus the tab actions. The Merged Config tab
 * lives outside `tabs`; `activeTab === mergedConfigNodeId` means it's selected.
 * Tab switching is per-tab page-aware in visual mode: each tab's current visual
 * page is recorded on leave and restored on re-select, so the global URL doesn't
 * bleed across tabs. YAML mode is global instead — switching tabs while on the
 * YAML page stays in code view.
 */
export function useFileTabs() {
  // Enrich each open tab with the data the tab strip renders directly (the canvas
  // BitkitTabs.List only accepts literal Triggers, so we can't fetch this per-tab in a
  // child component — it's lifted here and mapped to triggers in OpenFileTabs).
  const { fileTabs, activeTab, isMergedStale } = useBitriseYmlStore((s) => ({
    fileTabs: s.openTabs.flatMap<FileTabInfo>((tab) => {
      const file = s.files[tab.nodeId];
      if (!file) {
        return [];
      }
      return [
        {
          nodeId: tab.nodeId,
          name: TreeService.fileName(file.path),
          isDirty: isFileDirty(file),
          editable: file.editable,
          refLabel: TreeService.effectiveSourceLabel(s.tree, tab.nodeId),
        },
      ];
    }),
    activeTab: s.selectedNodeId,
    isMergedStale: s.mergedYmlStale,
  }));

  const [, navigate] = useHashLocation();

  // Restore the visual page the target tab was last on. In YAML mode this is a
  // no-op: code view is a global mode, so switching tabs must stay on the YAML
  // page instead of jumping to a visual page. In visual mode, a never-visited
  // file tab keeps the current page; a never-visited merged tab defaults to
  // Workflows (it holds every entity, so the previous tab's selection must not
  // carry over).
  const restoreTabLocation = useCallback(
    (nodeId: string) => {
      // A tool open over the YAML counts as YAML mode too; the tool panel closes back to the YAML.
      if (isYmlPageLocation(currentLocation()) || isToolOverYamlLocation(currentLocation())) {
        return;
      }

      const lastLocation = getTabLastLocation(nodeId);

      if (nodeId === MERGED_CONFIG_NODE_ID) {
        // A recorded lastLocation already carries the branch param; the default landing page doesn't,
        // so add it explicitly — otherwise a first switch to the merged tab drops the selected branch.
        navigate(lastLocation ?? withCurrentSearchParams(paths.workflows));
        return;
      }

      if (lastLocation) {
        navigate(lastLocation);
      }
    },
    [navigate],
  );

  const selectTab = useCallback(
    (nodeId: string) => {
      const leftLocation = tabLocationFor(currentLocation());
      if (leftLocation) {
        recordActiveTabLocation(leftLocation);
      }
      selectNode(nodeId);
      restoreTabLocation(nodeId);
    },
    [restoreTabLocation],
  );

  const openFile = useCallback(
    (nodeId: string) => {
      const leftLocation = tabLocationFor(currentLocation());
      if (leftLocation) {
        recordActiveTabLocation(leftLocation);
      }
      // Explicit pick in the module tree → pin a permanent tab, not a preview that the next open replaces.
      openTab(nodeId, { preview: false });
      restoreTabLocation(nodeId);
    },
    [restoreTabLocation],
  );

  const selectMerged = useCallback(() => {
    const leftLocation = tabLocationFor(currentLocation());
    if (leftLocation) {
      recordActiveTabLocation(leftLocation);
    }
    selectMergedConfig();
    restoreTabLocation(MERGED_CONFIG_NODE_ID);
  }, [restoreTabLocation]);

  // Closing the active tab rebinds the store to a neighbor; restore its last
  // page. Closing an inactive tab leaves the active tab unchanged — don't navigate.
  const closeTabAndRestore = useCallback(
    (nodeId: string) => {
      const before = bitriseYmlStore.getState().selectedNodeId;
      closeTab(nodeId);
      const after = bitriseYmlStore.getState().selectedNodeId;
      if (after && after !== before) {
        restoreTabLocation(after);
      }
    },
    [restoreTabLocation],
  );

  // Discard the file's unsaved edits and close its tab; rebinds + restores like closeTab.
  const discardFileAndRestore = useCallback(
    (nodeId: string) => {
      const before = bitriseYmlStore.getState().selectedNodeId;
      discardFile(nodeId);
      const after = bitriseYmlStore.getState().selectedNodeId;
      if (after && after !== before) {
        restoreTabLocation(after);
      }
    },
    [restoreTabLocation],
  );

  return {
    fileTabs,
    activeTab,
    isMergedStale,
    mergedConfigNodeId: MERGED_CONFIG_NODE_ID,
    selectTab,
    openFile,
    closeTab: closeTabAndRestore,
    discardFile: discardFileAndRestore,
    selectMergedConfig: selectMerged,
  };
}
