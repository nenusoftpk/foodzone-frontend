"use client";
import { useState } from "react";
import { useDebounce } from "./useDebounce";
export function useTableState(defaults = {}) {
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1); const [limit, setLimit] = useState(defaults.limit || 20);
  const [sort, setSort] = useState({ key: defaults.sort || "createdAt", dir: defaults.dir || "desc" });
  const [filters, setFilters] = useState({}); const debounced = useDebounce(search, 300);
  return { search, debounced, setSearch: (v) => { setSearch(v); setPage(1); }, page, setPage, limit, setLimit: (v) => { setLimit(v); setPage(1); }, sort, setSort, filters, setFilters: (f) => { setFilters(f); setPage(1); }, activeFilters: Object.values(filters).filter((v) => v && v !== "all").length };
}
