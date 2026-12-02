import {
  BitkitControlButton,
  IconChevronDown,
  IconChevronUp,
  IconLink,
  IconSettings,
  IconTrash,
} from '@bitrise/bitkit-v2';
import { Badge } from '@chakra-ui/react/badge';
import { Box } from '@chakra-ui/react/box';
import { Card, CardRootProps } from '@chakra-ui/react/card';
import { useDisclosure } from '@chakra-ui/react/hooks';
import { Text } from '@chakra-ui/react/text';
import { memo, PropsWithChildren, ReactNode, useMemo, useRef, useState } from 'react';

import { otherModulesLabel } from '@/components/EntityModuleProvenance';
import CrossFileJumpButton from '@/components/JumpToDefinitionLink/CrossFileJumpButton';
import LabelTooltip from '@/components/LabelTooltip';
import CardCollapse from '@/components/unified-editor/WorkflowCard/components/CardCollapse';
import PipelineService from '@/core/services/PipelineService';
import { useCrossFileEntity, useIsMergedConfigSelected, useOtherDefiningModules } from '@/hooks/useTree';
import useWorkflow from '@/hooks/useWorkflow';
import useWorkflowStackName from '@/hooks/useWorkflowStackName';

import WorkflowEmptyState from '../WorkflowEmptyState';
import ChainedWorkflowList from './components/ChainedWorkflowList';
import SortableWorkflowsContext from './components/SortableWorkflowsContext';
import WorkflowStepList from './components/WorkflowStepList';
import { useSelection, useWorkflowActions, WorkflowCardContextProvider } from './contexts/WorkflowCardContext';
import { SelectionParent, StepActions, WorkflowActions } from './WorkflowCard.types';

type ContentProps = {
  id: string;
  uses?: string;
  parallel?: string | number;
  isCollapsable?: boolean;
  containerProps?: CardRootProps;
  // Where the card is the page's subject, its settings are always in reach, not only on hover.
  isEditButtonAlwaysVisible?: boolean;
  // Keeps the header's hover actions (chain, settings, remove, jump) on screen, e.g. while the card is open and
  // in focus.
  areActionsVisible?: boolean;
  // Page-level actions for that subject (e.g. Run), always visible in the header.
  headerActions?: ReactNode;
  // Lets the parent own the expansion (e.g. the pipeline canvas opening a node on click).
  isExpanded?: boolean;
  onExpandedChange?: (isExpanded: boolean) => void;
};

const WorkflowName = ({ parallel, children }: PropsWithChildren<Pick<ContentProps, 'parallel'>>) => {
  const shouldDisplayAsParallelWorkflow = Boolean(parallel);

  if (!shouldDisplayAsParallelWorkflow) {
    return (
      <Text textStyle="body/md/semibold" truncate maxWidth="full">
        {children}
      </Text>
    );
  }

  let badgeContent = parallel;
  let tooltipText = `${parallel} parallel copies`;

  if (!PipelineService.isIntegerValue(parallel)) {
    badgeContent = '$';
    tooltipText = `Number of copies is calculated based on ${parallel} Env Var.`;
  }

  return (
    <Box display="flex" minWidth="0" maxWidth="100%" gap="4" alignItems="center">
      <Text textStyle="body/md/semibold" truncate maxWidth="full">
        {children}
      </Text>
      <LabelTooltip wrapTrigger text={tooltipText}>
        {/* Not BitkitBadge: even its xs size makes the card header taller. The overrides shrink the
            Bitkit badge recipe to fit the title line. */}
        <Badge minWidth="0" paddingBlock="0" paddingInline="4">
          {badgeContent}
        </Badge>
      </LabelTooltip>
    </Box>
  );
};

