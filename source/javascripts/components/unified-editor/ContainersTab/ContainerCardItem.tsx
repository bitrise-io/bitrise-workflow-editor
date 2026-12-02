import { BitkitCheckbox, BitkitControlButton, BitkitTable, IconMinusCircle } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Text } from '@chakra-ui/react/text';

import CrossFileJumpButton from '@/components/JumpToDefinitionLink/CrossFileJumpButton';
import LabelTooltip from '@/components/LabelTooltip';
import { segmentTrack } from '@/core/analytics/SegmentBaseTracking';
import { Container, ContainerReference } from '@/core/models/Container';
import GlobalProps from '@/core/utils/GlobalProps';
import PageProps from '@/core/utils/PageProps';
import { useIsReadOnlyView } from '@/hooks/useTree';

import { ContainerReferenceSource } from './ContainersMenu';

type ContainerCardItemProps = {
  container?: Container;
  isDisabled?: boolean;
  onRecreate: (containerId: string, recreate: boolean) => void;
  onRemove: (containerId: string) => void;
  reference: ContainerReference;
  source: ContainerReferenceSource;
  stepBundleId?: string;
  stepId?: string;
  stepVersion?: string;
};

const ContainerCardItem = (props: ContainerCardItemProps) => {
  const { container, isDisabled, onRecreate, onRemove, reference, source, stepId, stepBundleId, stepVersion } = props;
  const isReadOnlyView = useIsReadOnlyView();

  const handleRemove = () => {
    onRemove(reference.id);
    segmentTrack('Container Unassigned', {
      app_slug: PageProps.appSlug(),
      workspace_slug: GlobalProps.workspaceSlug(),
      source: source,
      container_type: container?.userValues.type,
      container_unique_id: reference.id,
      container_image: container?.userValues.image,
      step_id: stepId,
      step_bundle_id: stepBundleId,
      step_version: stepVersion,
    });
  };

  return (
    <BitkitTable.Row key={reference.id}>
      <BitkitTable.Cell>
        <Text textStyle="body/md/regular" color="text/body" truncate maxWidth="full">
          {reference.id}
        </Text>
        <Text textStyle="body/sm/regular" color="text/secondary" truncate maxWidth="full">
          {container?.userValues.image}
        </Text>
      </BitkitTable.Cell>
      <BitkitTable.Cell>
        <LabelTooltip text="Edit containers in the Step bundle definition." disabled={!isDisabled}>
          <Box display="inline-block">
            <BitkitCheckbox
              labelText="Recreate container"
              size="md"
              checked={reference.recreate}
              onCheckedChange={({ checked }) => onRecreate(reference.id, checked === true)}
              value={reference.id}
              state={isDisabled || isReadOnlyView ? 'disabled' : undefined}
            />
          </Box>
        </LabelTooltip>
      </BitkitTable.Cell>
      <BitkitTable.Cell>
        <Box display="flex" alignItems="center" justifyContent="flex-end" gap="4">
          {/* Jump to where the container is defined (a file picker when it's defined across modules). */}
          <CrossFileJumpButton kind="containers" id={reference.id} />
          {/* Read-only (merged/ghost) view has no CTAs — the remove button is hidden, not disabled. */}
          {!isReadOnlyView && (
            <BitkitControlButton
              label={isDisabled ? 'Edit containers in the Step bundle definition.' : 'Delete container'}
              icon={IconMinusCircle}
              isDanger
              state={isDisabled ? 'disabled' : undefined}
              onClick={handleRemove}
            />
          )}
        </Box>
      </BitkitTable.Cell>
    </BitkitTable.Row>
  );
};

export default ContainerCardItem;
