import {
  BitkitControlButton,
  BitkitIconComponent,
  BitkitPageSidebar,
  BitkitToggleButton,
  createBitkitToast,
  IconBook,
  IconDoc,
  IconFolder,
  IconLightbulb,
  IconTerminal,
  rem,
} from '@bitrise/bitkit-v2';
import { Box, type BoxProps } from '@chakra-ui/react/box';
import { Separator } from '@chakra-ui/react/separator';
import { useCallback, useEffect, useRef, useState } from 'react';

import { startFirstRunTour } from '@/components/FirstRunTour/FirstRunTour';
import BuildingBlocks from '@/components/Navigation/BuildingBlocks';
import FilesPanel from '@/components/Navigation/FilesPanel';
import FirstBuildingBlock from '@/components/Navigation/firstBuildingBlock';
import SegmentedNavigation from '@/components/Navigation/SegmentedNavigation';
import SidebarResizeHandle, { useSidebarWidth } from '@/components/Navigation/SidebarResizeHandle';
import { RAIL_WIDTH } from '@/components/Navigation/ToolPanel';
import TOOLS from '@/components/Navigation/tools';
import useOpenBuildingBlock, { useCloseToolPanel, useLastBlock } from '@/components/Navigation/useOpenBuildingBlock';
import { segmentTrack } from '@/core/analytics/SegmentBaseTracking';
import { bitriseYmlStore, getYmlString, updateBitriseYmlDocumentByString } from '@/core/stores/BitriseYmlStore';
import { useCiConfigExpertStore } from '@/core/stores/CiConfigExpertStore';
import PageProps from '@/core/utils/PageProps';
import RuntimeUtils from '@/core/utils/RuntimeUtils';
import WindowUtils from '@/core/utils/WindowUtils';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import { useCiConfigSettings } from '@/hooks/useCiConfigSettings';
import useCurrentPage from '@/hooks/useCurrentPage';
import useHashLocation from '@/hooks/useHashLocation';
import useParentMessageListener from '@/hooks/useParentMessageListener';
import useSearchParams, { getSearchParamsFromLocationHash } from '@/hooks/useSearchParams';
import { useTree } from '@/hooks/useTree';
import useVisualEditorNotice from '@/hooks/useVisualEditorNotice';
import { useIsConfigLoadFailed, useIsConfigLoading } from '@/layouts/ConfigLoading.context';
import { PipelinesPageDialogType, usePipelinesPageStore } from '@/pages/PipelinesPage/PipelinesPage.store';
import { StepBundlesPageDialogType, useStepBundlesPageStore } from '@/pages/StepBundlesPage/StepBundlesPage.store';
import { useWorkflowsPageStore, WorkflowsPageDialogType } from '@/pages/WorkflowsPage/WorkflowsPage.store';
import { playgroundDirection } from '@/playground/direction';
import { paths } from '@/routes';

type SidebarView = 'files' | 'building-blocks';

const BUILDING_BLOCK_PAGES = ['workflows', 'pipelines', 'step_bundles'];

function usePathWithSearchParams() {
  const [searchParams] = useSearchParams();

  return useCallback(
    (path: string) => {
      const searchParamsString = new URLSearchParams(searchParams).toString();
      return searchParamsString ? `${path}?${searchParamsString}` : path;
    },
    [searchParams],
  );
}

// The help links at the rail's foot match its buttons: 40px with a 20px icon (md's 24px drawing, scaled down).
const RAIL_LINK_PROPS = {
  size: 'md',
  minWidth: '40',
  height: '40',
  css: { '& svg': { width: '20px', height: '20px' } },
} as const;

// One square in the rail: an icon with its name as the tooltip, and the selected look when it's open.
const RailButton = ({
  icon,
  label,
  isSelected,
  isDisabled,
  onSelect,
}: {
  icon: BitkitIconComponent;
  label: string;
  isSelected: boolean;
  isDisabled?: boolean;
  onSelect: VoidFunction;
}) => (
  <BitkitToggleButton
    // Experiment: 20px icons in 40px buttons. Bitkit draws icons at 16 and 24 only, so the lg size (24px
    // drawing) is held at md's 40px and its icon scaled down, keeping the finer drawing.
    size="lg"
    minWidth="40"
    height="40"
    css={{ '& svg': { width: '20px', height: '20px' } }}
    borderWidth="0"
    tooltipProps={{ placement: 'right' }}
    icon={icon}
    label={label}
    isSelected={isSelected}
    state={isDisabled ? 'disabled' : undefined}
    onSelectedChange={onSelect}
  />
);

