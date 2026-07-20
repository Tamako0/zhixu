"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GRADE_NAMES, SUBJECTS } from "@/data/meta";
import type { KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { SearchIcon } from "../icons";

interface AppHeaderProps {
  subject: SubjectMeta;
  grade: number;
  activePoints: KnowledgePoint[];
  loading: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onSelectPoint: (point: KnowledgePoint) => void;
  onSearchFocus: () => void;
}

export function AppHeader({
  subject,
  grade,
  activePoints,
  loading,
  query,
  onQueryChange,
  onSelectPoint,
  onSearchFocus,
}: AppHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
  // 顶部搜索只作用于当前学科/年级已经加载到星图的精选节点，不代表全库搜索。
  const searchResults = useMemo(
    () => normalizedQuery
      ? activePoints.filter((point) => point.title.toLocaleLowerCase("zh-CN").includes(normalizedQuery)).slice(0, 8)
      : [],
    [activePoints, normalizedQuery],
  );
  const searchVisible = searchOpen && normalizedQuery.length > 0;

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === searchInputRef.current) {
        onQueryChange("");
        setSearchOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [onQueryChange]);

  const chooseResult = (point: KnowledgePoint) => {
    onSelectPoint(point);
    setSearchOpen(false);
    searchInputRef.current?.blur();
  };

  return (
    <header className="topbar relative z-40 flex items-center gap-7 border-b border-line bg-panel px-7">
      <a className="brand" href="#top" aria-label="知序首页"><span className="brand-symbol"><i /><i /><i /></span><span><b>知序</b><small>K9 知识星图</small></span></a>
      <div
        className="search-wrap"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSearchOpen(false);
        }}
      >
        <SearchIcon aria-hidden="true" />
        <input
          ref={searchInputRef}
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setActiveSearchIndex(0);
            setSearchOpen(true);
          }}
          onFocus={() => {
            setSearchOpen(true);
            onSearchFocus();
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && searchResults.length) {
              event.preventDefault();
              setActiveSearchIndex((index) => (index + 1) % searchResults.length);
            } else if (event.key === "ArrowUp" && searchResults.length) {
              event.preventDefault();
              setActiveSearchIndex((index) => (index - 1 + searchResults.length) % searchResults.length);
            } else if (event.key === "Enter" && searchResults[activeSearchIndex]) {
              event.preventDefault();
              chooseResult(searchResults[activeSearchIndex]);
            } else if (event.key === "Escape") {
              onQueryChange("");
              setSearchOpen(false);
            }
          }}
          placeholder={activePoints.length
            ? `搜索${GRADE_NAMES[grade - 1]}${subject.name}星图中的 ${activePoints.length} 个知识点`
            : `当前${GRADE_NAMES[grade - 1]}${subject.name}暂无可搜索知识点`}
          aria-label={`搜索${GRADE_NAMES[grade - 1]}${subject.name}当前年级知识点`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={searchVisible}
          aria-controls="global-search-results"
          aria-activedescendant={searchVisible && searchResults.length ? `global-search-result-${searchResults[activeSearchIndex]?.id}` : undefined}
          disabled={loading || activePoints.length === 0}
        />
        <kbd>⌘ K</kbd>
        {searchVisible ? (
          <div className="search-results" id="global-search-results" role="listbox">
            {searchResults.length ? searchResults.map((point, index) => {
              const meta = SUBJECTS.find((item) => item.id === point.subject)!;
              return <button id={`global-search-result-${point.id}`} className={index === activeSearchIndex ? "is-active" : ""} key={point.id} role="option" aria-selected={index === activeSearchIndex} onMouseEnter={() => setActiveSearchIndex(index)} onClick={() => chooseResult(point)}><span style={{ color: meta.color }}>{meta.shortName}</span><b>{point.title}</b><small>{GRADE_NAMES[point.grade - 1]}</small></button>;
            }) : <p className="search-empty" role="status">当前{GRADE_NAMES[grade - 1]}{subject.name}没有找到“{query.trim()}”</p>}
          </div>
        ) : null}
      </div>
      <button className="avatar" aria-label="个人中心">Z</button>
    </header>
  );
}
