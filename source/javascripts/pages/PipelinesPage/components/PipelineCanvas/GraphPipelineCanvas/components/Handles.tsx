import { Box, type BoxProps } from '@chakra-ui/react/box';
import { Icon } from '@chakra-ui/react/icon';
import { useToken } from '@chakra-ui/react/styled-system';
import { Handle, HandleProps, Position, useConnection, useEdges, useNodeId, useReactFlow } from '@xyflow/react';
import { CSSProperties, useRef } from 'react';
import { useHover } from 'usehooks-ts';

import { useIsReadOnlyView } from '@/hooks/useTree';

import usePipelineSelector from '../../../../hooks/usePipelineSelector';
import { PipelinesPageDialogType, usePipelinesPageStore } from '../../../../PipelinesPage.store';
import { PLACEHOLDER_NODE_ID, WORKFLOW_NODE_HEIGHT } from '../GraphPipelineCanvas.const';
import createPlaceholderEdge from '../utils/createPlaceholderEdge';
import createPlaceholderNode from '../utils/createPlaceholderNode';

// React Flow's <Handle> takes a plain inline style, so the colours are resolved from the theme here.
const HANDLE_COLOR_TOKENS = ['color/neutral/moderate', 'border/hover', 'interactive/base'];

const useHandleColors = () => {
  const [base, highlighted, selected] = useToken('colors', HANDLE_COLOR_TOKENS);
  return { base, highlighted, selected };
};

const defaultHandleStyle = (background: string, overrides?: CSSProperties): CSSProperties => ({
  width: 12,
  height: 12,
  border: 'none',
  borderRadius: 12,
  pointerEvents: 'none',
  top: WORKFLOW_NODE_HEIGHT / 2,
  transform: `translate(0, -50%)`,
  background,
  ...overrides,
});

const defaultHandleButtonStyle: CSSProperties = {
  width: 16,
  height: 16,
  border: 'none',
  cursor: 'pointer',
  transform: `translate(0, -50%)`,
  backgroundColor: 'transparent',
};

const HandleIcon = ({ isDragging }: { isDragging: boolean }) => {
  const hoverStyle = {
    fill: 'icon/interactive-hover',
    outline: '2px solid',
    outlineColor: 'interactive/moderate',
  };

  return (
    <Icon
      display="block"
      boxSize="1em"
      borderRadius="16"
      color="icon/on-color"
      _groupHover={hoverStyle}
      {...(isDragging ? hoverStyle : { fill: 'icon/interactive' })}
    >
      <svg viewBox="0 0 16 17">
        <rect y="0.5" width="16" height="16" rx="8" fill="inherit" />
        <path d="M8 4.5V12.5M4 8.5H12" stroke="currentColor" strokeWidth="2" />
      </svg>
    </Icon>
  );
};

const HandleButton = ({ style, position, isDragging, ...props }: HandleProps & { isDragging: boolean }) => {
  const id = useNodeId();
  const openDialog = usePipelinesPageStore((s) => s.openDialog);
  const { selectedPipeline } = usePipelineSelector();
  const { updateNodeData, addNodes, addEdges, deleteElements } = useReactFlow();

  const onPointerEnter = () => {
    if (id) {
      addNodes(createPlaceholderNode(id));
      addEdges(createPlaceholderEdge(id));
      updateNodeData(id, (data) => ({ ...data, fixed: true }));
    }
  };

  const onPointerLeave = () => {
    if (id) {
      deleteElements({
        nodes: [{ id: PLACEHOLDER_NODE_ID }],
        edges: [{ id: `${id}->${PLACEHOLDER_NODE_ID}` }],
      });
      updateNodeData(id, (data) => ({ ...data, fixed: false }));
    }
  };

  return (
    <Box
      width="16"
      height="16"
      style={style}
      role="button"
      position="absolute"
      className="group nopan"
      transform="translate(0, -50%)"
      top={WORKFLOW_NODE_HEIGHT / 2}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onClick={openDialog({
        type: PipelinesPageDialogType.WORKFLOW_SELECTOR,
        pipelineId: selectedPipeline,
        workflowId: id ?? '',
      })}
    >
      <HandleIcon isDragging={isDragging} />
      <Handle {...props} position={position} style={{ ...defaultHandleButtonStyle }} />
    </Box>
  );
};

export const LeftHandle = (props: BoxProps) => {
  const id = useNodeId();
  const edges = useEdges();
  const { inProgress, toHandle, isValid } = useConnection();

  const isHidden = !edges.some(({ target }) => target === id) && !inProgress;
  const isConnectionSnapped = isValid && inProgress && toHandle?.nodeId === id;
  const isSelected = edges.some(({ target, selected }) => target === id && selected);
  const isHighlighted = edges.some(({ target, data }) => target === id && data?.highlighted);
  const colors = useHandleColors();

  const style = defaultHandleStyle(colors.base, {
    ...{ left: 8 },
    ...(isHighlighted ? { background: colors.highlighted } : {}),
    ...(isConnectionSnapped || isSelected ? { background: colors.selected } : {}),
  });

  return (
    <Box
      width="16"
      {...props}
      cursor="grab"
      overflow="hidden"
      position="relative"
      visibility={isHidden ? 'hidden' : undefined}
    >
      <Handle type="target" position={Position.Left} style={style} />
    </Box>
  );
};

export const RightHandle = (props: BoxProps) => {
  const id = useNodeId();
  const ref = useRef(null);
  const edges = useEdges();
  const hover = useHover(ref);
  const isReadOnly = useIsReadOnlyView();
  const fromHandle = useConnection((s) => s.fromHandle);

  const isDragging = fromHandle?.position === Position.Right && fromHandle?.nodeId === id;
  // Read-only (merged / cross-file) views have no "add workflow" affordance: no + button, and the
  // plain handle below is non-interactive (pointer-events: none), so no new connections either.
  const isInButtonState = !isReadOnly && (isDragging || (hover && !fromHandle));
  const isSelected = edges.some(({ source, selected }) => source === id && selected);
  const isHighlighted = edges.some(({ source, data }) => source === id && data?.highlighted);
  const colors = useHandleColors();

  const style = defaultHandleStyle(colors.base, {
    ...{ right: 8 },
    ...(isHighlighted ? { background: colors.highlighted } : {}),
    ...(isSelected ? { background: colors.selected } : {}),
  });

  return (
    <Box
      width="16"
      ref={ref}
      {...props}
      cursor="grab"
      position="relative"
      overflow={isInButtonState ? 'visible' : 'hidden'}
    >
      {isInButtonState ? (
        <HandleButton type="source" position={Position.Right} style={{ right: 6 }} isDragging={isDragging} />
      ) : (
        <Handle type="source" position={Position.Right} style={style} />
      )}
    </Box>
  );
};
