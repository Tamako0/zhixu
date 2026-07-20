import { BookIcon, ChatIcon, OrbitIcon } from "../icons";

export type WorkspaceView = "graph" | "list" | "ai";

const WORKSPACE_VIEWS: Array<{ id: WorkspaceView; label: string; icon: typeof OrbitIcon }> = [
  { id: "graph", label: "知识星图", icon: OrbitIcon },
  { id: "list", label: "知识清单", icon: BookIcon },
  { id: "ai", label: "AI 问答", icon: ChatIcon },
];

interface ViewButtonsProps {
  activeView: WorkspaceView;
  onChange: (view: WorkspaceView) => void;
}

function ViewButtons({ activeView, onChange }: ViewButtonsProps) {
  return WORKSPACE_VIEWS.map((view) => {
    const Icon = view.icon;
    return <button className={activeView === view.id ? "active" : ""} key={view.id} aria-current={activeView === view.id ? "page" : undefined} onClick={() => onChange(view.id)}><Icon aria-hidden="true" /><span>{view.label}</span></button>;
  });
}

export function WorkspaceNavigation(props: ViewButtonsProps) {
  return (
    <>
      <nav className="side-rail flex flex-col gap-[7px] border-r border-line bg-[#f8f7f2] px-[10px] pb-4 pt-5" aria-label="学习视图">
        <ViewButtons {...props} />
        <div className="rail-spacer" />
      </nav>
      <nav className="mobile-view-nav" aria-label="学习视图">
        <ViewButtons {...props} />
      </nav>
    </>
  );
}
