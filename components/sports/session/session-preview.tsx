"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { LoadingContent } from "@/components/sports/loading-content";

interface Preview {
  id: string;
  title: string;
  when: string;
  location: string;
}

const PreviewContext = createContext<Preview | null>(null);
const SelectContext = createContext<((preview: Preview) => void) | null>(null);

export function SessionPreviewProvider({ children }: { children: ReactNode }) {
  const [preview, select] = useState<Preview | null>(null);
  return (
    <SelectContext.Provider value={select}>
      <PreviewContext.Provider value={preview}>{children}</PreviewContext.Provider>
    </SelectContext.Provider>
  );
}

export function useSelectSessionPreview() {
  return useContext(SelectContext);
}

export function SessionPreviewLoading() {
  const preview = useContext(PreviewContext);
  const { id } = useParams();
  return (
    <div className="max-w-4xl mx-auto mb-12 space-y-6">
      {preview && preview.id === id && (
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">{preview.title}</h1>
          <p className="text-sm text-muted-foreground">
            {preview.when} · {preview.location}
          </p>
        </header>
      )}
      <LoadingContent />
    </div>
  );
}
