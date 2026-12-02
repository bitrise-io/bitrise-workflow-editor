import {
  BitkitAlert,
  BitkitButton,
  BitkitLink,
  BitkitLinkButton,
  IconFlutter,
  IconNodejs,
  IconOpenInNew,
  IconPython,
  IconRuby,
  rem,
} from '@bitrise/bitkit-v2';
import { Box } from '@chakra-ui/react/box';
import { Stack } from '@chakra-ui/react/stack';
import { Text } from '@chakra-ui/react/text';
import { ComponentProps, memo, useState } from 'react';

import LabelTooltip from '@/components/LabelTooltip';
import { recordToolSetupWrite } from '@/core/analytics/ToolSetupAnalytics';
import { ParsedToolVersion } from '@/core/models/Tools';
import ToolsService, { ToolScope } from '@/core/services/ToolsService';
import useNavigation from '@/hooks/useNavigation';
import { useToolCatalog, useToolIdsForScope, useToolsForScope } from '@/hooks/useTools';
import { paths } from '@/routes';

import ToolRow from './ToolRow';

const DOCS_URL =
  'https://docs.bitrise.io/en/bitrise-ci/configure-builds/configuring-build-settings/configuring-tool-versions';
const CLI_DOCS_URL = `${DOCS_URL}#tool-setup-during-workflow-execution`;

// A new row has no tool yet, so no prefix candidates either.
const NEW_ROW_VERSION: ParsedToolVersion = {
  strategy: 'absolute-latest-released',
};

type ConfiguredToolRowProps = Pick<
  ComponentProps<typeof ToolRow>,
  'toolId' | 'existingToolIds' | 'catalog' | 'allowUnset' | 'isCatalogLoading' | 'isReadOnly'
> & {
  versionString: string;
  workflowId?: string;
};

// Takes only plain values and builds its callbacks itself, so it renders again only when its own tool
// changes. A row with thousands of versions would otherwise render with every edit to another row.
const ConfiguredToolRow = memo(function ConfiguredToolRow({
  versionString,
  workflowId,
  ...rowProps
}: ConfiguredToolRowProps) {
  const { toolId } = rowProps;
  const scope: ToolScope = workflowId ? { type: 'workflow', workflowId } : { type: 'root' };
  const parsed = ToolsService.parseToolVersion(versionString);

  return (
    <ToolRow
      {...rowProps}
      strategy={parsed.strategy}
      version={ToolsService.getVersionInputValue(parsed)}
      preferInstalled={parsed.strategy === 'latest-of' && parsed.preferInstalled}
      onIdChange={(newId) => {
        ToolsService.renameTool(toolId, newId, scope);
        recordToolSetupWrite(scope, [toolId, newId]);
      }}
      onChange={(newParsed) => {
        ToolsService.setTool(toolId, newParsed, scope);
        recordToolSetupWrite(scope, [toolId]);
      }}
      onRemove={() => {
        ToolsService.deleteTool(toolId, scope);
        recordToolSetupWrite(scope, [toolId]);
      }}
    />
  );
});

const HeaderLinkSeparator = () => (
  <Text as="span" color="text/tertiary" aria-hidden="true">
    &middot;
  </Text>
);

type Props = {
  workflowId?: string;
  /** Where the "Installed tools" link points: the selected stack's report, or the stack index. */
  stackReportUrl: string;
  /** The store drops mutations here, so the rows must not pretend to accept edits. */
  isReadOnly?: boolean;
};

