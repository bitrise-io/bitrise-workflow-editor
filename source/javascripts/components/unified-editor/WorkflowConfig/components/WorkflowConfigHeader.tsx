import { BitkitButton, BitkitHeading, BitkitTabs, IconSparkleFilled } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Text } from '@chakra-ui/react/text';

import EntityModuleProvenance from '@/components/EntityModuleProvenance';
import JumpToDefinitionLink from '@/components/JumpToDefinitionLink/JumpToDefinitionLink';
import LabelTooltip from '@/components/LabelTooltip';
import { FloatingDrawerTitle } from '@/components/unified-editor/FloatingDrawer/FloatingDrawer';
import WorkflowService from '@/core/services/WorkflowService';
import useAIButton from '@/hooks/useAIButton';
import useDependantWorkflows from '@/hooks/useDependantWorkflows';
import { useCrossFileEntity, useIsMergedConfigSelected, useOtherDefiningModules } from '@/hooks/useTree';
import { usePipelinesPageStore } from '@/pages/PipelinesPage/PipelinesPage.store';

import { useWorkflowConfigContext, useWorkflowConfigId } from '../WorkflowConfig.context';
import { WorkflowConfigTab } from '../WorkflowConfig.types';

type Props = {
  variant: 'panel' | 'drawer';
  withExplain?: boolean;
  context: 'pipeline' | 'workflow';
  parentWorkflowId?: string;
};

const WorkflowConfigHeader = ({ variant, context, parentWorkflowId, withExplain = variant === 'panel' }: Props) => {
  const id = useWorkflowConfigId();
  const title = useWorkflowConfigContext((s) => s?.userValues?.title);

  const dependants = useDependantWorkflows({ workflowId: id });

  const { isCrossFile, hasDefinition } = useCrossFileEntity('workflows', id);
  const otherModules = useOtherDefiningModules('workflows', id);
  const isMergedView = useIsMergedConfigSelected();
  const showDefinitionLink = otherModules.nodeIds.length > 0 || (isMergedView && hasDefinition);

  const showSubTitle = context === 'workflow';
  const shouldShowTriggersTab = !parentWorkflowId && !WorkflowService.isUtilityWorkflow(id) && context === 'workflow';

  const pipelineId = usePipelinesPageStore((s) => s.pipelineId);
  const yamlSelector =
    context === 'pipeline' && pipelineId ? `pipelines.${pipelineId}.workflows.${id}` : `workflows.${id}`;

  const {
    isVisible: isAIButtonVisible,
    tooltipLabel,
    getAIButtonProps,
  } = useAIButton({
    action: 'explain_workflow',
    source: 'workflow_canvas',
    yamlSelector,
  });
  const { isDisabled: isAIButtonDisabled, onClick: onAIButtonClick } = getAIButtonProps();

  return (
    <>
      <Box
        display="flex"
        alignItems="center"
        gap="16"
        paddingBlockStart={variant === 'panel' ? '24' : '0'}
        paddingInline={variant === 'panel' ? '24' : '0'}
      >
        <div>
          {variant === 'drawer' ? (
            <FloatingDrawerTitle>{title || id || 'Workflow'}</FloatingDrawerTitle>
          ) : (
            <BitkitHeading as="h3">{title || id || 'Workflow'}</BitkitHeading>
          )}
          {showSubTitle && !isCrossFile && (
            <Text textStyle="body/md/regular" color="text/secondary">
              {WorkflowService.getUsedByText(dependants)}
            </Text>
          )}
          {showDefinitionLink && (
            <Text textStyle="body/md/regular" color="text/secondary">
              <EntityModuleProvenance
                kind="workflows"
                id={id}
                pathTextStyle="body/md/semibold"
                fallback={<JumpToDefinitionLink kind="workflows" id={id} />}
              />
            </Text>
          )}
        </div>
        {isAIButtonVisible && withExplain && (
          <LabelTooltip text={tooltipLabel ?? ''} disabled={!tooltipLabel}>
            <BitkitButton
              state={isAIButtonDisabled ? 'disabled' : undefined}
              icon={IconSparkleFilled}
              size="sm"
              variant="ai-secondary"
              onClick={onAIButtonClick}
            >
              Explain
            </BitkitButton>
          </LabelTooltip>
        )}
      </Box>
      <BitkitTabs.List
        // In the drawer, the drawer's recipe lines the tabs up with the header.
        paddingInline={variant === 'panel' ? '8' : undefined}
        marginBlockStart="16"
        data-clarity-unmask="true"
      >
        <BitkitTabs.Trigger value={WorkflowConfigTab.CONFIGURATION}>Configuration</BitkitTabs.Trigger>
        <BitkitTabs.Trigger value={WorkflowConfigTab.PROPERTIES} disabled={isCrossFile}>
          Properties
        </BitkitTabs.Trigger>
        {shouldShowTriggersTab && (
          <BitkitTabs.Trigger value={WorkflowConfigTab.TRIGGERS} disabled={isCrossFile}>
            Triggers
          </BitkitTabs.Trigger>
        )}
      </BitkitTabs.List>
    </>
  );
};

export default WorkflowConfigHeader;
