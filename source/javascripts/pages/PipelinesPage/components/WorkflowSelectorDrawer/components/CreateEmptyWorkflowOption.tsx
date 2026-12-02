import { IconPlus } from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Card } from '@chakra-ui/react/card';
import { Text } from '@chakra-ui/react/text';

type Props = {
  onClick: VoidFunction;
};

// The first option in the Add Workflows list: a new, empty Workflow, named in the create dialog and added
// to the Pipeline right away. It matches the Workflow cards below it, with a plus in place of their details.
const CreateEmptyWorkflowOption = ({ onClick }: Props) => (
  <Card.Root elevation={false} interactive paddingSize="xs" role="button" onClick={onClick} data-clarity-unmask="true">
    <Card.Body>
      <Box display="flex" alignItems="center" gap="8">
        <IconPlus size="16" color="icon/interactive" />
        <Text textStyle="body/lg/semibold">Empty Workflow</Text>
      </Box>
      <Text textStyle="body/sm/regular" color="text/secondary">
        Start from scratch and add Steps
      </Text>
    </Card.Body>
  </Card.Root>
);

export default CreateEmptyWorkflowOption;
