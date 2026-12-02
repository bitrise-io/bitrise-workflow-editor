import { BitkitButton, BitkitTabs, IconSparkleFilled } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';

import LabelTooltip from '@/components/LabelTooltip';
import FloatingDrawer, {
  FloatingDrawerBody,
  FloatingDrawerCloseButton,
  FloatingDrawerContent,
  FloatingDrawerHeader,
  FloatingDrawerProps,
  FloatingDrawerTitle,
} from '@/components/unified-editor/FloatingDrawer/FloatingDrawer';
import useAIButton from '@/hooks/useAIButton';
import { PipelineConfigTab } from '@/pages/PipelinesPage/PipelinesPage.store';

import PropertiesTab from './tabs/PropertiesTab';
import TriggersTab from './tabs/TriggersTab';

type Props = Omit<FloatingDrawerProps, 'children'> & {
  pipelineId: string;
  initialTab?: PipelineConfigTab;
};

const PipelineConfigDrawer = ({ pipelineId, initialTab, ...props }: Props) => {
  const {
    isVisible: isAIButtonVisible,
    tooltipLabel,
    getAIButtonProps,
  } = useAIButton({ action: 'explain_pipeline', source: 'pipeline_drawer', yamlSelector: `pipelines.${pipelineId}` });
  const { isDisabled: isAIButtonDisabled, onClick: onAIButtonClick } = getAIButtonProps();

  if (!pipelineId) {
    return null;
  }

  return (
    <BitkitTabs.Root defaultValue={initialTab ?? 'properties'}>
      <FloatingDrawer {...props}>
        <FloatingDrawerContent>
          <FloatingDrawerCloseButton />
          <FloatingDrawerHeader>
            <Box display="flex" gap="16">
              <FloatingDrawerTitle>{pipelineId}</FloatingDrawerTitle>
              {isAIButtonVisible && (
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
            <BitkitTabs.List marginBlockStart="16" data-clarity-unmask="true">
              <BitkitTabs.Trigger value="properties">Properties</BitkitTabs.Trigger>
              <BitkitTabs.Trigger value="triggers">Triggers</BitkitTabs.Trigger>
            </BitkitTabs.List>
          </FloatingDrawerHeader>
          <FloatingDrawerBody>
            <BitkitTabs.ContentGroup>
              <BitkitTabs.Content value="properties">
                <PropertiesTab onDelete={props.onClose} pipelineId={pipelineId} />
              </BitkitTabs.Content>
              <BitkitTabs.Content value="triggers">
                <TriggersTab pipelineId={pipelineId} />
              </BitkitTabs.Content>
            </BitkitTabs.ContentGroup>
          </FloatingDrawerBody>
        </FloatingDrawerContent>
      </FloatingDrawer>
    </BitkitTabs.Root>
  );
};

export default PipelineConfigDrawer;