const ToolVersions = ({ workflowId, stackReportUrl, isReadOnly }: Props) => {
  const scope: ToolScope = workflowId ? { type: 'workflow', workflowId } : { type: 'root' };
  const tools = useToolsForScope(scope);
  const existingToolIds = useToolIdsForScope(scope);
  const { replace } = useNavigation();
  const { data: catalog, isLoading: isCatalogLoading, isError: isCatalogError } = useToolCatalog();
  const [hasPendingRow, setHasPendingRow] = useState(false);
  const [pendingVersion, setPendingVersion] = useState<ParsedToolVersion>(NEW_ROW_VERSION);

  const allowUnset = scope.type === 'workflow';

  const handleAddNew = () => {
    setPendingVersion(NEW_ROW_VERSION);
    setHasPendingRow(true);
  };

  return (
    <Stack gap="24" marginBlockStart="24" maxWidth={rem(800)}>
      <Stack gap="8">
        <Stack gap="4">
          <Text textStyle="heading/h3">Tool setup</Text>
          <Text textStyle="body/md/regular" color="text/secondary">
            Customize tools and versions required in {scope.type === 'workflow' ? 'this workflow' : 'workflows'}. Tool
            setup runs before the first step.
          </Text>
        </Stack>
        <Box display="flex" alignItems="center" flexWrap="wrap" gap="8">
          <BitkitLink href={DOCS_URL} isExternal suffixIcon={IconOpenInNew} colorVariant="purple">
            Learn more
          </BitkitLink>
          <HeaderLinkSeparator />
          <BitkitLink href={CLI_DOCS_URL} isExternal suffixIcon={IconOpenInNew} colorVariant="purple">
            CLI and step use
          </BitkitLink>
          <HeaderLinkSeparator />
          <BitkitLink href={stackReportUrl} isExternal suffixIcon={IconOpenInNew} colorVariant="purple">
            Installed tools
          </BitkitLink>
          {scope.type === 'workflow' && (
            <>
              <HeaderLinkSeparator />
              <BitkitLinkButton onClick={() => replace(paths.stacksAndMachines)}>Global settings</BitkitLinkButton>
            </>
          )}
        </Box>
      </Stack>

      <Stack gap="16">
        {Object.entries(tools).map(([toolId, versionString]) => (
          <ConfiguredToolRow
            // A row belongs to its scope too, so switching workflow remounts it with nothing held over.
            key={`${workflowId ?? ''}/${toolId}`}
            toolId={toolId}
            versionString={versionString}
            workflowId={workflowId}
            existingToolIds={existingToolIds}
            catalog={catalog}
            allowUnset={allowUnset}
            isCatalogLoading={isCatalogLoading}
            isReadOnly={isReadOnly}
          />
        ))}
        {hasPendingRow && (
          <ToolRow
            toolId=""
            strategy={pendingVersion.strategy}
            version={ToolsService.getVersionInputValue(pendingVersion)}
            preferInstalled={pendingVersion.strategy === 'latest-of' && pendingVersion.preferInstalled}
            existingToolIds={existingToolIds}
            catalog={catalog}
            allowUnset={allowUnset}
            isCatalogLoading={isCatalogLoading}
            isReadOnly={isReadOnly}
            onIdChange={(newId) => {
              ToolsService.setTool(newId, pendingVersion, scope);
              recordToolSetupWrite(scope, [newId]);
              setHasPendingRow(false);
            }}
            onChange={setPendingVersion}
            onRemove={() => setHasPendingRow(false)}
          />
        )}
        {existingToolIds.length === 0 && !hasPendingRow && (
          <Box display="flex" alignItems="center" minHeight="48">
            <Text textStyle="body/md/regular" color="text/primary">
              {isReadOnly ? (
                'No tools are set up here.'
              ) : (
                <>
                  Set up the first tool. Supports{' '}
                  <LabelTooltip text="Ruby">
                    <IconRuby size="16" aria-label="Ruby" />
                  </LabelTooltip>{' '}
                  <LabelTooltip text="Flutter">
                    <IconFlutter size="16" aria-label="Flutter" />
                  </LabelTooltip>{' '}
                  <LabelTooltip text="Node.js">
                    <IconNodejs size="16" aria-label="Node.js" />
                  </LabelTooltip>{' '}
                  <LabelTooltip text="Python">
                    <IconPython size="16" aria-label="Python" />
                  </LabelTooltip>{' '}
                  and many more.
                </>
              )}
            </Text>
          </Box>
        )}
      </Stack>

      {isCatalogError && <BitkitAlert variant="warning" messageText="Couldn't load tool suggestions." />}

      {!isReadOnly && (
        <BitkitButton
          variant="secondary"
          size="md"
          alignSelf="flex-start"
          state={hasPendingRow ? 'disabled' : undefined}
          onClick={handleAddNew}
        >
          Add new
        </BitkitButton>
      )}
    </Stack>
  );
};

export default ToolVersions;
