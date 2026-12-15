import { BitkitAlert, BitkitButton, BitkitDialog, IconArrowLeft, IconArrowRight } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Text } from '@chakra-ui/react/text';
import { DiffEditor, MonacoDiffEditor } from '@monaco-editor/react';
import { useQuery } from '@tanstack/react-query';
import { toMerged } from 'es-toolkit';
import { useRef, useState } from 'react';
import { useEventListener } from 'usehooks-ts';

import LoadingState from '@/components/LoadingState';
import {
  trackConfigMergePopupDismissed,
  trackConfigMergeSaveClicked,
} from '@/core/analytics/ConfigManagementAnalytics';
import BitriseYmlApi from '@/core/api/BitriseYmlApi';
import { ClientError } from '@/core/api/client';
import {
  applySaveResult,
  forceRefreshStates,
  getYmlString,
  updateBitriseYmlDocumentByString,
} from '@/core/stores/BitriseYmlStore';
import { BITRISE_DARK_THEME_ID } from '@/core/utils/MonacoTheme';
import PageProps from '@/core/utils/PageProps';
import { useSaveCiConfig } from '@/hooks/useCiConfig';
import useCurrentPage from '@/hooks/useCurrentPage';
import useModelValidationStatus from '@/hooks/useModelValidationStatus';
import useMountedWhileOpen from '@/hooks/useMountedWhileOpen';
import usePushBranch, { PushRefusal } from '@/hooks/usePushBranch';

import YmlValidationBadge from '../YmlValidationBadge';
import { diffEditorOptions, mergeYamls, readOnlyDiffEditorOptions } from './mergeYamls';

type Props = {
  isOpen: boolean;
  onClose: VoidFunction;
  targetBranch: string;
  isNewTargetBranch: boolean;
  /** Set when the conflict came from a push: the result is then pushed to `targetBranch` with this message. */
  pushMessage?: string;
  onPushRefused?: (refusal: PushRefusal) => void;
};

function useInitialCiConfigs(remoteBranch?: string) {
  const projectSlug = PageProps.appSlug();

  type Response = {
    yourYml: string;
    baseYml: string;
    remoteYml: string;
    remoteVersion: string;
    remoteCommitSha?: string;
  };

  return useQuery<Response, ClientError>({
    queryKey: ['initial-ci-configs', projectSlug, remoteBranch],
    queryFn: async ({ signal }) => {
      return {
        yourYml: getYmlString(),
        baseYml: getYmlString('savedYmlDocument'),
        ...(await BitriseYmlApi.getCiConfig({ projectSlug, signal, branch: remoteBranch }).then(async (res) => ({
          remoteYml: res.ymlString,
          remoteVersion: res.version,
          remoteCommitSha: res.commitSha,
        }))),
      };
    },
  });
}