const WorkflowCardContent = memo(function WorkflowCardContent({
  id,
  uses,
  parallel,
  isCollapsable,
  containerProps,
  isEditButtonAlwaysVisible,
  headerActions,
  isExpanded,
  onExpandedChange,
  areActionsVisible,
}: ContentProps) {
  const workflowId = uses || id;

  const containerRef = useRef(null);
  const workflow = useWorkflow(workflowId, (s) => (s ? { title: s?.userValues?.title } : undefined));
  const stackName = useWorkflowStackName(workflowId);

  const { isCrossFile, hasDefinition } = useCrossFileEntity('workflows', workflowId);
  const otherModules = useOtherDefiningModules('workflows', workflowId);
  const isMergedView = useIsMergedConfigSelected();
  const showJumpButton = otherModules.nodeIds.length > 0 || (isMergedView && hasDefinition);

  const disclosure = useDisclosure({
    defaultOpen: !isCollapsable,
  });
  const isOpen = isExpanded ?? disclosure.open;
  const setIsOpen = (next: boolean) => {
    if (onExpandedChange) {
      onExpandedChange(next);
    } else if (next) {
      disclosure.onOpen();
    } else {
      disclosure.onClose();
    }
  };
  const onOpen = () => setIsOpen(true);
  const onToggle = () => setIsOpen(!isOpen);
  const { onCreateWorkflow, onChainWorkflow, onEditWorkflow, onRemoveWorkflow } = useWorkflowActions();

  const [isJumpPopoverOpen, setIsJumpPopoverOpen] = useState(false);

  const { isSelected } = useSelection();
  const isHighlighted = isSelected({ workflowId: id });
  const cardProps = useMemo(
    () => ({
      ...containerProps,
      ...(isHighlighted
        ? {
            outline: '2px solid',
            outlineColor: 'border/selected',
          }
        : {}),
    }),
    [containerProps, isHighlighted],
  );

  if (!workflow && !isCrossFile) {
    return <WorkflowEmptyState onCreateWorkflow={() => onCreateWorkflow?.()} />;
  }

  let subtitle = stackName;
  if (otherModules.nodeIds.length > 0) {
    subtitle = otherModulesLabel(otherModules);
  }
  if (uses) {
    subtitle = `Uses ${uses}`;
  }

  return (
    <Card.Root minWidth="0" width="full" {...cardProps}>
      <Card.Body padding="0">
        <Box display="flex" alignItems="center" paddingInline="8" paddingBlock="6" gap="4" className="group">
          {/* No expand/collapse for cross-file refs — their nested content lives in another file
              and isn't shown here, so the chevron is hidden rather than rendered disabled. */}
          {isCollapsable && !isCrossFile && (
            <BitkitControlButton
              size="xs"
              tabIndex={-1} // NOTE: Without this, the tooltip always appears when closing any drawers on the Workflows page.
              className="nopan"
              onClick={onToggle}
              icon={isOpen ? IconChevronUp : IconChevronDown}
              label={`${isOpen ? 'Collapse' : 'Expand'} Workflow details`}
            />
          )}

          <Box
            display="flex"
            flexDirection="column"
            alignItems="flex-start"
            justifyContent="center"
            flex="1"
            minWidth="0"
          >
            <WorkflowName parallel={parallel}>{uses ? id : workflow?.title || id}</WorkflowName>
            <Text textStyle="body/sm/regular" color="text/secondary" truncate maxWidth="full">
              {subtitle}
            </Text>
          </Box>

          {(onChainWorkflow ||
            (onEditWorkflow && !isEditButtonAlwaysVisible) ||
            onRemoveWorkflow ||
            showJumpButton) && (
            <Box
              display={areActionsVisible || isJumpPopoverOpen ? 'inline-flex' : 'none'}
              _groupHover={{ display: 'inline-flex' }}
            >
              {/* Chaining writes into the definition — hidden for cross-file refs (another file). */}
              {onChainWorkflow && !isCrossFile && (
                <BitkitControlButton
                  size="xs"
                  icon={IconLink}
                  label="Chain Workflows"
                  onClick={() => {
                    onOpen();
                    onChainWorkflow(id);
                  }}
                />
              )}
              {/* Jump takes the leading "primary action" slot for ghosts (where Chain is hidden),
                  matching the design's referenced-WF actions: jump → settings → remove. */}
              {showJumpButton && (
                // The picker lists every defining module (incl. the current one) so both occurrences of
                // a workflow defined here and elsewhere are reachable.
                <CrossFileJumpButton kind="workflows" id={workflowId} onOpenChange={setIsJumpPopoverOpen} />
              )}
              {onEditWorkflow && !isEditButtonAlwaysVisible && (
                <BitkitControlButton
                  size="xs"
                  icon={IconSettings}
                  label="Edit Workflow"
                  onClick={() => onEditWorkflow(id)}
                />
              )}
              {onRemoveWorkflow && (
                <BitkitControlButton
                  isDanger
                  size="xs"
                  icon={IconTrash}
                  label="Remove Workflow"
                  onClick={() => onRemoveWorkflow(id)}
                />
              )}
            </Box>
          )}
          {headerActions}
          {onEditWorkflow && isEditButtonAlwaysVisible && (
            <BitkitControlButton
              size="xs"
              icon={IconSettings}
              label="Edit Workflow"
              onClick={() => onEditWorkflow(id)}
            />
          )}
        </Box>

        {!isCrossFile && (
          <CardCollapse open={isOpen}>
            <SortableWorkflowsContext containerRef={containerRef}>
              <Box display="flex" flexDirection="column" gap="8" padding="8" ref={containerRef}>
                <ChainedWorkflowList
                  key={`${workflowId}->before_run`}
                  placement="before_run"
                  parentWorkflowId={workflowId}
                />
                <WorkflowStepList workflowId={workflowId} />
                <ChainedWorkflowList
                  key={`${workflowId}->after_run`}
                  placement="after_run"
                  parentWorkflowId={workflowId}
                />
              </Box>
            </SortableWorkflowsContext>
          </CardCollapse>
        )}
      </Card.Body>
    </Card.Root>
  );
});

type Selection = {
  selectedStepIndices?: number[];
  selectionParent?: SelectionParent;
  isAddingStep?: boolean;
};
type Props = ContentProps & WorkflowActions & StepActions & Selection;

const WorkflowCard = ({
  id,
  uses,
  parallel,
  isCollapsable,
  containerProps,
  isEditButtonAlwaysVisible,
  headerActions,
  isExpanded,
  onExpandedChange,
  areActionsVisible,
  selectedStepIndices = [],
  selectionParent,
  isAddingStep,
  ...actions
}: Props) => (
  <WorkflowCardContextProvider
    selectedStepIndices={selectedStepIndices}
    selectionParent={selectionParent}
    isAddingStep={isAddingStep}
    {...actions}
  >
    <WorkflowCardContent
      id={id}
      uses={uses}
      parallel={parallel}
      isCollapsable={isCollapsable}
      containerProps={containerProps}
      isEditButtonAlwaysVisible={isEditButtonAlwaysVisible}
      headerActions={headerActions}
      isExpanded={isExpanded}
      onExpandedChange={onExpandedChange}
      areActionsVisible={areActionsVisible}
    />
  </WorkflowCardContextProvider>
);

export default memo(WorkflowCard);
