import { BitkitTabs } from '@bitrise/bitkit-v2';
import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import ToolPageHeading from '@/components/Navigation/ToolPageHeading';

import DefaultTab from './tabs/DefaultTab';
import WorkflowsTab from './tabs/WorkflowsTab';

const useTabs = create(
  combine({ value: 'default' }, (set) => ({
    onValueChange: ({ value }: { value: string }) => set({ value }),
  })),
);

const StacksAndMachinesPage = () => {
  return (
    <BitkitTabs.Root {...useTabs()} lazyMount unmountOnExit>
      <ToolPageHeading
        label="Stacks & Machines"
        helperText={
          <>Choose the stack and machine your builds run on, for the whole project or for a single Workflow.</>
        }
      />
      <BitkitTabs.List paddingInline="16" data-clarity-unmask="true">
        <BitkitTabs.Trigger value="default">Default</BitkitTabs.Trigger>
        <BitkitTabs.Trigger value="workflows">Workflows</BitkitTabs.Trigger>
      </BitkitTabs.List>
      <BitkitTabs.ContentGroup>
        <BitkitTabs.Content value="default">
          <DefaultTab />
        </BitkitTabs.Content>
        <BitkitTabs.Content value="workflows">
          <WorkflowsTab />
        </BitkitTabs.Content>
      </BitkitTabs.ContentGroup>
    </BitkitTabs.Root>
  );
};

export default StacksAndMachinesPage;
