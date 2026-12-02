// Which experiment this editor shows. One build carries them all; the Monolith design playground that frames
// it says which one (window.playgroundEditorDirection in the parent). Outside the playground: the rail.
export type PlaygroundDirection = 'rail' | 'onboarding' | 'segmented';

type PlaygroundParent = Window & { playgroundEditorDirection?: PlaygroundDirection };

export const playgroundDirection = (): PlaygroundDirection => {
  try {
    return (window.parent as PlaygroundParent).playgroundEditorDirection ?? 'rail';
  } catch {
    return 'rail';
  }
};
