import {
  BitkitCheckbox,
  BitkitControlButton,
  BitkitTextArea,
  BitkitTextInput,
  IconDollar,
  IconMinusCircle,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Text } from '@chakra-ui/react/text';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ReactNode, useState } from 'react';

import DragHandle from '@/components/DragHandle/DragHandle';
import { EnvVar } from '@/core/models/EnvVar';
import EnvVarService from '@/core/services/EnvVarService';
import { useIsReadOnlyView } from '@/hooks/useTree';
import ignore1Password from '@/utils/ignore1Password';

export type SortableEnvVar = EnvVar & {
  uniqueId: string;
};

export type SortableEnvVarItemProps = {
  env: SortableEnvVar;
  isDragging?: boolean;
  onRemove?: () => void;
  onKeyChange?: (key: string) => void;
  onValueChange?: (value: string) => void;
  onIsExpandChange?: (isExpand: boolean) => void;
  /** Read-only views: a jump-to-definition arrow rendered in place of the remove button. */
  jumpButton?: ReactNode;
};

const SortableEnvVarItem = ({
  env,
  isDragging,
  onRemove,
  onKeyChange,
  onValueChange,
  onIsExpandChange,
  jumpButton,
}: SortableEnvVarItemProps) => {
  const isReadOnlyView = useIsReadOnlyView();
  const sortable = useSortable({ id: env.uniqueId, data: env, disabled: isReadOnlyView });

  const [errors, setErrors] = useState({
    key: EnvVarService.validateKey(env.key),
  });

  const handleKeyChange = (key: string) => {
    onKeyChange?.(key);
    setErrors((prevErrors) => ({ ...prevErrors, key: EnvVarService.validateKey(key) }));
  };

  const handleValueChange = (value: string) => {
    onValueChange?.(value);
  };

  const handleIsExpandChange = (isExpand: boolean) => {
    onIsExpandChange?.(isExpand);
  };

  return (
    <Box
      ref={sortable.setNodeRef}
      display="flex"
      className="group"
      position="relative"
      borderBottom="1px solid"
      borderColor="border/minimal"
      // The dragged copy renders inside the card, where elevation/raised is off; raised-hover isn't.
      {...(isDragging ? { backgroundColor: 'surface/raised', boxShadow: 'elevation/raised-hover' } : {})}
      {...(sortable.isDragging ? { backgroundColor: 'background/active' } : {})}
      style={{
        transition: sortable.transition,
        transform: CSS.Transform.toString(sortable.transform),
      }}
    >
      <DragHandle
        withGroupHover
        isDisabled={isReadOnlyView}
        ref={sortable.setActivatorNodeRef}
        visibility={sortable.isDragging ? 'hidden' : 'visible'}
        {...sortable.listeners}
        {...sortable.attributes}
      />
      <Box
        padding="16"
        paddingInlineStart="8"
        gap="16"
        flex="1"
        display="flex"
        flexDirection="column"
        visibility={sortable.isDragging ? 'hidden' : 'visible'}
      >
        <Box display="flex" alignItems="top" gap="8">
          <BitkitTextInput
            optional
            flex="1"
            size="md"
            value={env.key}
            label="Key"
            labelHidden
            startElement={<IconDollar size="16" />}
            placeholder="Enter key"
            state={isReadOnlyView ? 'disabled' : undefined}
            onValueChange={handleKeyChange}
            errorText={errors.key !== true ? errors.key : undefined}
            inputRef={ignore1Password}
          />
          <Text color="text/tertiary" paddingBlockStart="8">
            =
          </Text>
          <BitkitTextArea
            ref={ignore1Password}
            optional
            flex="1"
            autoresize
            rows={1}
            size="md"
            label="Value"
            labelHidden
            placeholder="Enter value"
            value={env.value}
            state={isReadOnlyView ? 'disabled' : undefined}
            onValueChange={handleValueChange}
          />
          {isReadOnlyView && jumpButton ? (
            // Center the small (xs) jump arrow against the value input rather than top-aligning it.
            <Box marginInlineStart="8" alignSelf="center">
              {jumpButton}
            </Box>
          ) : (
            <BitkitControlButton
              isDanger
              marginInlineStart="8"
              size="md"
              label="Remove"
              icon={IconMinusCircle}
              state={isReadOnlyView ? 'disabled' : undefined}
              onClick={() => onRemove?.()}
            />
          )}
        </Box>
        <BitkitCheckbox
          labelText="Replace variables in inputs"
          checked={env.isExpand !== false}
          state={isReadOnlyView ? 'disabled' : undefined}
          onCheckedChange={({ checked }) => handleIsExpandChange(checked === true)}
        />
      </Box>
    </Box>
  );
};

export default SortableEnvVarItem;
