import { Box } from '@chakra-ui/react/box';

import RuntimeUtils from '@/core/utils/RuntimeUtils';
import { useTree } from '@/hooks/useTree';
import OptimizeYouCiConfigBySplittingNotification from '@/pages/YmlPage/components/OptimizeYouCiConfigBySplittingNotification'; // TODO: implement onConfigSourceChangeSaved function
import VisualEditorNotification from '@/pages/YmlPage/components/VisualEditorNotification';
import YourCiConfigIsSplitNotification from '@/pages/YmlPage/components/YourCiConfigIsSplitNotification';

import ModularYmlEditor from './components/ModularYmlEditor';
import YmlEditor from './components/YmlEditor';

const YmlPage = () => {
  const isWebsiteMode = RuntimeUtils.isWebsiteMode();
  const isModular = Boolean(useTree());

  return (
    <Box height="100%" display="flex" flexDirection="column">
      <VisualEditorNotification />
      <Box
        flexGrow="1"
        flexShrink="1"
        paddingBlock="12"
        // The Monaco theme's background (always dark), so the padding around the editor doesn't show.
        backgroundColor="neutral-dark.95"
        position="relative"
        isolation="isolate"
      >
        {isWebsiteMode && !isModular && <YourCiConfigIsSplitNotification />}
        {isWebsiteMode && !isModular && <OptimizeYouCiConfigBySplittingNotification />}
        {isModular ? <ModularYmlEditor /> : <YmlEditor />}
      </Box>
    </Box>
  );
};

export default YmlPage;