const ConfigMergeDialogContent = ({
  isOpen,
  onClose,
  onExitComplete,
  targetBranch,
  isNewTargetBranch,
  pushMessage,
  onPushRefused,
}: Props & { onExitComplete: VoidFunction }) => {
  const isPushConflict = pushMessage !== undefined;
  const currentPage = useCurrentPage();
  const [clientError, setClientError] = useState<Error>();
  const {
    data,
    error: initialError,
    isFetching,
    refetch,
  } = useInitialCiConfigs(isPushConflict ? targetBranch : undefined);
  const finalYmlEditor = useRef<ReturnType<MonacoDiffEditor['getModifiedEditor']>>();
  const [nextData, setNextData] = useState<Partial<ReturnType<typeof useInitialCiConfigs>['data']>>();
  // NOTE: Optimistic initial status, the actual status will be updated on editor mount when we subscribe to the model
  const [ymlStatus, subscribeToModel] = useModelValidationStatus('valid');
  const {
    yourYml = '',
    baseYml = '',
    remoteYml = '',
    remoteVersion,
    remoteCommitSha,
  } = toMerged(data ?? {}, nextData ?? {});
  const { mergedYml, decorations } = mergeYamls(yourYml, baseYml, remoteYml);

  const {
    error: saveError,
    mutate: saveCiConfig,
    isPending: isSaving,
  } = useSaveCiConfig({
    onSuccess: (result) => {
      applySaveResult(result);
      forceRefreshStates();
      onClose();
    },
  });

  const mergeAgain = () => {
    refetch();
    setNextData({ yourYml: finalYmlEditor.current?.getValue(), baseYml: remoteYml });
    setClientError(new Error('There are changes outside your current editing session.'));
  };

  const { isPushPending, pushBranch, pushError, clearPushError } = usePushBranch({
    onSuccess: onClose,
    onPushRefused,
    onMergeConflict: mergeAgain,
  });

  const isApplying = isSaving || isPushPending;
  const isLoading = isApplying || isFetching;

  const onFinalYmlEditorMount = (editor: MonacoDiffEditor) => {
    finalYmlEditor.current = editor.getModifiedEditor();

    finalYmlEditor.current?.onDidChangeModelContent((e) => {
      const removableDecorationIds = e.changes.reduce<Set<string>>((acc, c) => {
        const { startLineNumber, endLineNumber } = c.range;

        for (let i = startLineNumber; i <= endLineNumber; i++) {
          finalYmlEditor.current?.getLineDecorations(i)?.forEach((d) => {
            if (d.options.blockClassName === 'conflict') {
              acc.add(d.id);
            }
          });
        }

        return acc;
      }, new Set<string>([]));

      finalYmlEditor.current?.removeDecorations(Array.from(removableDecorationIds));
    });

    editor.createDecorationsCollection(decorations);

    // Subscribe to marker changes on the modified model for validation status
    const model = finalYmlEditor.current?.getModel();
    if (model) {
      subscribeToModel(model);
    }
  };

  const handleCancel = () => {
    onClose();
    trackConfigMergePopupDismissed(currentPage);
  };

  const handleSave = () => {
    const ymlString = finalYmlEditor.current?.getValue();

    if (!ymlString) {
      return;
    }

    try {
      setClientError(undefined);
      clearPushError();
      if (isPushConflict) {
        updateBitriseYmlDocumentByString(ymlString);
        forceRefreshStates();
        pushBranch({ branch: targetBranch, message: pushMessage, baseCommitSha: remoteCommitSha });
      } else {
        saveCiConfig(
          {
            ymlString,
            version: remoteVersion,
            projectSlug: PageProps.appSlug(),
            tabOpenDuringSave: currentPage,
          },
          {
            onError: (error) => {
              if (error.status === 409) {
                mergeAgain();
              }
            },
          },
        );
      }
      trackConfigMergeSaveClicked(currentPage, targetBranch, isNewTargetBranch);
    } catch (error) {
      setClientError(error as Error);
    }
  };

  useEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        e.stopPropagation();

        if (ymlStatus !== 'invalid') {
          handleSave();
        }
      }
    },
    undefined,
    { capture: true },
  );

  const isReady = !isFetching && !initialError && !!data;

  return (
    <BitkitDialog
      size="full"
      title={
        <Box as="span" display="flex" gap="16" alignItems="center">
          Review changes
          {isReady && <YmlValidationBadge status={ymlStatus} />}
        </Box>
      }
      open={isOpen}
      onOpenChange={({ open }) => {
        if (!open) handleCancel();
      }}
      onExitComplete={onExitComplete}
      state={isApplying ? 'loading' : undefined}
      footerButtons={
        isReady && (
          <>
            <BitkitButton variant="secondary" state={isLoading ? 'disabled' : undefined} onClick={handleCancel}>
              Cancel
            </BitkitButton>
            <BitkitButton
              state={isLoading ? 'loading' : ymlStatus === 'invalid' ? 'disabled' : undefined}
              disabledReason="YAML is invalid, please fix it before applying changes"
              onClick={handleSave}
            >
              Apply changes
            </BitkitButton>
          </>
        )
      }
    >
      {isFetching && <LoadingState />}
      {!isFetching && !isReady && (
        <BitkitAlert
          variant="critical"
          titleText="Error fetching initial configs"
          messageText={initialError?.message || 'Initial configs not found'}
        />
      )}
      {isReady && (
        <>
          <Text>
            There are changes outside your current editing session. Review the differences and resolve any conflicts to
            proceed.
          </Text>
          <Box
            display="grid"
            flex="1"
            gridTemplateColumns="minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(0, 1fr)"
            gridTemplateRows="auto minmax(0, 1fr)"
            gap="4"
            css={{
              '& .monaco-diff-editor .conflict': {
                border: '1px solid',
                borderColor: 'border/error',
              },
            }}
          >
            <Text gridColumn="1" textStyle="body/md/semibold">
              Your changes
            </Text>
            <Box gridRow="2" borderRadius="8" overflow="hidden" background="neutral-dark.95" opacity="0.9">
              <DiffEditor
                theme={BITRISE_DARK_THEME_ID}
                language="yaml"
                original={baseYml}
                modified={yourYml}
                options={readOnlyDiffEditorOptions}
                keepCurrentModifiedModel
                keepCurrentOriginalModel
              />
            </Box>

            <IconArrowRight gridRow="2" alignSelf="center" color="icon/tertiary" />

            <Text gridColumn="3" textStyle="body/md/semibold">
              Results
            </Text>
            <Box gridRow="2" borderRadius="8" overflow="hidden" background="neutral-dark.95">
              <DiffEditor
                theme={BITRISE_DARK_THEME_ID}
                language="yaml"
                original={baseYml}
                modified={mergedYml}
                options={diffEditorOptions}
                keepCurrentModifiedModel
                keepCurrentOriginalModel
                onMount={onFinalYmlEditorMount}
              />
            </Box>

            <IconArrowLeft gridRow="2" alignSelf="center" color="icon/tertiary" />

            <Text gridColumn="5" textStyle="body/md/semibold">
              Remote changes
            </Text>
            <Box gridRow="2" borderRadius="8" overflow="hidden" background="neutral-dark.95" opacity="0.9">
              <DiffEditor
                theme={BITRISE_DARK_THEME_ID}
                language="yaml"
                original={baseYml}
                modified={remoteYml}
                options={readOnlyDiffEditorOptions}
                keepCurrentModifiedModel
                keepCurrentOriginalModel
              />
            </Box>
          </Box>
          <BitkitAlert
            variant="info"
            titleText="Merge conflict auto-resolution"
            messageText="In case of a conflict, remote changes will take priority over your local changes. To retain your changes, edit the results before saving."
          />
          {(clientError || saveError || pushError) && (
            <BitkitAlert
              variant="critical"
              titleText="Error saving..."
              messageText={
                clientError?.message ||
                pushError?.message ||
                saveError?.getResponseErrorMessage() ||
                saveError?.message ||
                'Unknown error'
              }
            />
          )}
        </>
      )}
    </BitkitDialog>
  );
};

const ConfigMergeDialog = (props: Props) => {
  const { isMounted, onExitComplete } = useMountedWhileOpen(props.isOpen);

  if (!isMounted) {
    return null;
  }

  return <ConfigMergeDialogContent {...props} onExitComplete={onExitComplete} />;
};

export default ConfigMergeDialog;