const RailNavigation = (props: BoxProps) => {
  const currentPage = useCurrentPage();
  const isDefaultTabRef = useRef(true);
  const { data } = useCiConfigSettings();
  const yamlSelector = currentPage === 'workflows' || currentPage === 'pipelines' ? currentPage : undefined;
  const [, navigate] = useHashLocation();
  const [searchParams] = useSearchParams();
  const withSearchParams = usePathWithSearchParams();
  const visualEditorNotice = useVisualEditorNotice();
  const openBuildingBlock = useOpenBuildingBlock();
  const closeToolPanel = useCloseToolPanel();
  const [view, setView] = useState<SidebarView>('building-blocks');
  // A single-file config has nothing to navigate between, so it gets no Modules.
  const tree = useTree();
  const isModular = Boolean(tree && tree.includes.length > 0);
  const visibleView = view === 'files' && !isModular ? 'building-blocks' : view;
  const currentTool = TOOLS.find((tool) => tool.page === currentPage);
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  // Held here so a search survives switching to another view and back.
  const [buildingBlocksQuery, setBuildingBlocksQuery] = useState('');
  // Nothing is navigable until the config load settles. If it failed, only Secrets works; every
  // other page reads the config. (The loading flag stays on after a failure, so failure decides.)
  const isConfigLoadFailed = useIsConfigLoadFailed();
  const isConfigLoading = useIsConfigLoading() && !isConfigLoadFailed;
  const isUnavailable = (path: string) => isConfigLoading || (isConfigLoadFailed && !path.startsWith(paths.secrets));

  useParentMessageListener<{
    bitriseYmlContents: string;
    conversationId: string | undefined;
    turnIndex: number | undefined;
    turnCount: number | undefined;
  }>('CI_CONFIG_RECEIVED', (payload) => {
    useCiConfigExpertStore.setState({
      conversationId: payload.conversationId,
      turnIndex: payload.turnIndex,
      turnCount: payload.turnCount,
    });
    updateBitriseYmlDocumentByString(payload.bitriseYmlContents);
  });

  useParentMessageListener('REQUEST_AI_DRAWER_OPEN', () => {
    WindowUtils.postMessageToParent('OPEN_CI_CONFIG_EXPERT', {
      bitriseYmlContents: getYmlString(),
      selectedPage: currentPage,
      yamlSelector,
    });
    useCiConfigExpertStore.setState({ isAIDrawerOpen: true });
  });

  useEffect(() => {
    segmentTrack('Workflow Editor Tab Displayed', {
      app_slug: PageProps.appSlug(),
      tab_name: currentPage,
      is_default_tab: isDefaultTabRef.current,
      yml_source: data?.usesRepositoryYml ? 'git' : 'bitrise',
      is_modular_config: Boolean(bitriseYmlStore.getState().tree),
    });
    isDefaultTabRef.current = false;
  }, [currentPage, data?.usesRepositoryYml]);

  // Remember the last CI block a URL names, so CI blocks (and closing a tool panel) return there, and
  // whether the YAML page or a CI blocks page was open last, so a tool panel opens over that one.
  useEffect(() => {
    if (currentPage === 'yml') {
      useLastBlock.setState({ isYamlView: true });
    } else if (BUILDING_BLOCK_PAGES.includes(currentPage ?? '')) {
      useLastBlock.setState({ isYamlView: false });
    }
    const at = FirstBuildingBlock.blockAt(currentPage, searchParams);
    if (at) {
      useLastBlock.setState({ target: at });
    }
  }, [currentPage, searchParams]);

  // Switching file tabs shows that file's CI blocks wherever the canvas would otherwise not change: from a
  // tool panel, or from a kind the new file doesn't have (e.g. only Step bundles while on Pipelines). The
  // sidebar switches from Modules to CI blocks to match: picking a file shows what's in it. The YAML page
  // stays put. Only on switching files: deleting the last entity of a kind keeps you there.
  const selectedNodeId = useBitriseYmlStore((s) => s.selectedNodeId);
  const [viewNodeId, setViewNodeId] = useState(selectedNodeId);
  if (viewNodeId !== selectedNodeId) {
    setViewNodeId(selectedNodeId);
    if (view !== 'building-blocks' && currentPage !== 'yml') {
      setView('building-blocks');
    }
  }
  const previousNodeIdRef = useRef(selectedNodeId);
  useEffect(() => {
    if (previousNodeIdRef.current === selectedNodeId) {
      return;
    }
    const previousNodeId = previousNodeIdRef.current;
    previousNodeIdRef.current = selectedNodeId;
    // A modular config picking its first file on load isn't a switch: a link to a tool page keeps it open.
    if (previousNodeId === undefined) {
      return;
    }
    // The page the click went to: a tab's remembered page or a jump's target is already in the hash, while the
    // page state only follows on the next hashchange.
    const page = window.parent.location.hash.split('?')[0].split('/').pop() ?? '';
    const isToolOpen = TOOLS.some((tool) => tool.page === page);
    const isBlockPage = BUILDING_BLOCK_PAGES.includes(page);
    // Creating the first of a kind in the new file (the sidebar's "Add a … to …") lands on that kind's page.
    const isCreating =
      usePipelinesPageStore.getState().openedDialogType === PipelinesPageDialogType.CREATE_PIPELINE ||
      useWorkflowsPageStore.getState().openedDialogType === WorkflowsPageDialogType.CREATE_WORKFLOW ||
      useStepBundlesPageStore.getState().openedDialogType === StepBundlesPageDialogType.CREATE_STEP_BUNDLE;
    const { keepsToolOnFileSwitch, isYamlView, target } = useLastBlock.getState();
    if (keepsToolOnFileSwitch) {
      useLastBlock.setState({ keepsToolOnFileSwitch: false });
    }
    if (isToolOpen && keepsToolOnFileSwitch) {
      // A tool's "Edit definition" keeps the tool open on the defining file. Behind it, the YAML stays, or the
      // new file's CI block takes the old one's place.
      const { yml } = bitriseYmlStore.getState();
      const behind =
        target && FirstBuildingBlock.exists(yml, target) ? target : FirstBuildingBlock.firstBuildingBlock(yml);
      if (!isYamlView && behind) {
        useLastBlock.setState({ target: behind });
        const [path, query = ''] = window.parent.location.hash.replace(/^#?!?/, '').split('?');
        const params = new URLSearchParams(query);
        FirstBuildingBlock.entityParams.forEach((param) => params.delete(param));
        params.set(behind.param, behind.id);
        navigate(`${path}?${params.toString()}`);
      }
    } else if (isToolOpen && isYamlView) {
      closeToolPanel();
    } else if (
      page !== 'yml' &&
      !isCreating &&
      (!isBlockPage || !FirstBuildingBlock.hasBlocksFor(bitriseYmlStore.getState().yml, page))
    ) {
      openBuildingBlock();
    }
    // Reacts to the file switch only; the rest is read fresh when it happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId]);

  // Opening the editor on a CI blocks page without naming an entity lands on the highest-level block too.
  // A link that names one (e.g. from a build page) is kept. Read on first render, before any page fills
  // in a default; acted on once the config has loaded.
  const landedWithEntityRef = useRef(
    FirstBuildingBlock.entityParams.some((param) => Boolean(getSearchParamsFromLocationHash()[param])),
  );
  const hasAnyBlock = useBitriseYmlStore((s) => Boolean(FirstBuildingBlock.firstBuildingBlock(s.yml)));
  const hasLandedRef = useRef(false);
  useEffect(() => {
    if (!hasAnyBlock || hasLandedRef.current) {
      return;
    }
    hasLandedRef.current = true;
    if (!landedWithEntityRef.current && BUILDING_BLOCK_PAGES.includes(currentPage ?? '')) {
      openBuildingBlock();
    }
    // Runs once, when the config first has a block; the rest is read fresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAnyBlock]);

  // CI blocks and Modules show their list beside the rail, closing any tool panel by going back to what it
  // opened over. On the YAML page they stay put: there, the lists jump within the YAML.
  const showList = (next: SidebarView) => {
    setView(next);
    if (currentTool) {
      closeToolPanel();
    } else if (currentPage !== 'yml' && next === 'building-blocks') {
      openBuildingBlock();
    }
  };

  // A tool opens its page in a panel over the canvas; the canvas page's own drawer steps aside for it.
  const openTool = (path: string) => {
    if (visualEditorNotice?.disabled) {
      createBitkitToast({
        variant: visualEditorNotice.severity,
        titleText: visualEditorNotice.title,
        messageText: visualEditorNotice.description,
      });
      return;
    }
    usePipelinesPageStore.getState().closeDialog();
    useWorkflowsPageStore.getState().closeDialog();
    useStepBundlesPageStore.getState().closeDialog();
    navigate(withSearchParams(path));
  };

  return (
    // The sidebar's own labels, icons and links are the same for every user and account; the entity
    // lists and file tree inside it mask themselves.
    <Box display="flex" flexShrink={0} minHeight="0" data-clarity-unmask="true" {...props}>
      {/* The rail: CI blocks and Modules show their list beside it; each tool opens its page in a panel. */}
      <Box
        display="flex"
        flexDirection="column"
        alignItems="center"
        gap="4"
        width={`${RAIL_WIDTH}px`}
        flexShrink={0}
        // Above the tool panel, which slides out from behind it.
        position="relative"
        zIndex="21"
        paddingBlock="8"
        paddingInline="8"
        borderInlineEnd="1px solid"
        borderColor="border/regular"
        background="background/primary"
      >
        {/* In a modular setup Modules comes first: the files, then what's in them. */}
        {isModular && (
          <RailButton
            icon={IconFolder}
            label="Modules"
            isSelected={!currentTool && visibleView === 'files'}
            isDisabled={isConfigLoading || isConfigLoadFailed}
            onSelect={() => showList('files')}
          />
        )}
        <RailButton
          icon={IconTerminal}
          label="CI blocks"
          isSelected={!currentTool && visibleView === 'building-blocks'}
          isDisabled={isConfigLoading || isConfigLoadFailed}
          onSelect={() => showList('building-blocks')}
        />
        <Separator width="24" marginBlock="4" />
        <Box display="flex" flexDirection="column" gap="4" data-tour="tools">
          {TOOLS.filter((tool) => !tool.isWebsiteOnly || RuntimeUtils.isWebsiteMode()).map((tool) => (
            <Box key={tool.page} data-intercom-target={tool.intercomTarget}>
              <RailButton
                icon={tool.icon}
                label={tool.label}
                isSelected={currentTool?.page === tool.page}
                isDisabled={isUnavailable(tool.path)}
                // Clicking the open tool again closes its panel, like its ×. Without a config, Secrets is the
                // whole editor, so there's nothing to close it to.
                onSelect={() => {
                  if (isConfigLoadFailed) {
                    return;
                  }
                  if (currentTool?.page === tool.page) {
                    closeToolPanel();
                  } else {
                    openTool(tool.path);
                  }
                }}
              />
            </Box>
          ))}
        </Box>
        <Box marginBlockStart="auto" display="flex" flexDirection="column" gap="4">
          {playgroundDirection() === 'onboarding' && (
            <BitkitControlButton
              {...RAIL_LINK_PROPS}
              icon={IconLightbulb}
              label="Take the tour"
              tooltipProps={{ placement: 'right' }}
              onClick={() => {
                // The tour walks the canvas, so a tool panel steps aside for it.
                if (currentTool) {
                  closeToolPanel();
                }
                startFirstRunTour();
              }}
            />
          )}
          <BitkitControlButton
            data-intercom-target="YAML Reference Navigation Item"
            href="https://docs.bitrise.io/en/bitrise-ci/references/configuration-yaml-reference.html"
            isExternal
            icon={IconBook}
            label="YAML Reference"
            {...RAIL_LINK_PROPS}
            tooltipProps={{ placement: 'right' }}
            onClick={() => segmentTrack('Workflow Editor YAML Reference Button Clicked')}
          />
          <BitkitControlButton
            data-intercom-target="Workflow Recipes Navigation Item"
            href="https://github.com/bitrise-io/workflow-recipes"
            isExternal
            icon={IconDoc}
            label="Workflow Recipes"
            {...RAIL_LINK_PROPS}
            tooltipProps={{ placement: 'right' }}
            onClick={() => segmentTrack('Workflow Editor Workflow Recipes Button Clicked')}
          />
        </Box>
      </Box>

      {/* The list beside the rail. It stays put while a tool is open: the tool's panel floats over it. */}
      <Box position="relative" flexShrink={0} display="flex" data-tour="ci-blocks">
        <BitkitPageSidebar
          flexShrink={0}
          // The layout gives the sidebar the height of the row under the header, so the component's own
          // `100dvh` floor has to give way or it pushes past the bottom of the editor.
          minHeight="auto"
          // Wide enough for entity names; Bitkit caps the sidebar at 320 from tablet up, so the cap is
          // lifted with it.
          width={rem(sidebarWidth)}
          maxWidth={rem(sidebarWidth)}
          paddingBlockStart="8"
          paddingInline="8"
        >
          {/* Bitkit's body fills the sidebar but never scrolls, so a long list would push the whole editor
              page down. The body is held to the sidebar's height and the list scrolls inside it. */}
          <BitkitPageSidebar.Body minHeight="0">
            <Box flex="1" minHeight="0" overflowY="auto">
              {visibleView === 'files' && <FilesPanel />}
              {visibleView === 'building-blocks' && (
                <BuildingBlocks query={buildingBlocksQuery} onQueryChange={setBuildingBlocksQuery} />
              )}
            </Box>
          </BitkitPageSidebar.Body>
        </BitkitPageSidebar>
        <SidebarResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />
      </Box>
    </Box>
  );
};

// One editor build carries every direction; the playground says which one this is.
const Navigation = (props: BoxProps) =>
  playgroundDirection() === 'segmented' ? <SegmentedNavigation /> : <RailNavigation {...props} />;

export default Navigation;
