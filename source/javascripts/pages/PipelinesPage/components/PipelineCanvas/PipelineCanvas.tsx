import { Box } from '@chakra-ui/react/box';
import { useToken } from '@chakra-ui/react/styled-system';
import { Background, BackgroundVariant, Controls, MiniMap } from '@xyflow/react';

import {
  CANVAS_DOT_COLOR,
  CANVAS_DOT_GAP,
  CANVAS_DOT_SIZE,
  CANVAS_EDGE_SHADOW,
} from '@/components/unified-editor/canvasDots';
import { STEP_CANVAS_ATTRIBUTE } from '@/components/unified-editor/WorkflowCard/hooks/useDeleteSelectedStepsOnKey';
import useBitriseYmlStore from '@/hooks/useBitriseYmlStore';

import usePipelineSelector from '../../hooks/usePipelineSelector';
import Toolbar, { FLOATING_CONTROLS_INSET, floatingControlsProps, PipelineActionsProvider } from '../Toolbar/Toolbar';
import GraphPipelineCanvas from './GraphPipelineCanvas/GraphPipelineCanvas';
import PipelineConversionNotification from './PipelineConversionNotification';
import PipelineConversionSignposting from './PipelineConversionSignposting';
import StagedPipelineCanvas from './StagedPipelineCanvas/StagedPipelineCanvas';

// React Flow's Controls and MiniMap take their colours from its --xy-* variables, which default to fixed greys.
// Pointed at Bitkit's semantic tokens they follow the colour mode with the rest of the canvas. Its own dark
// mode (colorMode="dark") would instead paint the canvas #141414 over background/secondary.
const XY_COLOR_TOKENS = [
  'background/primary',
  'background/hover',
  'background/active',
  'background/tertiary',
  'border/minimal',
  'icon/secondary',
  'icon/primary',
];

const useXyColorVariables = () => {
  const [surface, hover, active, mask, border, icon, iconHover] = useToken('colors', XY_COLOR_TOKENS);
  return {
    '--xy-controls-button-background-color': surface,
    '--xy-controls-button-background-color-hover': hover,
    '--xy-controls-button-border-color': border,
    '--xy-controls-button-color': icon,
    '--xy-controls-button-color-hover': iconHover,
    '--xy-minimap-background-color': surface,
    '--xy-minimap-mask-background-color': `color-mix(in srgb, ${mask} 60%, transparent)`,
    '--xy-minimap-node-background-color': active,
  };
};

const PipelineCanvas = () => {
  const { selectedPipeline } = usePipelineSelector();
  const variant = useBitriseYmlStore(({ yml }) => (yml.pipelines?.[selectedPipeline]?.workflows ? 'graph' : 'staged'));
  const CanvasComponent = variant === 'graph' ? GraphPipelineCanvas : StagedPipelineCanvas;
  const xyColorVariables = useXyColorVariables();

  return (
    <PipelineActionsProvider>
      <PipelineConversionSignposting />
      <PipelineConversionNotification />
      <Box flex="1" minHeight="0" display="flex" flexDirection="column">
        <Box
          background="background/secondary"
          flex="1"
          minHeight="0"
          position="relative"
          userSelect="none"
          {...{ [STEP_CANVAS_ATTRIBUTE]: '' }}
          // The shared canvas dot grid; React Flow's own pattern, so it pans and zooms with the Pipeline.
          css={{ ...xyColorVariables, '& .react-flow__background-pattern.dots': { fill: CANVAS_DOT_COLOR } }}
          // The shared canvas edge shadow, on a layer over React Flow that clicks pass through.
          _after={{
            content: '""',
            position: 'absolute',
            inset: '0',
            zIndex: '5',
            pointerEvents: 'none',
            boxShadow: CANVAS_EDGE_SHADOW,
          }}
        >
          {/* The Pipeline's name, menu and Run float over the canvas's top-left; the graph starts below them. */}
          <Box
            {...floatingControlsProps}
            position="absolute"
            top={`${FLOATING_CONTROLS_INSET}px`}
            left={`${FLOATING_CONTROLS_INSET}px`}
            zIndex="10"
          >
            <Toolbar />
          </Box>
          <CanvasComponent key={selectedPipeline} proOptions={{ hideAttribution: true }}>
            <Background variant={BackgroundVariant.Dots} gap={CANVAS_DOT_GAP} size={CANVAS_DOT_SIZE} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable zoomStep={1} />
          </CanvasComponent>
        </Box>
      </Box>
    </PipelineActionsProvider>
  );
};

export default PipelineCanvas;
