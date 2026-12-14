import {
  BitkitBreadcrumb,
  BitkitButton,
  BitkitPageHeader,
  BitkitSegmentedControl,
  BitkitTooltip,
  createBitkitToast,
  IconCode,
  IconWebUi,
  useResponsive,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { useDisclosure } from '@chakra-ui/react/hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useEventListener } from 'usehooks-ts';

import {
  trackConfigMergePopupShown,
  trackPushConfigChangesPopupShown,
  trackSaveButtonClicked,
} from '@/core/analytics/ConfigManagementAnalytics';
import { segmentTrack } from '@/core/analytics/SegmentBaseTracking';
import { PushBranchConflict } from '@/core/api/BranchesApi';
import { ClientError } from '@/core/api/client';
import {
  applyModularSaveResult,
  applySaveResult,
  bitriseYmlStore,
  discardBitriseYmlDocument,
  getTabLastLocation,
  getYmlString,
  recordActiveTabLocation,
} from '@/core/stores/BitriseYmlStore';
import { useCiConfigExpertStore } from '@/core/stores/CiConfigExpertStore';
import PageProps from '@/core/utils/PageProps';
import RuntimeUtils from '@/core/utils/RuntimeUtils';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';
import { useSaveCiConfig, useSaveConfigTree } from '@/hooks/useCiConfig';
import { useCiConfigSettings } from '@/hooks/useCiConfigSettings';
import { closeAIDrawer } from '@/hooks/useCloseAIDrawer';
import useCurrentPage from '@/hooks/useCurrentPage';
import useExpectedPushRefusal from '@/hooks/useExpectedPushRefusal';
import useFeatureFlag from '@/hooks/useFeatureFlag';
import useHashLocation from '@/hooks/useHashLocation';
import usePushBranch, { PushBranchPayload, PushRefusal } from '@/hooks/usePushBranch';
import useSearchParams from '@/hooks/useSearchParams';
import useVisualEditorNotice from '@/hooks/useVisualEditorNotice';
import useYmlHasChanges from '@/hooks/useYmlHasChanges';
import useYmlValidationStatus from '@/hooks/useYmlValidationStatus';
import { useIsConfigLoading } from '@/layouts/ConfigLoading.context';
import { usePipelinesPageStore } from '@/pages/PipelinesPage/PipelinesPage.store';
import { useStepBundlesPageStore } from '@/pages/StepBundlesPage/StepBundlesPage.store';
import { useWorkflowsPageStore } from '@/pages/WorkflowsPage/WorkflowsPage.store';
import { paths } from '@/routes';

import ConfigMergeDialog from './ConfigMergeDialog/ConfigMergeDialog';
import ModularConfigMergeDialog from './ConfigMergeDialog/ModularConfigMergeDialog';
import DiffEditorDialog from './DiffEditor/DiffEditorDialog';
import GlobalDiffEditorDialog from './DiffEditor/GlobalDiffEditorDialog';
import ConfigSettingsMenu from './unified-editor/ConfigSettingsMenu/ConfigSettingsMenu';
import PushBranchDialog from './unified-editor/PushBranchDialog/PushBranchDialog';
import UpdateConfigurationDialog from './unified-editor/UpdateConfigurationDialog/UpdateConfigurationDialog';

const Header = () => {
  const appSlug = PageProps.appSlug();
  const appName = PageProps.app()?.name ?? '';
  const isWebsiteMode = RuntimeUtils.isWebsiteMode();
  const appPath = isWebsiteMode ? `/app/${appSlug}` : '';
  const { data: ciConfigSettings } = useCiConfigSettings();

  const { isMobile } = useResponsive();
  const currentPage = useCurrentPage();
  const hasChanges = useYmlHasChanges();
  const isModular = useBitriseYmlStore((s) => !!s.tree);
  // `ymlStatus` gates saving and the validation badge; the narrower `visualEditorNotice.disabled` gates
  // only the view switch, and the notice explains it in the switch's tooltip (see useVisualEditorNotice).
  const ymlStatus = useYmlValidationStatus();
  const visualEditorNotice = useVisualEditorNotice();
  // No view to switch to until the config is in the store. The flag also stays on after a failed load,
  // which keeps the user on Secrets.
  const isConfigLoading = useIsConfigLoading();

  const [path, navigate] = useHashLocation();
  const [searchParams] = useSearchParams();

  const isYmlPage = currentPage === 'yml';
  const editorView = isYmlPage ? 'yaml' : 'visual';

  // Remember the last visual page so switching back from YAML returns to it.
  const lastVisualPathnameRef = useRef<string>(paths.workflows);
  useEffect(() => {
    if (!isYmlPage) {
      lastVisualPathnameRef.current = path.split('?')[0];
    }
  }, [isYmlPage, path]);

  const handleEditorViewChange = useCallback(
    (value: string | null) => {
      if (value === 'yaml') {
        // Keep the active tab's visual page fresh: tab switches while in YAML
        // mode don't record locations, so this snapshot is what restores later.
        recordActiveTabLocation(window.parent.location.hash);
        const searchParamsString = new URLSearchParams(searchParams).toString();
        navigate(searchParamsString ? `${paths.yml}?${searchParamsString}` : paths.yml);
        return;
      }

      if (value === 'visual') {
        if (visualEditorNotice?.disabled) {
          return;
        }

        // Modular tabs remember their own visual page — the active tab's memory
        // wins over the session-global last visual page.
        const { selectedNodeId } = bitriseYmlStore.getState();
        const tabLocation = selectedNodeId ? getTabLastLocation(selectedNodeId) : undefined;
        if (tabLocation) {
          navigate(tabLocation);
          return;
        }

        const searchParamsString = new URLSearchParams(searchParams).toString();
        navigate(
          searchParamsString ? `${lastVisualPathnameRef.current}?${searchParamsString}` : lastVisualPathnameRef.current,
        );
      }
    },
    [searchParams, navigate, visualEditorNotice],
  );

  const conversationId = useCiConfigExpertStore((s) => s.conversationId);
  const turnIndex = useCiConfigExpertStore((s) => s.turnIndex);
  const turnCount = useCiConfigExpertStore((s) => s.turnCount);

  const enableBranchSwitching = useFeatureFlag('enable-branch-switching');
  const expectedPushRefusal = useExpectedPushRefusal();
  const [lastPushRefusal, setLastPushRefusal] = useState<PushRefusal>();
  const pushRefusal = lastPushRefusal ?? expectedPushRefusal;

  const [mergeDialogContext, setMergeDialogContext] = useState<{
    targetBranch: string;
    isNewTargetBranch: boolean;
    pushMessage?: string;
  }>({ targetBranch: '', isNewTargetBranch: false });
  // Modular (per-file) conflict resolution: the parsed 409 plus the branch/message
  // to re-push with after the user resolves each conflicting file.
  const [modularConflict, setModularConflict] = useState<{
    branch: string;
    message: string;
    conflict: PushBranchConflict;
  }>();
  const lastPushPayload = useRef<PushBranchPayload>();
  // A dialog opened while Push changes is still animating out sits above it in the dialog layer
  // stack, and is dismissed along with it once that layer is removed.
  const openAfterPushDialogClosed = useRef<VoidFunction>();

  const {
    open: isDiffViewerOpen,
    onOpen: openDiffViewer,
    onClose: closeDiffViewer,
  } = useDisclosure({
    onOpen: () => {
      closeAIDrawer();
      segmentTrack('Workflow Editor Diff Button Clicked', {
        tab_name: currentPage,
        ai_assistant_conversation_id: conversationId,
        turn_index: turnIndex,
      });
    },
  });

  const { open: isMergeDialogOpen, onOpen: openMergeDialog, onClose: closeMergeDialog } = useDisclosure();
  const {
    open: isModularMergeDialogOpen,
    onOpen: openModularMergeDialog,
    onClose: closeModularMergeDialog,
  } = useDisclosure();

  const {
    open: isUpdateConfigDialogOpen,
    onOpen: openUpdateConfigDialog,
    onClose: closeUpdateConfigDialog,
  } = useDisclosure({
    onOpen: () => {
      // TODO: analytics
    },
  });

  const {
    open: isPushBranchDialogOpen,
    onOpen: openPushBranchDialog,
    onClose: closePushBranchDialog,
  } = useDisclosure({
    onOpen: () => {
      trackPushConfigChangesPopupShown(bitriseYmlStore.getState().configBranch);
    },
  });

  const handleSaveMergeConflict = useCallback(() => {
    const configBranch = bitriseYmlStore.getState().configBranch;
    setMergeDialogContext({ targetBranch: configBranch ?? '', isNewTargetBranch: false });
    trackConfigMergePopupShown(currentPage, configBranch, false);
    closePushBranchDialog();
    openMergeDialog();
  }, [currentPage, closePushBranchDialog, openMergeDialog]);

  const { isPending: isSaving, mutate: save } = useSaveCiConfig({
    onSuccess: applySaveResult,
  });

  // Local modular save: write changed module files to disk + reload the tree (no branch/PR locally).
  const { isPending: isSavingTree, mutate: saveConfigTree } = useSaveConfigTree({
    onSuccess: (config) => applyModularSaveResult({ root: config.root }),
    onError: (error: Error) => {
      segmentTrack('Workflow Editor Invalid Yml Popup Shown', { source: 'save', tab_name: currentPage });
      createBitkitToast({
        titleText: 'Failed to save changes',
        messageText:
          (error instanceof ClientError ? error.getResponseErrorMessage() : undefined) ||
          error.message ||
          'Something went wrong',
        variant: 'critical',
      });
    },
  });

  const isSavingConfig = isSaving || isSavingTree;

  const handlePushRefused = (refusal: PushRefusal) => {
    setLastPushRefusal(refusal);
    closePushBranchDialog();
    closeMergeDialog();
    closeModularMergeDialog();
    openUpdateConfigDialog();
  };

  const { isPushPending, pushBranch, pushError, clearPushError } = usePushBranch({
    onSuccess: () => {
      closePushBranchDialog();
    },
    onPushRefused: handlePushRefused,
    onMergeConflict: (branch, conflict) => {
      const configBranch = bitriseYmlStore.getState().configBranch;
      trackConfigMergePopupShown(currentPage, branch, branch !== configBranch);

      // Modular push: resolve every conflicting file in the per-file dialog.
      // Single-file push: fall back to the legacy whole-config merge dialog.
      const message = lastPushPayload.current?.message ?? '';
      if (conflict) {
        setModularConflict({ branch, message, conflict });
        openAfterPushDialogClosed.current = openModularMergeDialog;
      } else {
        setMergeDialogContext({
          targetBranch: branch,
          isNewTargetBranch: branch !== configBranch,
          pushMessage: message,
        });
        openAfterPushDialogClosed.current = openMergeDialog;
      }

      closePushBranchDialog();
    },
  });

  const handlePush = useCallback(
    (values: PushBranchPayload) => {
      clearPushError();
      // Remember the message so a modular conflict can re-push with it after resolution.
      lastPushPayload.current = values;
      pushBranch(values);
    },
    [clearPushError, pushBranch],
  );

  const saveCIConfig = useCallback(
    (source: 'save_changes_button' | 'save_changes_keyboard_shortcut_pressed') => {
      trackSaveButtonClicked(source, currentPage, bitriseYmlStore.getState().configBranch, conversationId, turnCount);

      // Local modular config: save straight to disk (there's no branch/PR locally).
      if (isModular && !isWebsiteMode) {
        saveConfigTree();
        return;
      }

      if (ciConfigSettings?.usesRepositoryYml) {
        if (enableBranchSwitching && !pushRefusal) {
          openPushBranchDialog();
        } else {
          openUpdateConfigDialog();
        }
        return;
      }

      save(
        {
          projectSlug: appSlug,
          ymlString: getYmlString(),
          tabOpenDuringSave: currentPage,
          version: bitriseYmlStore.getState().version,
          conversationId,
        },
        {
          onError: (error: ClientError) => {
            if (error.status === 409) {
              handleSaveMergeConflict();
              return;
            }
            segmentTrack('Workflow Editor Invalid Yml Popup Shown', {
              source: 'save',
              tab_name: currentPage,
            });
            createBitkitToast({
              titleText: 'Failed to save changes',
              messageText: error.getResponseErrorMessage() || error.message || 'Something went wrong',
              variant: 'critical',
            });
          },
        },
      );
    },
    [
      currentPage,
      conversationId,
      turnCount,
      ciConfigSettings?.usesRepositoryYml,
      save,
      isModular,
      isWebsiteMode,
      saveConfigTree,
      appSlug,
      pushRefusal,
      enableBranchSwitching,
      openPushBranchDialog,
      openUpdateConfigDialog,
      handleSaveMergeConflict,
    ],
  );

  const onDiscard = () => {
    segmentTrack('Workflow Editor Discard Button Clicked', {
      tab_name: currentPage,
      ai_assistant_conversation_id: conversationId,
      turn_count: turnCount,
    });

    useWorkflowsPageStore.setState(useWorkflowsPageStore.getInitialState());
    usePipelinesPageStore.setState(usePipelinesPageStore.getInitialState());
    useStepBundlesPageStore.setState(useStepBundlesPageStore.getInitialState());
    useCiConfigExpertStore.setState(useCiConfigExpertStore.getInitialState());

    discardBitriseYmlDocument();
  };

  useEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's' && hasChanges && !isSavingConfig) {
      e.preventDefault();

      if (ymlStatus === 'invalid') {
        createBitkitToast({
          titleText: 'YAML is invalid',
          messageText: 'Please fix the errors in your YAML configuration before saving.',
          variant: 'critical',
        });
        return;
      }

      saveCIConfig('save_changes_keyboard_shortcut_pressed');
    }
  });

  // BitkitBreadcrumb types its children as breadcrumb elements only, so the conditional crumbs are
  // spread into an array rather than rendered with `&&`, which would widen them to `false`.
  //
  // The fixed crumbs are unmasked one by one on purpose — the project name between them is customer
  // data, so the Breadcrumb itself must stay masked.
  const breadcrumbItems = [
    ...(isWebsiteMode
      ? [
          <BitkitBreadcrumb.Item key="bitrise-ci" href="/dashboard" data-clarity-unmask="true">
            Bitrise CI
          </BitkitBreadcrumb.Item>,
        ]
      : []),
    ...(isWebsiteMode && appPath && appName
      ? [
          <BitkitBreadcrumb.Item key="app" href={appPath}>
            {appName}
          </BitkitBreadcrumb.Item>,
        ]
      : []),
    // Below tablet the header stays expanded and renders `title` as a visible heading, so the trail
    // drops its current item there to keep "CI configuration" from showing twice.
    ...(!isMobile
      ? [
          <BitkitBreadcrumb.CurrentItem key="ci-configuration" data-clarity-unmask="true">
            CI configuration
          </BitkitBreadcrumb.CurrentItem>,
        ]
      : []),
  ];

  // Passed as `undefined` rather than an empty wrapper when nothing would render — in CLI mode below
  // `tablet` every crumb condition is false and ConfigSettingsMenu is website-only, so the wrapper
  // would be empty. BitkitPageHeader decides its layout on the slot's presence, not its contents, so
  // an empty element still buys the sub-page padding and a headerBlock gap: the title sits ~24px
  // lower over nothing.
  const trail =
    breadcrumbItems.length > 0 || isWebsiteMode ? (
      <Box display="flex" alignItems="center" gap="8" minWidth={0}>
        <BitkitBreadcrumb>{breadcrumbItems}</BitkitBreadcrumb>
        {isWebsiteMode && <ConfigSettingsMenu />}
      </Box>
    ) : undefined;

  return (
    <>
      <BitkitPageHeader
        breadcrumb={trail}
        controls={
          <BitkitTooltip
            disabled={!visualEditorNotice}
            placement={isMobile ? 'bottom' : 'bottom-start'}
            text={visualEditorNotice?.description ?? ''}
          >
            <BitkitSegmentedControl
              size="sm"
              state={isConfigLoading ? 'disabled' : undefined}
              value={editorView}
              aria-label="Editor view"
              data-clarity-unmask="true"
              onValueChange={(details) => handleEditorViewChange(details.value)}
            >
              <BitkitSegmentedControl.Item icon={IconWebUi} value="visual" disabled={visualEditorNotice?.disabled}>
                Visual
              </BitkitSegmentedControl.Item>
              <BitkitSegmentedControl.Item icon={IconCode} value="yaml">
                YAML
              </BitkitSegmentedControl.Item>
            </BitkitSegmentedControl>
          </BitkitTooltip>
        }
        // Stays masked in recordings, deliberately. `title` is a string and the component exposes
        // no hook onto its `h1`, so the only way to opt it out is to tag the root — which opts out
        // the whole subtree, including the project name in the trail. Masking a fixed label costs a
        // little readability; unmasking customer data is a leak. From `tablet` up the heading is
        // `srOnly` anyway, and the visible label is the trail's current item, which is opted out.
        title="CI configuration"
        variant="minimal"
      >
        <BitkitButton
          size="sm"
          className="diff"
          variant="secondary"
          data-clarity-unmask="true"
          onClick={openDiffViewer}
          state={!hasChanges || isSavingConfig ? 'disabled' : undefined}
        >
          Show diff
        </BitkitButton>
        <BitkitButton
          size="sm"
          className="discard"
          variant="danger-secondary"
          data-clarity-unmask="true"
          onClick={onDiscard}
          state={!hasChanges || isSavingConfig ? 'disabled' : undefined}
        >
          Discard
        </BitkitButton>
        <BitkitTooltip
          disabled={ymlStatus !== 'invalid'}
          placement={isMobile ? 'bottom' : 'bottom-start'}
          text="YAML is invalid, please fix it before saving."
          // The button is disabled in exactly the state this explains, and a disabled button takes
          // no pointer events, so without a wrapper the tooltip could never open.
          wrapTrigger
        >
          <BitkitButton
            size="sm"
            className="save"
            variant="primary"
            data-clarity-unmask="true"
            onClick={() => saveCIConfig('save_changes_button')}
            state={isSavingConfig ? 'loading' : !hasChanges || ymlStatus === 'invalid' ? 'disabled' : undefined}
          >
            Save changes
          </BitkitButton>
        </BitkitTooltip>
      </BitkitPageHeader>
      {isModular ? (
        <GlobalDiffEditorDialog isOpen={isDiffViewerOpen} onClose={closeDiffViewer} />
      ) : (
        <DiffEditorDialog isOpen={isDiffViewerOpen} onClose={closeDiffViewer} />
      )}
      <ConfigMergeDialog
        isOpen={isMergeDialogOpen}
        onClose={closeMergeDialog}
        targetBranch={mergeDialogContext.targetBranch}
        isNewTargetBranch={mergeDialogContext.isNewTargetBranch}
        pushMessage={mergeDialogContext.pushMessage}
        onPushRefused={handlePushRefused}
      />
      {modularConflict && (
        <ModularConfigMergeDialog
          isOpen={isModularMergeDialogOpen}
          onClose={closeModularMergeDialog}
          branch={modularConflict.branch}
          message={modularConflict.message}
          conflict={modularConflict.conflict}
          onPushRefused={handlePushRefused}
        />
      )}
      <UpdateConfigurationDialog
        isOpen={isUpdateConfigDialogOpen}
        onClose={closeUpdateConfigDialog}
        pushRefusal={pushRefusal}
      />
      <PushBranchDialog
        isOpen={isPushBranchDialogOpen}
        onClose={() => {
          clearPushError();
          closePushBranchDialog();
        }}
        onCloseComplete={() => {
          openAfterPushDialogClosed.current?.();
          openAfterPushDialogClosed.current = undefined;
        }}
        isPushPending={isPushPending}
        pushError={pushError}
        onPush={handlePush}
        onManualUpdate={openUpdateConfigDialog}
      />
    </>
  );
};

export default Header;
