"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { GRADE_NAMES, SUBJECTS } from "@/data/meta";
import type { KnowledgePoint, SubjectMeta } from "@/types/knowledge";
import { SearchIcon } from "../icons";

interface AppHeaderProps {
  subject: SubjectMeta;
  grade: number;
  searchPoints: KnowledgePoint[];
  searchScope: "星图精选" | "完整知识清单";
  loading: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onSelectPoint: (point: KnowledgePoint) => void;
  onSearchFocus: () => void;
}

export function AppHeader({
  subject,
  grade,
  searchPoints,
  searchScope,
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
  // 搜索数据由当前视图决定：星图使用精选节点，知识清单使用完整树，数量与可搜索范围保持一致。
  const searchResults = useMemo(
    () => normalizedQuery
      ? searchPoints.filter((point) => point.title.toLocaleLowerCase("zh-CN").includes(normalizedQuery)).slice(0, 8)
      : [],
    [normalizedQuery, searchPoints],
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
          placeholder={loading
            ? `正在加载${GRADE_NAMES[grade - 1]}${subject.name}${searchScope}…`
            : searchPoints.length
              ? `搜索${GRADE_NAMES[grade - 1]}${subject.name}${searchScope}中的 ${searchPoints.length} 个知识点`
              : `当前${GRADE_NAMES[grade - 1]}${subject.name}${searchScope}暂无知识点`}
          aria-label={`搜索${GRADE_NAMES[grade - 1]}${subject.name}${searchScope}`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={searchVisible}
          aria-controls="global-search-results"
          aria-activedescendant={searchVisible && searchResults.length ? `global-search-result-${searchResults[activeSearchIndex]?.id}` : undefined}
          disabled={loading || searchPoints.length === 0}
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
