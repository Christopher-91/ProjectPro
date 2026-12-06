"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export interface ProjectSummary {
  id: string;
  name: string;
  status: string;
  priority: string;
  progress: number;
  currency: string;
  userRole: "PROJECT_MANAGER" | "TEAM_MEMBER" | "VIEWER";
  methodology: {
    id: string;
    key: string;
    name: string;
    isIterative: boolean;
  };
}

interface ProjectContextValue {
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  selectedProject: ProjectSummary | null;
  setSelectedProjectId: (id: string) => void;
  refreshProjects: () => Promise<void>;
  loadingProjects: boolean;
}

const ProjectContext = createContext<ProjectContextValue | undefined>(
  undefined
);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelectedProjectIdState] = useState<
    string | null
  >(null);
  const [loadingProjects, setLoadingProjects] = useState(true);

  const refreshProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const res = await fetch("/api/projects");
      if (res.ok) {
        const data = await res.json();
        const list: ProjectSummary[] = data.projects ?? [];
        setProjects(list);
        setSelectedProjectIdState((prev) => {
          if (prev && list.some((p) => p.id === prev)) return prev;
          if (typeof window !== "undefined") {
            const saved = window.sessionStorage.getItem("openpro_project_id");
            if (saved && list.some((p) => p.id === saved)) return saved;
          }
          return list[0]?.id ?? null;
        });
      }
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    refreshProjects();
  }, [refreshProjects]);

  const setSelectedProjectId = useCallback((id: string) => {
    setSelectedProjectIdState(id);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("openpro_project_id", id);
    }
  }, []);

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  return (
    <ProjectContext.Provider
      value={{
        projects,
        selectedProjectId,
        selectedProject,
        setSelectedProjectId,
        refreshProjects,
        loadingProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error("useProject must be used within ProjectProvider");
  }
  return ctx;
}
